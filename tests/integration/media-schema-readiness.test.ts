// @vitest-environment node
import type { Client } from "@libsql/client/node";
import {
  withTestDatabase,
  createTestDatabaseSnapshot,
  prepareMigrationFolder,
} from "@tests/helpers/local-test-database";
import { drizzle } from "drizzle-orm/libsql";
import { migrate } from "drizzle-orm/libsql/migrator";

import { beforeAll, describe, expect, it, vi } from "vitest";
import { createPage } from "@/features/page/server/page-commands";
import {
  getPost,
  listPosts,
  listPublicPosts,
} from "@/features/post/server/post-queries";
import { searchPublishedPosts } from "@/features/post/server/post-search";
import { getPage, listPages } from "@/features/page/server/page-queries";
import { readMediaByUrls } from "@/features/media/server/read-media-by-urls";
import { MultiLangEnum, supportedLanguages } from "@/lib/i18n/i18n";
import { PostStatus } from "@/features/post/types/post.status";
import { createPost } from "@/features/post/server/post-commands";
import { PageTemplate } from "@/features/page/types/page.template";
import * as schema from "@/lib/db/schema";
import { createHash } from "node:crypto";
import sharp from "sharp";
import { createMediaRepository } from "@/features/media/server/media-repository";
import { assertMediaReferencesExist } from "@/features/media/server/media-references";
import {
  prepareMediaUpload,
  registerMediaUpload,
} from "@/features/media/server/media-upload";
import { destroyMedia } from "@/features/media/server/media-delete";
import { type MediaStorage } from "@/features/media/types/media.storage";
import type { MediaUploadIntentInput } from "@/features/media/types/media.upload";
import { createUploadIntent } from "@/features/media/server/upload-intent";

vi.mock("@/lib/observability/server", () => ({
  observeDbOperation: (_name: string, _kind: string, run: () => unknown) =>
    run(),
}));
vi.mock("@/env/client", () => ({
  clientEnv: { NEXT_PUBLIC_ASSET_URL: "https://assets.example.test" },
}));

let snapshot: Uint8Array;
beforeAll(async () => {
  snapshot = await createTestDatabaseSnapshot(async (client, directory) => {
    const migrationsFolder = prepareMigrationFolder(directory, 7);
    await migrate(drizzle(client), { migrationsFolder });
    await client.execute(
      "INSERT INTO user (id, email, level, status) VALUES ('author', 'author@example.test', 'ADMIN', 'ENABLE')",
    );
  });
});

async function withLegacyDatabase(run: (client: Client) => Promise<void>) {
  return withTestDatabase(run, snapshot);
}

async function fixture() {
  const bytes = await sharp({
    create: { width: 2, height: 2, channels: 3, background: "red" },
  })
    .png()
    .toBuffer();
  const input: MediaUploadIntentInput = {
    name: "test.png",
    type: "image/png",
    size: bytes.length,
    sha256: createHash("sha256").update(bytes).digest("hex"),
  };
  const signed = createUploadIntent(input, "author");
  const storage = {
    getPresignedUrl: vi
      .fn<MediaStorage["getPresignedUrl"]>()
      .mockResolvedValue("https://upload.example.test"),
    putValidatedObject: vi
      .fn<MediaStorage["putValidatedObject"]>()
      .mockResolvedValue(undefined),
    headObject: vi.fn<MediaStorage["headObject"]>().mockResolvedValue(null),
    readObject: vi.fn<MediaStorage["readObject"]>().mockResolvedValue(bytes),
    deleteObjects: vi
      .fn<MediaStorage["deleteObjects"]>()
      .mockResolvedValue(undefined),
  };
  return { input, signed, storage };
}
const unavailable = { code: "SERVICE_UNAVAILABLE" };

