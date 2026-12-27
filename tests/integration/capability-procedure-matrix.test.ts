// @vitest-environment node

import { requireDefined } from "@tests/helpers/require-defined";
import { readFileSync } from "node:fs";
import { join } from "node:path";

import * as ts from "typescript/ast";
import { parseSourceFile } from "@tests/helpers/typescript-source";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  ALL_PERMISSIONS,
  Permission,
  type Permission as PermissionValue,
} from "@/lib/auth/permissions";
import {
  capabilityRegistry,
  type CapabilityConsumer,
} from "@tests/helpers/capability-consumers";
import { createMemoryObservability } from "@tests/helpers/memory-observability";
import { configureObservability } from "@/lib/observability/server/registry";
import { metricLabelValueCatalog } from "@/lib/observability/core/metric-label-values";
import { UserLevel } from "@/features/user/types/user.level";

import { appRouter } from "@/app/trpc/router";
import { capabilityProcedureMatrix } from "@tests/helpers/capability-procedure-matrix-data";
import {
  boundaryCounts,
  callActualProcedure,
  createContext,
  createDatabaseBoundary,
  deniedRoleFor,
  loadRouterSources,
  normalizeDeclarationMatrix,
  type RouterSource,
} from "@tests/helpers/capability-procedure-matrix-test-helpers";

const externalBoundaries = vi.hoisted(() => ({ storage: 0 }));

vi.mock("@/env/client", () => ({
  clientEnv: { NEXT_PUBLIC_ASSET_URL: "https://assets.example.test" },
}));

vi.mock("@/lib/storage/r2-storage", () => ({
  default: {
    getPresignedUrl: async () => {
      externalBoundaries.storage += 1;
      throw new Error("storage boundary reached");
    },
  },
}));

interface RouterDeclaration {
  exportSymbol: string;
  routerObject: ts.ObjectLiteralExpression;
}

interface RouterImport {
  moduleSpecifier: string;
  importedSymbol: string;
  localSymbol: string;
}

interface RouterRegistration {
  registrationKey: string;
  localSymbol: string;
}

async function extractCapabilityProcedureMatrix(
  routerSources: readonly RouterSource[],
  appRouterSource: string,
): Promise<readonly [string, PermissionValue][]> {
  const appSourceFile = await parseSourceFile(
    "app-router.ts",
    appRouterSource,
    ts.ScriptKind.TS,
  );
  const routerImports = readRouterImports(appSourceFile);
  const appDeclaration = findRouterDeclaration(appSourceFile, "app-router.ts");
  const registrations = readRouterRegistrations(
    appDeclaration.routerObject,
    "app-router.ts",
  );
  validateRouterRegistrationBoundary(
    routerSources,
    routerImports,
    registrations,
  );

  const entries: [string, PermissionValue][] = [];

  for (const routerSource of routerSources) {
    const sourceFile = await parseSourceFile(
      routerSource.fileName,
      routerSource.source,
      ts.ScriptKind.TS,
    );
    const routerDeclaration = findRouterDeclaration(
      sourceFile,
      routerSource.fileName,
    );
    const registrationKey = resolveRegistrationKey(
      routerSource,
      routerDeclaration.exportSymbol,
      routerImports,
      registrations,
    );
    const permissionCalls = findAllPermissionProcedureCalls(sourceFile);
    const consumedCalls = new Map<ts.CallExpression, number>();

    for (const property of routerDeclaration.routerObject.properties) {
      if (!ts.isPropertyAssignment(property)) continue;

      const permissionCall = findPermissionProcedureCall(property.initializer);
      if (!permissionCall) continue;
      consumedCalls.set(
        permissionCall,
        (consumedCalls.get(permissionCall) ?? 0) + 1,
      );

      const procedureName = readProcedureName(
        property.name,
        routerSource.fileName,
      );
      entries.push([
        `${registrationKey}.${procedureName}`,
        readPermission(permissionCall, routerSource.fileName, procedureName),
      ]);
    }

    for (const permissionCall of permissionCalls) {
      const consumptionCount = consumedCalls.get(permissionCall) ?? 0;
      if (consumptionCount === 0) {
        throw new Error(
          `${routerSource.fileName} contains an unconsumed permissionProcedure call`,
        );
      }
      if (consumptionCount !== 1) {
        throw new Error(
          `${routerSource.fileName} maps a permissionProcedure call more than once`,
        );
      }
    }
  }

  return normalizeDeclarationMatrix(entries);
}

