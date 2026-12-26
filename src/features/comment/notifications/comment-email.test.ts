// @vitest-environment node

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createMemoryObservability } from "@tests/helpers/memory-observability";
import { MetricName } from "@/lib/observability/core/names";
import { configureObservability } from "@/lib/observability/server";

const sendMock = vi.fn();

vi.mock("resend", () => ({
  Resend: class {
    emails = { send: sendMock };
  },
}));
vi.mock(
  "@/features/comment/notifications/templates/AdminCommentEmailMessage",
  () => ({
    default: () => "<html><body>synthetic comment</body></html>",
  }),
);
import { sendCommentEmail } from "@/features/comment/notifications/comment-email";

const payload = {
  setting: { siteName: { zh: "站点", en: "Site" } },
  currentComment: {
    id: "comment-1",
    author: "Reader",
    content: "Comment",
    site: null,
    email: "reader@example.com",
    parentId: null,
    postId: null,
    pageId: null,
    customId: null,
    status: null,
    createdAt: null,
    updatedAt: null,
    userAgent: null,
    ip: null,
    post: null,
    page: null,
  },
} satisfies Parameters<typeof sendCommentEmail>[0];

describe("comment email observability", () => {
  beforeEach(() => {
    sendMock.mockReset();
    vi.stubEnv("RESEND_API_KEY", "test-key");
    vi.stubEnv("RESEND_FROM_EMAIL", "sender@example.com");
    vi.stubEnv("ADMIN_EMAIL", "admin@example.com");
  });

  afterEach(() => {
    configureObservability();
    vi.unstubAllEnvs();
  });

  it("records email success without recipient labels", async () => {
    const memory = createMemoryObservability();
    configureObservability(memory);
    sendMock.mockResolvedValue({ data: { id: "message-1" } });

    await sendCommentEmail(payload);

    expect(sendMock.mock.calls[0]?.[0]).toMatchObject({
      html: "<html><body>synthetic comment</body></html>",
    });
    expect(sendMock.mock.calls[0]?.[0]).not.toHaveProperty("react");
    expect(memory.metricEvents.map(({ name }) => name)).toEqual([
      MetricName.externalServiceOperationsTotal,
      MetricName.externalServiceOperationDurationMs,
    ]);
    expect(
      memory.metricEvents.every(
        (event) =>
          event.labels.service === "email" &&
          event.labels.operation === "send" &&
          event.labels.outcome === "success",
      ),
    ).toBe(true);
    expect(JSON.stringify(memory.metricEvents)).not.toContain("example.com");
  });

  it("records email failures and rethrows the provider error", async () => {
    const memory = createMemoryObservability();
    configureObservability(memory);
    const failure = new Error("recipient admin@example.com rejected");
    sendMock.mockRejectedValue(failure);

    await expect(sendCommentEmail(payload)).rejects.toBe(failure);
    expect(memory.metricEvents.map(({ name }) => name)).toEqual([
      MetricName.externalServiceOperationsTotal,
      MetricName.externalServiceErrorsTotal,
      MetricName.externalServiceOperationDurationMs,
    ]);
    expect(JSON.stringify(memory.metricEvents)).not.toContain("example.com");
  });

  it("records a resolved provider error as a safe email failure", async () => {
    const memory = createMemoryObservability();
    configureObservability(memory);
    sendMock.mockResolvedValue({
      data: null,
      error: { message: "recipient admin@example.com rejected" },
    });

    await expect(sendCommentEmail(payload)).rejects.toThrow(
      "Email delivery failed",
    );

    expect(memory.metricEvents.map(({ name }) => name)).toEqual([
      MetricName.externalServiceOperationsTotal,
      MetricName.externalServiceErrorsTotal,
      MetricName.externalServiceOperationDurationMs,
    ]);
    expect(JSON.stringify(memory.metricEvents)).not.toContain("example.com");
    expect(JSON.stringify(memory.logEvents)).not.toContain("example.com");
    expect(JSON.stringify(memory.logEvents)).not.toContain("rejected");
  });

  it("uses the approved generic subject for a custom comment", async () => {
    sendMock.mockResolvedValue({ data: { id: "message-1" } });
    await sendCommentEmail({
      ...payload,
      currentComment: { ...payload.currentComment, customId: "custom-1" },
    });
    expect(sendMock.mock.calls[0]?.[0]).toMatchObject({
      subject: "[站点]自定义内容收到评论",
    });
  });
});