describe("ordinary media deployment readiness", () => {
  it.each([
    "list",
    "prepare",
    "register",
    "insert",
    "delete",
    "references",
    "empty references",
  ])("rejects %s against 0007 before storage or writes", async (operation) => {
    await withLegacyDatabase(async (client) => {
      const db = drizzle(client, { schema });
      const repository = createMediaRepository(db);
      const { input, signed, storage } = await fixture();
      await client.execute(
        "INSERT INTO media (id, key, name, size, type, url, state) VALUES ('retired', 'retired', 'retired', 1, 'image/png', 'https://assets.example.test/retired', 'DELETING')",
      );
      const before = (await client.execute("SELECT * FROM media")).rows;
      const invalidator = {
        invalidate: vi.fn().mockResolvedValue({ state: "completed" }),
      };
      const metadata = {
        size: input.size,
        type: input.type,
        color: null,
        width: 2,
        height: 2,
      };
      const calls: Record<string, () => Promise<unknown>> = {
        list: () => repository.list({}),
        prepare: () => prepareMediaUpload(repository, storage, input, "author"),
        register: () =>
          registerMediaUpload(repository, storage, signed.intent, "author"),
        insert: () =>
          repository.insertRegistered(
            signed.payload,
            "media/test.png",
            metadata,
            "author",
          ),
        delete: () =>
          destroyMedia(
            repository,
            storage,
            [signed.payload.id],
            invalidator,
            "author",
            true,
          ),
        references: () =>
          db.transaction((tx) =>
            assertMediaReferencesExist(tx, { coverId: signed.payload.id }),
          ),
        "empty references": () =>
          db.transaction((tx) => assertMediaReferencesExist(tx, {})),
      };
      const call = calls[operation];
      if (!call) throw new Error("Unknown test operation");
      await expect(call()).rejects.toMatchObject(unavailable);
      for (const call of Object.values(storage))
        expect(call).not.toHaveBeenCalled();
      expect(invalidator.invalidate).not.toHaveBeenCalled();
      expect((await client.execute("SELECT * FROM media")).rows).toEqual(
        before,
      );
    });
  });
  it("rolls back real post and page creates on 0007 even without media references", async () => {
    await withLegacyDatabase(async (client) => {
      const db = drizzle(client, { schema });
      const invalidator = {
        invalidate: vi.fn().mockResolvedValue({ state: "completed" }),
      };
      const categoryId = "111111111111111111111111";
      await client.execute({
        sql: "INSERT INTO category (id, path) VALUES (?, 'category')",
        args: [categoryId],
      });
      const creationToken = "11111111-1111-4111-8111-111111111111";
      await expect(
        createPost(db, { categoryId, creationToken }, "author", invalidator),
      ).rejects.toMatchObject(unavailable);
      await expect(
        createPage(
          db,
          {
            title: { zh: "标题", en: "Title" },
            content: { zh: "正文", en: "Content" },
            template: PageTemplate.DEFAULT,
            creationToken,
          },
          "author",
          invalidator,
        ),
      ).rejects.toMatchObject(unavailable);
      for (const table of [
        "post",
        "post_translation",
        "page",
        "page_translation",
      ])
        expect((await client.execute(`SELECT * FROM ${table}`)).rows).toEqual(
          [],
        );
      expect(invalidator.invalidate).not.toHaveBeenCalled();
    });
  });
  it("blocks 0007 cover and embedded reads while leaving narrow projections available", async () => {
    await withLegacyDatabase(async (client) => {
      const statements: string[] = [];
      const db = drizzle(client, {
        schema,
        logger: { logQuery: (sql) => statements.push(sql) },
      });
      const url = "https://assets.example.test/cover.png";
      await client.execute({
        sql: "INSERT INTO media (id, key, name, size, type, url, state) VALUES ('legacy-cover', 'cover.png', 'cover.png', 10, 'image/png', ?, 'DELETING')",
        args: [url],
      });
      await db
        .insert(schema.category)
        .values({ id: "category", path: "category" });
      await db.insert(schema.post).values({
        id: "legacy-post",
        authorId: "author",
        categoryId: "category",
        coverId: "legacy-cover",
        status: PostStatus.PUBLISHED,
      });
      await db.insert(schema.postTranslation).values({
        postId: "legacy-post",
        locale: MultiLangEnum.En,
        title: "Legacy post",
      });
      await db.insert(schema.page).values([
        { id: "with-image", authorId: "author" },
        { id: "without-image", authorId: "author" },
      ]);
      await db.insert(schema.pageTranslation).values(
        supportedLanguages.map((locale) => ({
          pageId: "with-image",
          locale,
          title: "Legacy page",
          content: `<img src="${url}">`,
        })),
      );
      statements.length = 0;

      for (const read of [
        () => getPost(db, "legacy-post", "PUBLISHED_ONLY"),
        () => listPublicPosts(db, {}),
        () =>
          searchPublishedPosts(db, {
            query: "legacy",
            locale: MultiLangEnum.En,
          }),
        () => readMediaByUrls(db, [url], "post.service.detail-images"),
        () => getPage(db, "with-image", "ALL"),
        () => listPages(db, {}, "ALL"),
      ]) {
        await expect(read()).rejects.toMatchObject(unavailable);
      }
      expect(
        statements.filter((sql) => /pragma table_info\(media\)/i.test(sql)),
      ).toHaveLength(6);
      expect(statements.every((sql) => !sql.includes('"media"'))).toBe(true);
      await expect(getPage(db, "without-image", "ALL")).resolves.toMatchObject({
        id: "without-image",
        imagesInContent: [],
      });
      await expect(listPosts(db, {}, "ALL")).resolves.toMatchObject({
        total: 1,
      });
      // No cards means the incompatible media table is never queried, even
      // though the total of the same numbered feed can be nonzero.
      await expect(listPublicPosts(db, { page: 2 })).resolves.toEqual({
        list: [],
        total: 1,
      });
      await expect(
        listPublicPosts(db, { authorId: "missing" }, null),
      ).resolves.toEqual({
        list: [],
        total: 0,
        nextCursor: null,
      });
    });
  });
  it("preserves actor authorization errors on an incompatible schema", async () => {
    await withLegacyDatabase(async (client) => {
      const repository = createMediaRepository(drizzle(client, { schema }));
      await expect(repository.authorizeUpload("absent")).rejects.toMatchObject({
        code: "FORBIDDEN",
      });
      await expect(
        repository.findRegistered("unknown", "absent"),
      ).rejects.toMatchObject({ code: "FORBIDDEN" });
      await expect(
        repository.deleteWithStorage([], "absent", async () => {}),
      ).rejects.toMatchObject({ code: "FORBIDDEN" });
    });
  });
  it("fails closed when schema introspection is unavailable", async () => {
    await withLegacyDatabase(async (client) => {
      const db = drizzle(client, { schema });
      vi.spyOn(db, "all").mockRejectedValue(
        new Error("introspection unavailable"),
      );
      await expect(createMediaRepository(db).list({})).rejects.toMatchObject(
        unavailable,
      );
    });
  });
  it("permits the same repository after 0008 without a cached readiness result", async () => {
    await withLegacyDatabase(async (client) => {
      const db = drizzle(client, { schema });
      const repository = createMediaRepository(db);
      await expect(repository.list({})).rejects.toMatchObject(unavailable);
      await migrate(db, { migrationsFolder: "drizzle" });
      const { input, storage } = await fixture();
      const prepared = await prepareMediaUpload(
        repository,
        storage,
        input,
        "author",
      );
      const registered = await registerMediaUpload(
        repository,
        storage,
        prepared.intent,
        "author",
      );
      expect(storage.putValidatedObject).toHaveBeenCalledOnce();
      expect((await repository.list({})).list).toEqual([registered]);
      await db.transaction((tx) =>
        assertMediaReferencesExist(tx, { coverId: registered.id }),
      );
      await db.transaction((tx) => assertMediaReferencesExist(tx, {}));
      await destroyMedia(
        repository,
        storage,
        [registered.id],
        { invalidate: async () => ({ state: "completed" }) },
        "author",
        true,
      );
      expect(storage.headObject).toHaveBeenCalled();
      expect((await repository.list({})).list).toEqual([]);
    });
  });
  it.each(
    [[], [{ name: 1 }], [{ unexpected: "id" }], [{ name: "id" }]].map(
      (rows) => ({ rows }),
    ),
  )(
    "fails closed for invalid or incomplete introspection $rows",
    async ({ rows }) => {
      await withLegacyDatabase(async (client) => {
        const db = drizzle(client, { schema });
        vi.spyOn(db, "all").mockResolvedValue(rows);
        await expect(createMediaRepository(db).list({})).rejects.toMatchObject(
          unavailable,
        );
      });
    },
  );
});
