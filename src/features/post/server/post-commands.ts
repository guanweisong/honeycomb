import "server-only";
import {
  transactionWithBeginRetry,
  type DatabaseTransaction,
} from "@/lib/db/transaction-begin-retry";
import { hashCanonicalInput } from "@/lib/canonical-input-hash";
import { parseEnumValue } from "@/lib/db/value-validation";
import { assembleLocalizedField } from "@/lib/db/translation-values";
import { and, eq, getTableColumns, inArray, or, sql } from "drizzle-orm";
import * as schema from "@/lib/db/schema";
import { SQL_ID_CHUNK_SIZE } from "@/lib/db/query/parameter-limits";
import type { Database } from "@/lib/db/db";
import { observeDbOperation } from "@/lib/observability/server";
import { PostStatus } from "@/features/post/types/post.status";
import { postTagRoles } from "@/features/post/rules/post-tag-roles";
import { requireActiveActor } from "@/features/user/server/require-active-actor";
import { Permission } from "@/lib/auth/permissions";
import { ApplicationError } from "@/lib/errors/application-error";
import {
  toPostInsertValues,
  toPostUpdateValues,
} from "@/features/post/server/post-transforms";
import {
  patchPostTranslationRows,
  sanitizePostTranslationInput,
} from "@/features/post/server/post-translations";
import { PostDeleteSchema } from "@/features/post/schemas/post.delete.schema";
import { PostInsertSchema } from "@/features/post/schemas/post.insert.schema";
import { PostUpdateSchema } from "@/features/post/schemas/post.update.schema";
import type {
  PostInsert,
  PostRelationPatch,
} from "@/features/post/types/post.insert";
import type { PostUpdate } from "@/features/post/types/post.update";
import type { PostDelete } from "@/features/post/types/post.delete";
import type { PublicContentInvalidator } from "@/lib/cache/public-content-invalidator";
import { assertPublicationStatusChange } from "@/lib/validation/publication-status";
import { assertMediaReferencesExist } from "@/features/media/server/media-references";

const busyMessage = "保存暂时繁忙，请核对结果后重试";
const postTagInsertChunkSize = Math.floor(
  SQL_ID_CHUNK_SIZE / Object.keys(getTableColumns(schema.postTag)).length,
);

function hasRelationPatch(input: PostRelationPatch) {
  return Object.values(postTagRoles).some(
    ({ input: key }) => input[key] !== undefined,
  );
}
async function patchRelations(
  tx: DatabaseTransaction,
  id: string,
  input: PostRelationPatch,
) {
  const roles = Object.values(postTagRoles).flatMap(({ input: key, type }) => {
    const ids = input[key];
    return ids === undefined ? [] : [{ type, ids }];
  });
  if (!roles.length) return;
  await tx.delete(schema.postTag).where(
    and(
      eq(schema.postTag.postId, id),
      inArray(
        schema.postTag.type,
        roles.map(({ type }) => type),
      ),
    ),
  );
  const rows = roles.flatMap(({ type, ids }) =>
    [...new Set(ids)].map((tagId) => ({ postId: id, tagId, type })),
  );
  for (let offset = 0; offset < rows.length; offset += postTagInsertChunkSize) {
    await tx
      .insert(schema.postTag)
      .values(rows.slice(offset, offset + postTagInsertChunkSize));
  }
}

function safeResult(
  row: Pick<typeof schema.post.$inferSelect, "id" | "version">,
) {
  return { id: row.id, version: row.version };
}
async function invalidatePosts(
  invalidator: PublicContentInvalidator,
  ids: string[],
  { refreshLayout = true } = {},
) {
  return invalidator.invalidate({
    contents: ids.map((id) => ({ id, type: "post" as const })),
    ...(refreshLayout && { refreshLayout: true }),
    refreshPostIndex: true,
    refreshSitemap: true,
  });
}
/**
 * 原子创建文章及关联数据；同一作者的令牌仅允许重放相同原始意图，不覆盖后续编辑。
 * 公开缓存失效发生在提交后，publicSync 不代表数据库写入是否成功。
 */
