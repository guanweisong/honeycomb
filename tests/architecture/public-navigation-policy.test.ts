// @vitest-environment node
import * as ts from "typescript/ast";
import { parseSourceFile } from "@tests/helpers/typescript-source";
import { sourceFile, sourceFiles } from "@tests/helpers/source-files";
import { describe, expect, it } from "vitest";

// Oxlint does not yet provide Next's location-assign-relative-destination rule.
// Preserve the direct static URL contract without a dependency on ESLint.
function relativeNavigation(source: ts.SourceFile): string[] {
  const violations: string[] = [];
  const name = (node: ts.Expression) => {
    if (ts.isPropertyAccessExpression(node)) return node.name.text;
    if (
      ts.isElementAccessExpression(node) &&
      ts.isStringLiteral(node.argumentExpression)
    )
      return node.argumentExpression.text;
    return undefined;
  };
  function isLocation(node: ts.Expression): boolean {
    if (ts.isIdentifier(node)) return node.text === "location";
    return (
      (ts.isPropertyAccessExpression(node) ||
        ts.isElementAccessExpression(node)) &&
      ts.isIdentifier(node.expression) &&
      ["window", "globalThis", "document", "self"].includes(
        node.expression.text,
      ) &&
      name(node) === "location"
    );
  }
  function prefix(node: ts.Expression): string | undefined {
    if (ts.isStringLiteralLikeNode(node)) return node.text;
    if (ts.isTemplateExpression(node)) return node.head.text;
    if (ts.isParenthesizedExpression(node)) return prefix(node.expression);
    if (
      ts.isBinaryExpression(node) &&
      node.operatorToken.kind === ts.SyntaxKind.PlusToken
    )
      return prefix(node.left);
    return undefined;
  }
  function check(
    target: ts.Expression,
    value: ts.Expression,
    property: string,
  ) {
    if (
      !(
        ts.isPropertyAccessExpression(target) ||
        ts.isElementAccessExpression(target)
      ) ||
      name(target) !== property ||
      !isLocation(target.expression)
    )
      return;
    const destination = prefix(value);
    if (
      destination !== undefined &&
      !/^(?:[a-z][\w+.-]*:|\/\/)/i.test(destination)
    )
      violations.push(target.getText(source));
  }
  function visit(node: ts.Node) {
    if (ts.isCallExpression(node) && node.arguments[0])
      check(node.expression, node.arguments[0], "assign");
    if (
      ts.isBinaryExpression(node) &&
      node.operatorToken.kind === ts.SyntaxKind.EqualsToken
    )
      check(node.left, node.right, "href");
    node.forEachChild(visit);
  }
  visit(source);
  return violations;
}

describe("internal navigation lint compatibility", () => {
  it("detects direct relative assignments and calls while allowing external URLs", async () => {
    const source = await parseSourceFile(
      "fixture.ts",
      `window.location.assign('/articles'); globalThis.location['href'] = \`/list/\${slug}\`; location.assign('https://example.test'); document.location.href = '//example.test';`,
    );
    expect(relativeNavigation(source)).toEqual([
      "window.location.assign",
      "globalThis.location['href']",
    ]);
  });
  it("does not turn internal reader navigation into hard page loads", async () => {
    const violations = (
      await Promise.all(
        sourceFiles("src").map(async (path) =>
          relativeNavigation(await sourceFile(path)).map(
            (v) => `${path}: ${v}`,
          ),
        ),
      )
    ).flat();
    expect(violations).toEqual([]);
  });
});
