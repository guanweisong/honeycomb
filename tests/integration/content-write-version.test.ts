// @vitest-environment node

import { expect, it } from "vitest";
import { VersionSchema } from "@/lib/validation/version.schema";
import { PostUpdateSchema } from "@/features/post/schemas/post.update.schema";
import { PostDeleteSchema } from "@/features/post/schemas/post.delete.schema";
import { PageUpdateSchema } from "@/features/page/schemas/page.update.schema";
import { MenuSaveSnapshotSchema } from "@/features/menu/schemas/menu.save-snapshot.schema";
import { SettingAdminUpdateSchema } from "@/features/setting/schemas/setting.admin-update.schema";
import { SettingPatchSchema } from "@/features/setting/schemas/setting.patch.schema";
import { PostWithRelationsSchema } from "@/features/post/schemas/post.read-model.schema";
import { PageDeleteSchema } from "@/features/page/schemas/page.delete.schema";

it("requires a nonnegative safe integer version in every versioned content, menu and setting contract", () => {
  const id = "507f1f77bcf86cd799439011";
  const consumers = [
    (expectedVersion: unknown) =>
      MenuSaveSnapshotSchema.safeParse({
        expectedVersion,
        items: [{ id, power: 1 }],
      }).success,
    (expectedVersion: unknown) =>
      SettingAdminUpdateSchema.safeParse({
        id,
        expectedVersion,
        siteName: {},
        siteSubName: {},
        siteCopyright: {},
        siteSignature: {},
        siteRecordNo: "test",
      }).success,
    (expectedVersion: unknown) =>
      SettingPatchSchema.safeParse({
        id,
        expectedVersion,
        siteRecordNo: "test",
      }).success,
    (version: unknown) =>
      PostWithRelationsSchema.shape.version.safeParse(version).success,
    (expectedVersion: unknown) =>
      PostUpdateSchema.safeParse({
        id,
        expectedVersion,
        title: { en: "Title" },
      }).success,
    (expectedVersion: unknown) =>
      PageUpdateSchema.safeParse({
        id,
        expectedVersion,
        title: { zh: "标题", en: "Title" },
      }).success,
    (expectedVersion: unknown) =>
      PostDeleteSchema.safeParse({ items: [{ id, expectedVersion }] }).success,
    (expectedVersion: unknown) =>
      PageDeleteSchema.safeParse({ items: [{ id, expectedVersion }] }).success,
  ];

  for (const value of [0, 1, Number.MAX_SAFE_INTEGER]) {
    expect(VersionSchema.parse(value)).toBe(value);
    for (const parse of consumers) expect(parse(value)).toBe(true);
  }
  for (const value of [
    -1,
    0.5,
    Number.MAX_SAFE_INTEGER + 1,
    "0",
    null,
    undefined,
    Infinity,
    NaN,
  ]) {
    expect(VersionSchema.safeParse(value).success).toBe(false);
    for (const parse of consumers) expect(parse(value)).toBe(false);
  }
});