export async function createPost(
  db: Database,
  input: PostInsert,
  actorId: string,
  invalidator: PublicContentInvalidator,
) {
  const parsed = PostInsertSchema.safeParse(input);
  if (!parsed.success)
    throw new ApplicationError("BAD_REQUEST", "文章保存输入不合法");
  input = parsed.data;
  const { creationToken, ...intent } = input;
  const creationInputHash = hashCanonicalInput(intent);
  const result = await observeDbOperation("post.create", "transaction", () =>
    transactionWithBeginRetry(db, busyMessage, async (tx) => {
      await requireActiveActor(
        tx,
        actorId,
        [
          Permission.postCreate,
          ...(hasRelationPatch(input) ? [Permission.postManageTags] : []),
        ],
        "当前账户无权保存此文章",
      );
      const [created] = await tx
        .insert(schema.post)
        .values({
          ...toPostInsertValues(input, actorId),
          creationToken,
          creationInputHash,
        })
        .onConflictDoNothing({
          target: [schema.post.authorId, schema.post.creationToken],
        })
        .returning({ id: schema.post.id, version: schema.post.version });
      if (!created) {
        const [existing] = await tx
          .select({
            id: schema.post.id,
            version: schema.post.version,
            creationInputHash: schema.post.creationInputHash,
          })
          .from(schema.post)
          .where(
            and(
              eq(schema.post.authorId, actorId),
              eq(schema.post.creationToken, creationToken),
            ),
          )
          .limit(1);
        if (!existing || existing.creationInputHash !== creationInputHash)
          throw new ApplicationError(
            "CONFLICT",
            "创建请求与原始内容不一致，请核对已创建文章",
          );
        return safeResult(existing);
      }
      const translations = patchPostTranslationRows(
        created.id,
        [],
        sanitizePostTranslationInput(input),
      );
      await assertMediaReferencesExist(tx, {
        coverId: input.coverId,
        content: assembleLocalizedField(translations, (row) => row.content),
      });
      if (translations.length)
        await tx.insert(schema.postTranslation).values(translations);
      await patchRelations(tx, created.id, input);
      return safeResult(created);
    }),
  );
  const publicSync = await invalidatePosts(invalidator, [result.id]);
  return { ...result, publicSync: publicSync.state };
}

/** 按当前作者核对创建结果；返回 null 仅表示当前无记录，不是永久保留的删除回执。 */
export async function getPostCreationResult(
  db: Database,
  creationToken: string,
  actorId: string,
) {
  return transactionWithBeginRetry(db, busyMessage, async (tx) => {
    await requireActiveActor(
      tx,
      actorId,
      [Permission.postCreate],
      "当前账户无权保存此文章",
    );
    const [result] = await tx
      .select({ id: schema.post.id, version: schema.post.version })
      .from(schema.post)
      .where(
        and(
          eq(schema.post.authorId, actorId),
          eq(schema.post.creationToken, creationToken),
        ),
      )
      .limit(1);
    return result ? safeResult(result) : null;
  });
}

/** 整批按版本删除；任一目标缺失或过期会回滚全批，不能退化为部分成功。 */
export async function destroyPosts(
  db: Database,
  input: PostDelete,
  actorId: string,
  invalidator: PublicContentInvalidator,
) {
  const parsed = PostDeleteSchema.safeParse(input);
  if (!parsed.success)
    throw new ApplicationError("BAD_REQUEST", "文章删除输入不合法");
  input = parsed.data;
  const ids = input.items.map(({ id }) => id);
  await observeDbOperation("post.destroy", "transaction", () =>
    transactionWithBeginRetry(db, busyMessage, async (tx) => {
      await requireActiveActor(
        tx,
        actorId,
        [Permission.postDelete],
        "当前账户无权保存此文章",
      );
      const versions = new Map(
        (
          await tx
            .select({ id: schema.post.id, version: schema.post.version })
            .from(schema.post)
            .where(inArray(schema.post.id, ids))
        ).map((row) => [row.id, row.version]),
      );
      const conflict = () =>
        new ApplicationError("CONFLICT", "文章已修改，请刷新后再删除");
      for (const { id, expectedVersion } of input.items) {
        const current = versions.get(id);
        if (current === undefined)
          throw new ApplicationError("NOT_FOUND", "文章不存在");
        if (current !== expectedVersion) throw conflict();
      }
      const deleted = await tx
        .delete(schema.post)
        .where(
          or(
            ...input.items.map(({ id, expectedVersion }) =>
              and(
                eq(schema.post.id, id),
                eq(schema.post.version, expectedVersion),
              ),
            ),
          ),
        )
        .returning({ id: schema.post.id });
      const deletedIds = new Set(deleted.map((row) => row.id));
      if (ids.some((id) => !deletedIds.has(id))) throw conflict();
    }),
  );
  const publicSync = await invalidatePosts(invalidator, ids);
  return { success: true as const, publicSync: publicSync.state };
}

