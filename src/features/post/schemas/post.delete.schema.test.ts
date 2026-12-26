// @vitest-environment node

import { describe, expect, it } from "vitest";
import { PostDeleteSchema } from "@/features/post/schemas/post.delete.schema";
import { PageDeleteSchema } from "@/features/page/schemas/page.delete.schema";
import { MAX_BATCH_SIZE } from "@/lib/validation/resource-limits";

describe.each([
  { resource: "文章", schema: PostDeleteSchema },
  { resource: "页面", schema: PageDeleteSchema },
])("strict $resource versioned delete input", ({ resource, schema }) => {
  const item = { id: "507f1f77bcf86cd799439011", expectedVersion: 0 };

  it.each([
    { items: [item], force: true },
    { items: [{ ...item, authorId: "forged" }] },
    { items: [] },
  ])("rejects unsupported fields or empty batches: %j", (input) => {
    expect(schema.safeParse(input).success).toBe(false);
  });

  it("rejects duplicate identities even with distinct versions", () => {
    const result = schema.safeParse({
      items: [item, { ...item, expectedVersion: 1 }],
    });
    expect(result.success).toBe(false);
    if (result.success) throw new Error("Expected duplicate rejection");
    expect(result.error.issues).toMatchObject([
      { path: ["items"], message: `${resource}不能重复` },
    ]);
  });

  it("accepts the batch limit and rejects larger batches of distinct ids", () => {
    const items = Array.from({ length: MAX_BATCH_SIZE + 1 }, (_, index) => ({
      id: index.toString(16).padStart(24, "0"),
      expectedVersion: 0,
    }));
    const accepted = items.slice(0, MAX_BATCH_SIZE);
    expect(schema.parse({ items: accepted })).toEqual({ items: accepted });
    expect(schema.safeParse({ items }).success).toBe(false);
  });
});
