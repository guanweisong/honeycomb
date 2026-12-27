import { vi, type Mock } from "vitest";
import type { User } from "@/lib/trpc/context";
import type { Context } from "@/lib/trpc/context";
import { UserLevel } from "@/features/user/types/user.level";
import type { Database } from "@/lib/db/db";

type MockQueryModel = {
  findMany: Mock;
  findFirst: Mock;
};

type MockQuery = {
  category: MockQueryModel;
  tag: MockQueryModel;
  comment: MockQueryModel;
  page: MockQueryModel;
  post: MockQueryModel;
  menu: MockQueryModel;
};

export type MockDb = {
  select: Mock;
  from: Mock;
  where: Mock;
  groupBy: Mock;
  leftJoin: Mock;
  orderBy: Mock;
  limit: Mock;
  offset: Mock;
  insert: Mock;
  values: Mock;
  onConflictDoUpdate: Mock;
  onConflictDoNothing: Mock;
  returning: Mock;
  delete: Mock;
  update: Mock;
  set: Mock;
  batch: Mock;
  resultKind: Mock;
  _: Mock;
  prepare: Mock;
  run: Mock;
  all: Mock;
  get: Mock;
  dbValues: Mock;
  execute: Mock;
  transaction: Mock;
  rollback: Mock;
  commit: Mock;
  query: MockQuery;
};

const ordinaryMediaColumns = [
  "id",
  "key",
  "name",
  "size",
  "type",
  "url",
  "color",
  "height",
  "width",
  "created_at",
  "updated_at",
];
/** Exact technical-schema probe only; other all() calls retain the existing chain behavior. */
const mockAll = (mockDb: MockDb, query: unknown) =>
  query === "PRAGMA table_info(media)"
    ? Promise.resolve(ordinaryMediaColumns.map((name) => ({ name })))
    : mockDb;

export const createMockDb = (): MockDb => {
  const chain = (): MockDb => mockDb;

  const mockDb: MockDb = {
    select: vi.fn(chain),
    from: vi.fn(chain),
    where: vi.fn(chain),
    groupBy: vi.fn(chain),
    leftJoin: vi.fn(chain),
    orderBy: vi.fn(chain),
    limit: vi.fn(chain),
    offset: vi.fn(chain),
    insert: vi.fn(chain),
    values: vi.fn(chain),
    onConflictDoUpdate: vi.fn(chain),
    onConflictDoNothing: vi.fn(chain),
    returning: vi.fn(chain),
    delete: vi.fn(chain),
    update: vi.fn(chain),
    set: vi.fn(chain),
    batch: vi.fn(chain),
    resultKind: vi.fn(chain),
    _: vi.fn(chain),
    prepare: vi.fn(chain),
    run: vi.fn(chain),
    all: vi.fn((query: unknown) => mockAll(mockDb, query)),
    get: vi.fn(chain),
    dbValues: vi.fn(chain),
    execute: vi.fn(chain),
    transaction: vi.fn(async (callback: (tx: MockDb) => unknown) =>
      callback(mockDb),
    ),
    rollback: vi.fn(chain),
    commit: vi.fn(chain),
    query: {
      category: {
        findMany: vi.fn(chain),
        findFirst: vi.fn(chain),
      },
      tag: {
        findMany: vi.fn(chain),
        findFirst: vi.fn(chain),
      },
      comment: {
        findMany: vi.fn(chain),
        findFirst: vi.fn(chain),
      },
      page: {
        findMany: vi.fn(chain),
        findFirst: vi.fn(chain),
      },
      post: {
        findMany: vi.fn(chain),
        findFirst: vi.fn(chain),
      },
      menu: {
        findMany: vi.fn(chain),
        findFirst: vi.fn(chain),
      },
    },
  };

  return mockDb;
};

/** 将链式 mock 集中适配为 Drizzle 数据库；测试不再在每个调用点伪装成 never。 */
export const asMockDatabase = (mockDb: object): Database =>
  mockDb as unknown as Database;

export const resetMockDb = ({ query, ...mockDb }: MockDb) => {
  for (const mock of Object.values(mockDb)) mock.mockReset();
  for (const model of Object.values(query))
    for (const mock of Object.values(model)) mock.mockReset();
};

export const createMockContext = (
  user?: User | null,
  db?: MockDb,
): Context => ({
  db: asMockDatabase(db ?? createMockDb()),
  user: user ?? null,
  header: new Headers(),
  hasRequest: false,
  requestId: "test-request",
});

export const createAdminUser = (id: string): User => ({
  id,
  level: UserLevel.ADMIN,
});

export const createGuestUser = (id: string): User => ({
  id,
  level: UserLevel.GUEST,
});
