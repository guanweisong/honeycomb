// @vitest-environment node
import { lintFixtures } from "@tests/helpers/oxlint-fixtures";
import { describe, expect, it } from "vitest";

const exceptions = [
  "src/app/(blog)/components/Menu/index.tsx",
  "src/app/admin/(dashboard)/components/AdminClientShell/index.tsx",
  "src/app/admin/(dashboard)/components/AdminLayout/index.tsx",
  "src/app/admin/(dashboard)/components/AdminNavigation/index.tsx",
  "src/app/(blog)/components/features/comment/public/components/hooks/use-comment-identity.ts",
  "src/app/admin/(dashboard)/components/PhotoPicker/index.tsx",
  "src/app/admin/(dashboard)/media/components/media-query.ts",
  "src/app/admin/(dashboard)/menu/components/use-menu-tree-editor.ts",
  "src/app/admin/(dashboard)/post/edit/components/hooks/use-post-editor.tsx",
  "src/app/admin/(dashboard)/account/security/components/PasskeySettings/index.tsx",
  "src/app/admin/login/components/LoginClient/index.tsx",
  "src/lib/hooks/use-mounted.ts",
];

describe("React lint policy", () => {
  it("enforces effect and mutation checks, retaining only exact documented exceptions", () => {
    const ordinary = "src/components/audit-lint-probe.ts";
    const source = `
      import { useEffect, useState } from "react";
      declare const external: any;
      export const assigned: string = external;
      console.log(assigned);
      export function useIllegalEffect() {
        const [value, setValue] = useState(0);
        useEffect(() => { setValue(1); }, []);
        return value;
      }
      export function useIllegalMutation({ user }: {user: {name: string}}) {
        useState(0);
        user.name = "new";
        return user.name;
      }
    `;
    const diagnostics = lintFixtures(
      Object.fromEntries(
        [ordinary, ...exceptions].map((file) => [file, source]),
      ),
    );
    expect(
      diagnostics
        .filter((message) => message.code === "react(set-state-in-effect)")
        .map((message) => message.filename),
    ).toEqual([ordinary]);
    for (const file of [ordinary, ...exceptions]) {
      for (const code of [
        "react(immutability)",
        "eslint(no-console)",
        "typescript(no-unsafe-assignment)",
      ]) {
        expect(diagnostics).toContainEqual(
          expect.objectContaining({ filename: file, code, severity: "error" }),
        );
      }
    }
  }, 30_000);
  it("checks deprecated React lifecycle aliases without ESLint", () => {
    const file = "src/components/legacy-lifecycle-probe.tsx";
    const diagnostics = lintFixtures({
      [file]: `import { Component } from "react"; export class Legacy extends Component { componentWillMount() {} render() { return <div/>; } }`,
    });
    expect(diagnostics).toContainEqual(
      expect.objectContaining({
        filename: file,
        code: "react(no-unsafe)",
        severity: "error",
      }),
    );
  }, 30_000);
});