/** 在同一事务重新鉴权、校验版本与媒体引用，并原子提交正文及关联变更。 */
export async function updatePost(
  db: Database,
  input: PostUpdate,
  actorId: string,
  invalidator: PublicContentInvalidator,
) {
  const parsed = PostUpdateSchema.safeParse(input);
  if (!parsed.success)
    throw new ApplicationError("BAD_REQUEST", "文章保存输入不合法");
  input = parsed.data;
  const result = await observeDbOperation("post.update", "transaction", () =>
    transactionWithBeginRetry(db, busyMessage, async (tx) => {
      await requireActiveActor(
        tx,
        actorId,
        [
          Permission.postUpdate,
          ...(hasRelationPatch(input) ? [Permission.postManageTags] : []),
        ],
        "当前账户无权保存此文章",
      );
      const [current] = await tx
        .select({
          version: schema.post.version,
          status: schema.post.status,
          coverId: schema.post.coverId,
        })
        .from(schema.post)
        .where(eq(schema.post.id, input.id))
        .limit(1);
      if (!current) throw new ApplicationError("NOT_FOUND", "文章不存在");
      if (current.version !== input.expectedVersion)
        throw new ApplicationError(
          "CONFLICT",
          "文章已修改，请核对最新内容后重试",
        );
      const currentStatus = parseEnumValue(
        current.status,
        Object.values(PostStatus),
        "post.status",
      );
      assertPublicationStatusChange(
        input.id,
        currentStatus,
        input.status,
        PostStatus,
        "post",
      );
      const [updated] = await tx
        .update(schema.post)
        .set({
          ...toPostUpdateValues(input),
          version: sql`${schema.post.version} + 1`,
          updatedAt: new Date().toISOString(),
        })
        .where(
          and(
            eq(schema.post.id, input.id),
            eq(schema.post.version, input.expectedVersion),
          ),
        )
        .returning({ id: schema.post.id, version: schema.post.version });
      if (!updated)
        throw new ApplicationError(
          "CONFLICT",
          "文章已修改，请核对最新内容后重试",
        );
      const {
        title,
        content,
        excerpt,
        galleryLocation,
        quoteAuthor,
        quoteContent,
      } = input;
      const translationInput = sanitizePostTranslationInput({
        title,
        content,
        excerpt,
        galleryLocation,
        quoteAuthor,
        quoteContent,
      });
      const rows = await tx
        .select()
        .from(schema.postTranslation)
        .where(eq(schema.postTranslation.postId, input.id));
      const next = patchPostTranslationRows(
        input.id,
        rows,
        translationInput,
        input.removeLocales,
      );
      await assertMediaReferencesExist(tx, {
        coverId: input.coverId === undefined ? current.coverId : input.coverId,
        content: assembleLocalizedField(next, (row) => row.content),
        previousContent: assembleLocalizedField(rows, (row) => row.content),
      });
      if (
        Object.values(translationInput).some((value) => value !== undefined) ||
        input.removeLocales?.length
      ) {
        await tx
          .delete(schema.postTranslation)
          .where(eq(schema.postTranslation.postId, input.id));
        if (next.length) await tx.insert(schema.postTranslation).values(next);
      }
      await patchRelations(tx, input.id, input);
      return {
        ...safeResult(updated),
        published: (input.status ?? currentStatus) === PostStatus.PUBLISHED,
      };
    }),
  );
  const publicSync = await invalidatePosts(invalidator, [result.id], {
    refreshLayout: false,
  });
  return { ...result, publicSync: publicSync.state };
}

/** 浏览计数不推进编辑版本或更新时间，避免公开访问使编辑器产生无意义冲突。 */
export async function incrementPostViews(db: Database, id: string) {
  const [post] = await observeDbOperation(
    "post.increment-views",
    "update",
    () =>
      db
        .update(schema.post)
        .set({
          views: sql`coalesce(${schema.post.views}, 0) + 1`,
          updatedAt: sql`${schema.post.updatedAt}`,
        })
        .where(
          and(
            eq(schema.post.id, id),
            eq(schema.post.status, PostStatus.PUBLISHED),
          ),
        )
        .returning({ views: schema.post.views }),
  );
  return post;
}