function findRouterDeclaration(
  sourceFile: ts.SourceFile,
  fileName: string,
): RouterDeclaration {
  const declarations: RouterDeclaration[] = [];
  const visit = (node: ts.Node): void => {
    if (
      ts.isVariableDeclaration(node) &&
      ts.isIdentifier(node.name) &&
      node.initializer &&
      ts.isCallExpression(node.initializer) &&
      ts.isIdentifier(node.initializer.expression) &&
      node.initializer.expression.text === "createTRPCRouter"
    ) {
      const [routerObject] = node.initializer.arguments;
      if (!routerObject || !ts.isObjectLiteralExpression(routerObject)) {
        throw new Error(`${fileName} must pass an object to createTRPCRouter`);
      }
      declarations.push({ exportSymbol: node.name.text, routerObject });
    }
    node.forEachChild(visit);
  };

  visit(sourceFile);
  if (declarations.length !== 1) {
    throw new Error(
      `${fileName} must declare exactly one createTRPCRouter variable`,
    );
  }
  return requireDefined(declarations[0]);
}

function isIdentifierCall(node: ts.CallExpression, name: string): boolean {
  return ts.isIdentifier(node.expression) && node.expression.text === name;
}

function findAllPermissionProcedureCalls(
  sourceFile: ts.SourceFile,
): ts.CallExpression[] {
  const calls: ts.CallExpression[] = [];
  const visit = (node: ts.Node): void => {
    if (
      ts.isCallExpression(node) &&
      isIdentifierCall(node, "permissionProcedure")
    ) {
      calls.push(node);
    }
    node.forEachChild(visit);
  };
  visit(sourceFile);
  return calls;
}

function readRouterImports(sourceFile: ts.SourceFile): RouterImport[] {
  return sourceFile.statements.flatMap((statement) => {
    if (
      !ts.isImportDeclaration(statement) ||
      !ts.isStringLiteral(statement.moduleSpecifier) ||
      !(
        statement.moduleSpecifier.text.endsWith(".router") ||
        statement.moduleSpecifier.text.endsWith("/router")
      ) ||
      !statement.importClause?.namedBindings ||
      !ts.isNamedImports(statement.importClause.namedBindings)
    ) {
      return [];
    }

    const moduleSpecifier = statement.moduleSpecifier.text;
    return statement.importClause.namedBindings.elements.map((element) => ({
      moduleSpecifier,
      importedSymbol: element.propertyName?.text ?? element.name.text,
      localSymbol: element.name.text,
    }));
  });
}

function readRouterRegistrations(
  routerObject: ts.ObjectLiteralExpression,
  fileName: string,
): RouterRegistration[] {
  return routerObject.properties.map((property) => {
    if (
      !ts.isPropertyAssignment(property) ||
      !ts.isIdentifier(property.initializer)
    ) {
      throw new Error(`${fileName} contains a dynamic router registration`);
    }
    return {
      registrationKey: readProcedureName(property.name, fileName),
      localSymbol: property.initializer.text,
    };
  });
}

function validateRouterRegistrationBoundary(
  routerSources: readonly RouterSource[],
  routerImports: readonly RouterImport[],
  registrations: readonly RouterRegistration[],
): void {
  const sourceModules = new Set(
    routerSources.map(({ moduleSpecifier }) => moduleSpecifier),
  );
  if (sourceModules.size !== routerSources.length) {
    throw new Error("Router sources contain a duplicate module specifier");
  }

  const registrationKeys = registrations.map(
    ({ registrationKey }) => registrationKey,
  );
  if (new Set(registrationKeys).size !== registrationKeys.length) {
    throw new Error("appRouter contains a duplicate registration key");
  }

  for (const routerImport of routerImports) {
    if (!sourceModules.has(routerImport.moduleSpecifier)) {
      throw new Error(
        `Registered router import ${routerImport.localSymbol} has no source`,
      );
    }
    const matches = registrations.filter(
      ({ localSymbol }) => localSymbol === routerImport.localSymbol,
    );
    if (matches.length === 0) {
      throw new Error(
        `Router source ${routerImport.moduleSpecifier} is not registered`,
      );
    }
    if (matches.length > 1) {
      throw new Error(
        `Router ${routerImport.localSymbol} is registered more than once`,
      );
    }
  }

  for (const registration of registrations) {
    const matches = routerImports.filter(
      ({ localSymbol }) => localSymbol === registration.localSymbol,
    );
    if (matches.length !== 1) {
      throw new Error(
        `Registration ${registration.registrationKey} has no unique router import`,
      );
    }
  }
}

