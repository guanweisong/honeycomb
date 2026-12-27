// @vitest-environment node

import { describe, expect, it } from "vitest";

import { Permission, can } from "@/lib/auth/permissions";
import { UserLevel } from "@/features/user/types/user.level";

import { getAdminRoutePermission } from "@/app/admin/constants/route-capabilities";
import {
  getMenuForCapabilities,
  menu,
} from "@/app/admin/(dashboard)/config/menu-data";

function paths(items: ReturnType<typeof getMenuForCapabilities>): string[] {
  return items.flatMap((item) => [item.path, ...paths(item.children ?? [])]);
}

describe("admin capability navigation", () => {
  it("declares a capability for every navigation entry", () => {
    const declared = menu.flatMap((item) => [
      getAdminRoutePermission(item.path),
      ...(item.children ?? []).map((child) =>
        getAdminRoutePermission(child.path),
      ),
    ]);

    expect(declared.every(Boolean)).toBe(true);
  });

  it("filters navigation with the shared role capability matrix", () => {
    expect(paths(getMenuForCapabilities(UserLevel.ADMIN))).toContain(
      "/admin/setting",
    );
    expect(paths(getMenuForCapabilities(UserLevel.EDITOR))).not.toContain(
      "/admin/setting",
    );
    expect(paths(getMenuForCapabilities(UserLevel.EDITOR))).toContain(
      "/admin/post/edit",
    );
    expect(paths(getMenuForCapabilities(UserLevel.GUEST))).not.toContain(
      "/admin/post/edit",
    );
    expect(paths(getMenuForCapabilities(UserLevel.GUEST))).toContain(
      "/admin/post/list",
    );
    expect(paths(getMenuForCapabilities(undefined))).toEqual([]);
  });

  it("uses the server matrix permissions for representative entries", () => {
    const setting = menu.find((item) => item.path === "/admin/setting");
    const postCreate = menu
      .find((item) => item.path === "/admin/post")
      ?.children?.find((item) => item.path === "/admin/post/edit");

    expect(setting && getAdminRoutePermission(setting.path)).toBe(
      Permission.settingUpdate,
    );
    expect(postCreate && getAdminRoutePermission(postCreate.path)).toBe(
      Permission.postReadAll,
    );
    expect(postCreate?.additionalPermission).toBe(Permission.postCreate);
  });

  it.each([
    [
      UserLevel.ADMIN,
      [
        "/admin/dashboard",
        "/admin/post",
        "/admin/post/edit",
        "/admin/post/list",
        "/admin/post/category",
        "/admin/page",
        "/admin/page/edit",
        "/admin/page/list",
        "/admin/media",
        "/admin/menu",
        "/admin/tag",
        "/admin/comment",
        "/admin/user",
        "/admin/link",
        "/admin/setting",
        "/admin/account/security",
      ],
    ],
    [
      UserLevel.EDITOR,
      [
        "/admin/dashboard",
        "/admin/post",
        "/admin/post/edit",
        "/admin/post/list",
        "/admin/post/category",
        "/admin/page",
        "/admin/page/edit",
        "/admin/page/list",
        "/admin/media",
        "/admin/menu",
        "/admin/tag",
        "/admin/comment",
        "/admin/user",
        "/admin/link",
        "/admin/account/security",
      ],
    ],
    [
      UserLevel.GUEST,
      [
        "/admin/dashboard",
        "/admin/post",
        "/admin/post/list",
        "/admin/post/category",
        "/admin/page",
        "/admin/page/list",
        "/admin/media",
        "/admin/menu",
        "/admin/comment",
        "/admin/link",
        "/admin/account/security",
      ],
    ],
  ])("matches the %s service capability matrix", (role, expectedPaths) => {
    expect(paths(getMenuForCapabilities(role))).toEqual(expectedPaths);
  });
});

const actionPermissions = [
  Permission.categoryCreate,
  Permission.categoryDelete,
  Permission.categoryUpdate,
  Permission.commentModerate,
  Permission.linkCreate,
  Permission.linkDelete,
  Permission.linkUpdate,
  Permission.mediaUpload,
  Permission.mediaDelete,
  Permission.menuUpdate,
  Permission.pageCreate,
  Permission.pageDelete,
  Permission.pageUpdate,
  Permission.postCreate,
  Permission.postDelete,
  Permission.postUpdate,
  Permission.postManageTags,
  Permission.settingUpdate,
  Permission.tagCreate,
  Permission.tagDelete,
  Permission.tagUpdate,
  Permission.userManage,
] as const;

describe("admin action capability visibility", () => {
  it.each([
    [UserLevel.ADMIN, actionPermissions],
    [
      UserLevel.EDITOR,
      [
        Permission.categoryCreate,
        Permission.categoryDelete,
        Permission.categoryUpdate,
        Permission.mediaUpload,
        Permission.mediaDelete,
        Permission.menuUpdate,
        Permission.pageCreate,
        Permission.pageDelete,
        Permission.pageUpdate,
        Permission.postCreate,
        Permission.postDelete,
        Permission.postUpdate,
        Permission.postManageTags,
        Permission.tagCreate,
        Permission.tagUpdate,
      ],
    ],
    [UserLevel.GUEST, []],
  ])("matches the %s service capability matrix", (role, expected) => {
    expect(
      actionPermissions.filter((permission) => can(role, permission)),
    ).toEqual(expected);
  });
});
