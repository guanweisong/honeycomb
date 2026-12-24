import { API } from "typescript/async";
import * as ts from "typescript/ast";
import type { ScriptKind, SourceFile } from "typescript/ast";
import { afterAll } from "vitest";

let compiler: API | undefined;

export function typeScriptAPI(): API {
  return (compiler ??= new API());
}

afterAll(async () => {
  const current = compiler;
  compiler = undefined;
  await current?.close();
});

/** The decoded syntax tree is local; release the compiler's remote lease immediately. */
export async function parseSourceFile(
  path: string,
  source: string,
  scriptKind?: ScriptKind,
): Promise<SourceFile> {
  const lease = await typeScriptAPI().createSourceFile(path, source, {
    scriptKind,
  });
  try {
    return lease.sourceFile;
  } finally {
    await lease.dispose();
  }
}

/** Await each predicate without accidentally treating a Promise as truthy. */
export async function filterAsync<T>(
  values: readonly T[],
  predicate: (value: T) => boolean | Promise<boolean>,
): Promise<T[]> {
  const result: T[] = [];
  for (const value of values) if (await predicate(value)) result.push(value);
  return result;
}

export function typeMemberName(member: ts.TypeElement): string | undefined {
  if (
    ts.isPropertySignatureDeclaration(member) ||
    ts.isMethodSignatureDeclaration(member) ||
    ts.isGetAccessorDeclaration(member) ||
    ts.isSetAccessorDeclaration(member)
  )
    return member.name.getText();
  return undefined;
}