function resolveRegistrationKey(
  routerSource: RouterSource,
  exportSymbol: string,
  routerImports: readonly RouterImport[],
  registrations: readonly RouterRegistration[],
): string {
  const imports = routerImports.filter(
    ({ moduleSpecifier, importedSymbol }) =>
      moduleSpecifier === routerSource.moduleSpecifier &&
      importedSymbol === exportSymbol,
  );
  if (imports.length !== 1) {
    throw new Error(
      `Router source ${routerSource.moduleSpecifier} is not registered by export symbol`,
    );
  }

  const registration = registrations.find(
    ({ localSymbol }) => localSymbol === requireDefined(imports[0]).localSymbol,
  );
  if (!registration) {
    throw new Error(
      `Router source ${routerSource.moduleSpecifier} is not registered in appRouter`,
    );
  }
  return registration.registrationKey;
}

function findPermissionProcedureCall(
  initializer: ts.Expression,
): ts.CallExpression | undefined {
  let current: ts.Expression = initializer;

  while (ts.isCallExpression(current)) {
    if (isIdentifierCall(current, "permissionProcedure")) return current;
    if (!ts.isPropertyAccessExpression(current.expression)) return undefined;
    current = current.expression.expression;
  }

  return undefined;
}

function readProcedureName(name: ts.PropertyName, fileName: string): string {
  if (ts.isIdentifier(name) || ts.isStringLiteral(name)) return name.text;
  throw new Error(`${fileName} uses an unsupported protected procedure name`);
}

function readPermission(
  permissionCall: ts.CallExpression,
  fileName: string,
  procedureName: string,
): PermissionValue {
  const [argument] = permissionCall.arguments;
  if (
    !argument ||
    !ts.isPropertyAccessExpression(argument) ||
    !ts.isIdentifier(argument.expression) ||
    argument.expression.text !== "Permission"
  ) {
    throw new Error(
      `${fileName}:${procedureName} must use a direct Permission member`,
    );
  }

  const permission = Permission[argument.name.text as keyof typeof Permission];
  if (!permission) {
    throw new Error(
      `${fileName}:${procedureName} contains unknown permission ${argument.name.text}`,
    );
  }
  return permission;
}

const sampleRouterSource: RouterSource = {
  moduleSpecifier: "./sample.router",
  fileName: "sample.router.ts",
  source: `export const sampleRouter = createTRPCRouter({
    read: permissionProcedure(Permission.postReadAll).query(() => null),
  });`,
};

const sampleAppRouterSource = `
  import { sampleRouter } from "./sample.router";
  export const appRouter = createTRPCRouter({
    sample: sampleRouter,
  });
`;

