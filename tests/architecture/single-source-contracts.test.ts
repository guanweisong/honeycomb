// @vitest-environment node

import * as ts from "typescript/ast";
import { typeMemberName } from "@tests/helpers/typescript-source";
import { existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { PublicCommentBaseSchema } from "@/features/comment/schemas/comment.public.schema";
import { CommentInsertBaseSchema } from "@/features/comment/schemas/comment.insert.schema";
import { sourceFile } from "@tests/helpers/source-files";

describe("唯一事实源架构门禁", () => {
  it("评论插入 schema 只在共享字段上组合验证码", () => {
    for (const key of Object.keys(PublicCommentBaseSchema.shape)) {
      expect(Reflect.get(CommentInsertBaseSchema.shape, key)).toBe(
        Reflect.get(PublicCommentBaseSchema.shape, key),
      );
    }
  });
  it("公开模型直接由所属 Feature 提供，不保留中央转发副本", () => {
    expect(existsSync("src/features/contracts")).toBe(false);
  });

  it.each([
    ["src/features/post/types/post.insert.ts", "PostInsert"],
    ["src/features/page/types/page.insert.ts", "PageInsert"],
    ["src/features/media/types/media.upload.ts", "MediaUploadFile"],
    ["src/features/link/types/link.insert.ts", "LinkInsert"],
    ["src/features/media/types/media.record.ts", "MediaRecord"],
    ["src/features/tag/types/tag.record.ts", "TagRecord"],
    ["src/features/post/types/post.read-model.ts", "PostWithRelations"],
    ["src/lib/trpc/context.ts", "User"],
    ["src/lib/i18n/i18n.ts", "I18n"],
    ["src/features/category/types/category.insert.ts", "CategoryInsert"],
    ["src/features/category/types/category.update.ts", "CategoryUpdate"],
    ["src/features/tag/types/tag.insert.ts", "TagInsert"],
    ["src/features/tag/types/tag.update.ts", "TagUpdate"],
    ["src/features/comment/types/comment.insert.ts", "PublicCommentInput"],
  ])("%s 的 %s 必须引用或推导，不重写字段", async (path, name) => {
    const declaration = (await sourceFile(path)).statements.find(
      (node) =>
        (ts.isInterfaceDeclaration(node) || ts.isTypeAliasDeclaration(node)) &&
        node.name.text === name,
    );
    expect(declaration).toBeDefined();
    expect(declaration && ts.isTypeAliasDeclaration(declaration)).toBe(true);
    if (declaration && ts.isTypeAliasDeclaration(declaration)) {
      expect(ts.isTypeLiteralNode(declaration.type)).toBe(false);
    }
  });

  it.each([
    [
      "src/features/link/types/link.list.ts",
      "LinkListInput",
      "LinkListQueryInput",
    ],
    [
      "src/app/admin/(dashboard)/menu/components/menu-transforms.ts",
      "MenuSaveItem",
      "MenuInput",
    ],
    [
      "src/features/post/server/post-translations.ts",
      "PostTranslationInput",
      "PostFields",
    ],
  ])("%s 的 %s 引用已有权威输入", async (path, name, authority) => {
    const declaration = (await sourceFile(path)).statements.find(
      (node) => ts.isTypeAliasDeclaration(node) && node.name.text === name,
    );
    expect(declaration).toBeDefined();
    expect(declaration?.getText()).toContain(authority);
  });

  it("LinkRecord uses a fixed positive field projection without exposing its table", async () => {
    const file = await sourceFile("src/features/link/types/link.record.ts");
    const declarations = file.statements.filter(
      (node) =>
        ts.isTypeAliasDeclaration(node) || ts.isInterfaceDeclaration(node),
    );
    expect(declarations.map((node) => node.name.text)).toEqual(["LinkRecord"]);
    const record = declarations[0];
    expect(
      record &&
        ts.isTypeAliasDeclaration(record) &&
        ts.isIntersectionTypeNode(record.type),
    ).toBe(true);
    if (
      !record ||
      !ts.isTypeAliasDeclaration(record) ||
      !ts.isIntersectionTypeNode(record.type)
    )
      return;
    const projection = record.type.types[0];
    expect(
      projection &&
        ts.isTypeReferenceNode(projection) &&
        projection.typeName.getText(file),
    ).toBe("Pick");
    if (!projection || !ts.isTypeReferenceNode(projection)) return;
    expect(projection.typeArguments?.[0]?.getText(file)).toBe(
      "typeof link.$inferSelect",
    );
    const keys = projection.typeArguments?.[1];
    expect(
      keys &&
        ts.isUnionTypeNode(keys) &&
        keys.types.map((key) => key.getText(file)).sort(),
    ).toEqual(
      ["id", "url", "name", "logo", "description", "createdAt", "updatedAt"]
        .map((key) => JSON.stringify(key))
        .sort(),
    );
    const status = record.type.types[1];
    expect(
      status &&
        ts.isTypeLiteralNode(status) &&
        status.members.map((member) => typeMemberName(member)),
    ).toEqual(["status"]);
  });

  it("Setting 与 Menu 写入类型由 Feature schema 推导", async () => {
    for (const path of [
      "src/features/setting/types/setting.patch.ts",
      "src/features/menu/types/menu.write.ts",
    ]) {
      const handwrittenWriteTypes = (await sourceFile(path)).statements.filter(
        (node) =>
          ts.isTypeAliasDeclaration(node) &&
          ["SettingUpdate", "MenuInput"].includes(node.name.text) &&
          (ts.isTypeLiteralNode(node.type) ||
            (ts.isArrayTypeNode(node.type) &&
              ts.isTypeLiteralNode(node.type.elementType))),
      );
      expect(
        handwrittenWriteTypes.map((node) => node.getText()),
        path,
      ).toEqual([]);
    }
  });

  it("MenuItem 不允许任意字符串索引扩张读模型", async () => {
    const declaration = (
      await sourceFile("src/features/menu/types/menu.list.ts")
    ).statements.find(
      (node) =>
        ts.isInterfaceDeclaration(node) && node.name.text === "MenuItem",
    );
    expect(declaration && ts.isInterfaceDeclaration(declaration)).toBe(true);
    if (declaration && ts.isInterfaceDeclaration(declaration)) {
      expect(
        declaration.members.filter(ts.isIndexSignatureDeclaration),
      ).toEqual([]);
    }
  });

  it("评论写用例只依赖统一的 invalidate(plan) 端口", async () => {
    const file = (
      await sourceFile("src/features/comment/server/comment-commands.ts")
    ).getFullText();
    expect(file).not.toMatch(/invalidateContent|invalidateAll/);
    expect(file).toMatch(/invalidator\.invalidate\(/);
  });

  it("评论读写适配共享单个记录映射", async () => {
    for (const kind of ["query", "command"]) {
      const file = await sourceFile(
        `src/features/comment/server/comment-${kind}-repository.ts`,
      );
      expect(
        file.statements
          .filter(
            (node) =>
              ts.isFunctionDeclaration(node) &&
              node.name?.text === "toCommentRecord",
          )
          .map((node) => node.getText()),
      ).toEqual([]);
    }
  });

  it("评论通知适配不重写完整评论字段映射", async () => {
    const file = await sourceFile(
      "src/features/comment/server/comment-notification-repository.ts",
    );
    const violations: string[] = [];
    function visit(node: ts.Node) {
      if (ts.isObjectLiteralExpression(node)) {
        const names = node.properties
          .filter(ts.isPropertyAssignment)
          .map((property) => property.name.getText());
        if (
          ["id", "author", "email", "status", "userAgent", "ip"].every((name) =>
            names.includes(name),
          )
        )
          violations.push(node.getText());
      }
      node.forEachChild(visit);
    }
    visit(file);
    expect(violations).toEqual([]);
  });

  it("文章列表消费者不再次定义结果字段", async () => {
    for (const path of [
      "src/app/(blog)/components/features/post/public/use-post-list.ts",
      "src/app/(blog)/components/features/post/public/components/PostList/index.tsx",
    ]) {
      expect(
        (await sourceFile(path)).statements
          .filter(
            (node) =>
              ts.isTypeAliasDeclaration(node) &&
              node.name.text === "PostIndexOutput",
          )
          .map((node) => node.getText()),
      ).toEqual([]);
    }
  });

  it.each([
    [
      "src/app/(blog)/[locale]/pages/[id]/page.tsx",
      'PageProps<"/[locale]/pages/[id]">',
    ],
    [
      "src/app/(blog)/[locale]/list/[...slug]/page.tsx",
      'PageProps<"/[locale]/list/[...slug]">',
    ],
    [
      "src/app/(blog)/[locale]/archives/[id]/page.tsx",
      'PageProps<"/[locale]/archives/[id]">',
    ],
    ["src/app/admin/login/page.tsx", 'PageProps<"/admin/login">'],
  ])("%s 页面入口使用 Next.js 路由类型", async (path, expectedType) => {
    const file = await sourceFile(path);
    const page = file.statements.find(
      (node) =>
        ts.isFunctionDeclaration(node) &&
        node.modifiers?.some(
          (modifier) => modifier.kind === ts.SyntaxKind.DefaultKeyword,
        ),
    );
    expect(page && ts.isFunctionDeclaration(page)).toBe(true);
    if (page && ts.isFunctionDeclaration(page)) {
      expect(page.parameters[0]?.type?.getText(file), path).toBe(expectedType);
    }
  });

  it("博客元数据生成器使用 Next.js 路由类型", async () => {
    for (const path of [
      "src/app/(blog)/[locale]/pages/[id]/page.tsx",
      "src/app/(blog)/[locale]/list/[...slug]/page.tsx",
      "src/app/(blog)/[locale]/archives/[id]/page.tsx",
    ]) {
      const aliases = (await sourceFile(path)).statements.filter(
        (node) =>
          ts.isTypeAliasDeclaration(node) &&
          node.name.text === "GenerateMetadataProps",
      );
      expect(
        aliases.map((node) => node.getText()),
        path,
      ).toEqual([]);
      expect((await sourceFile(path)).getFullText(), path).toMatch(
        /PageProps<"\//,
      );
    }
  });

  it("动态博客布局使用 Next.js LayoutProps", async () => {
    const path = "src/app/(blog)/[locale]/layout.tsx";
    const file = await sourceFile(path);
    const layout = file.statements.find(
      (node) =>
        ts.isFunctionDeclaration(node) &&
        node.modifiers?.some(
          (modifier) => modifier.kind === ts.SyntaxKind.DefaultKeyword,
        ),
    );
    expect(layout && ts.isFunctionDeclaration(layout)).toBe(true);
    if (layout && ts.isFunctionDeclaration(layout)) {
      expect(layout.parameters[0]?.type?.getText(file)).toBe(
        'LayoutProps<"/[locale]">',
      );
    }
  });

  it("后台公共交互参数只维护一份反馈字段", async () => {
    const actionState = await sourceFile(
      "src/app/admin/(dashboard)/lib/action-state.ts",
    );
    const runOptions = actionState.statements.find(
      (node) =>
        ts.isInterfaceDeclaration(node) &&
        node.name.text === "RunAdminMutationOptions",
    );
    expect(runOptions && ts.isInterfaceDeclaration(runOptions)).toBe(true);
    if (runOptions && ts.isInterfaceDeclaration(runOptions)) {
      expect(runOptions.heritageClauses?.[0]?.getText(actionState)).toContain(
        "AdminMutationFeedback",
      );
      expect(
        runOptions.members
          .map((member) => typeMemberName(member))
          .filter((name) =>
            ["refetch", "notifySuccess", "notifyError"].includes(name ?? ""),
          ),
      ).toEqual([]);
    }

    const menuActions = await sourceFile(
      "src/app/admin/(dashboard)/menu/menu-actions.ts",
    );
    const submitOptions = menuActions.statements.find(
      (node) =>
        ts.isInterfaceDeclaration(node) &&
        node.name.text === "SubmitMenuChangesOptions",
    );
    expect(submitOptions && ts.isInterfaceDeclaration(submitOptions)).toBe(
      true,
    );
    if (submitOptions && ts.isInterfaceDeclaration(submitOptions)) {
      expect(
        submitOptions.heritageClauses?.[0]?.getText(menuActions),
      ).toContain("AdminMutationFeedback");
    }
  });

  it("编辑器状态不依赖具体弹窗组件的 Props", async () => {
    const editor = await sourceFile(
      "src/app/admin/(dashboard)/post/edit/components/hooks/use-post-editor.tsx",
    );
    const modalPropImports = editor.statements
      .filter(ts.isImportDeclaration)
      .map((node) => node.moduleSpecifier)
      .filter(ts.isStringLiteral)
      .map((node) => node.text)
      .filter((specifier) => specifier.endsWith("/CategoryFormDialog"));
    expect(modalPropImports).toEqual([]);
  });

  it("评论基础设施不保留旧的公开 DTO 包装器", async () => {
    const declarations = (
      await sourceFile("src/features/comment/server/comment-dto.ts")
    ).statements.filter(
      (node) =>
        ts.isFunctionDeclaration(node) && node.name?.text === "toPublicComment",
    );
    expect(declarations.map((node) => node.getText())).toEqual([]);
  });

  it("媒体上传 schema 导出语义明确的 MediaUploadFile 类型", async () => {
    const aliases = (
      await sourceFile("src/features/media/types/media.upload.ts")
    ).statements.filter(ts.isTypeAliasDeclaration);
    expect(aliases.map((node) => node.name.text)).toContain("MediaUploadFile");
    expect(aliases.map((node) => node.name.text)).not.toContain("MediaEntity");
  });

  it("后台与公开评论使用显式不同名称", async () => {
    const names = (
      await sourceFile(
        "src/features/comment/presentation/comment-view-model.ts",
      )
    ).statements
      .filter(ts.isTypeAliasDeclaration)
      .map((node) => node.name.text);
    expect(names).toContain("AdminCommentViewModel");
    expect(names).toContain("PublicCommentViewModel");
    expect(names).not.toContain("CommentViewModel");
  });
});