describe("capability procedure matrix", () => {
  beforeEach(() => {
    externalBoundaries.storage = 0;
  });
  afterEach(() => configureObservability());

  it("catalogs ordinary media procedures and retires lifecycle endpoints", () => {
    const registered = new Set(capabilityProcedureMatrix.map(([path]) => path));
    for (const procedure of [
      "page.creationResult",
      "media.prepareUpload",
      "media.registerUpload",
    ]) {
      expect(registered.has(procedure)).toBe(true);
      expect(metricLabelValueCatalog.procedure.has(procedure)).toBe(true);
    }
    for (const retired of [
      "media.getPresignedUrl",
      "media.upload",
      "media.beginUpload",
      "media.confirmUpload",
      "media.status",
      "media.reconcile",
    ]) {
      expect(registered.has(retired)).toBe(false);
      expect(metricLabelValueCatalog.procedure.has(retired)).toBe(false);
    }
  });

  it("covers all 35 permissions with 42 procedure gates, three data scopes and one conditional command gate", () => {
    expect(capabilityProcedureMatrix).toHaveLength(42);
    expect(new Set(capabilityProcedureMatrix.map(([path]) => path)).size).toBe(
      42,
    );
    const procedurePermissions = new Set(
      capabilityProcedureMatrix.map(([, permission]) => permission),
    );
    const dataScopePermissions = ALL_PERMISSIONS.filter((permission) => {
      const consumers: readonly CapabilityConsumer[] =
        capabilityRegistry[permission].consumers;
      return consumers.includes("trpc-data");
    });
    const registeredProcedurePermissions = ALL_PERMISSIONS.filter(
      (permission) => {
        const consumers: readonly CapabilityConsumer[] =
          capabilityRegistry[permission].consumers;
        return consumers.includes("trpc");
      },
    );
    expect(ALL_PERMISSIONS).not.toContain("media:manage-uploads");
    expect(procedurePermissions.size).toBe(31);
    const commandPermissions = ALL_PERMISSIONS.filter((permission) => {
      const consumers: readonly CapabilityConsumer[] =
        capabilityRegistry[permission].consumers;
      return consumers.includes("command");
    });
    expect(commandPermissions).toEqual([Permission.postManageTags]);
    expect(procedurePermissions).toEqual(
      new Set(registeredProcedurePermissions),
    );
    expect(dataScopePermissions).toEqual([
      Permission.commentReadPrivate,
      Permission.pageReadUnpublished,
      Permission.postReadUnpublished,
    ]);
    expect(
      dataScopePermissions.some((permission) =>
        procedurePermissions.has(permission),
      ),
    ).toBe(false);
    expect(
      new Set([
        ...procedurePermissions,
        ...dataScopePermissions,
        ...commandPermissions,
      ]),
    ).toEqual(new Set(ALL_PERMISSIONS));
  });

  it("matches direct capability declarations in every real registered router", async () => {
    const appRouterSource = readFileSync(
      join(process.cwd(), "src/app/trpc/router.ts"),
      "utf8",
    );
    const expected = capabilityProcedureMatrix.map(
      ([path, permission]) => [path, permission] as const,
    );

    expect(
      await extractCapabilityProcedureMatrix(
        loadRouterSources(),
        appRouterSource,
      ),
    ).toEqual(normalizeDeclarationMatrix(expected));
  });

  it.each(capabilityProcedureMatrix)(
    "%s rejects a real caller before its handler reaches any boundary",
    async (path, _permission, allowedRoles, input) => {
      configureObservability(createMemoryObservability());
      const counts = boundaryCounts(externalBoundaries);
      const db = createDatabaseBoundary(counts);

      await expect(
        callActualProcedure(
          appRouter,
          path,
          createContext(deniedRoleFor(allowedRoles), db),
          input,
        ),
      ).rejects.toMatchObject({ code: "FORBIDDEN" });

      expect(boundaryCounts(externalBoundaries, counts.database)).toEqual({
        database: 0,
        storage: 0,
      });
    },
  );

  it.each(capabilityProcedureMatrix)(
    "%s reaches its real first boundary when authorization is allowed",
    async (path, _permission, allowedRoles, input, firstBoundary) => {
      configureObservability(createMemoryObservability());
      const counts = boundaryCounts(externalBoundaries);
      const db = createDatabaseBoundary(counts);

      await callActualProcedure(
        appRouter,
        path,
        createContext(
          allowedRoles.includes(UserLevel.GUEST)
            ? UserLevel.GUEST
            : allowedRoles.includes(UserLevel.EDITOR)
              ? UserLevel.EDITOR
              : UserLevel.ADMIN,
          db,
        ),
        input,
      ).catch(() => undefined);

      expect(
        boundaryCounts(externalBoundaries, counts.database)[firstBoundary],
      ).toBeGreaterThan(0);
    },
  );

  it.each([
    [
      "alias",
      `const reader = permissionProcedure(Permission.postReadAll);
       export const sampleRouter = createTRPCRouter({ read: reader.query(() => null) });`,
    ],
    [
      "wrapper",
      `const reader = () => permissionProcedure(Permission.postReadAll);
       export const sampleRouter = createTRPCRouter({ read: reader().query(() => null) });`,
    ],
  ])(
    "fails closed for an unconsumed permissionProcedure %s",
    async (_case, source) => {
      await expect(
        extractCapabilityProcedureMatrix(
          [{ ...sampleRouterSource, source }],
          sampleAppRouterSource,
        ),
      ).rejects.toThrow(/unconsumed permissionProcedure/i);
    },
  );

  it("exposes a router registration rename to the baseline comparison", async () => {
    const renamedMatrix = await extractCapabilityProcedureMatrix(
      [sampleRouterSource],
      sampleAppRouterSource.replace(
        "sample: sampleRouter",
        "renamed: sampleRouter",
      ),
    );

    expect(renamedMatrix).toEqual([["renamed.read", Permission.postReadAll]]);
  });
});
