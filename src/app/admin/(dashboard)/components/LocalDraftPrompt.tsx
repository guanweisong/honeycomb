"use client";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";

export function LocalDraftPrompt({
  pending,
  restore,
  discard,
}: {
  pending: { savedAt: number } | null;
  restore: () => void;
  discard: () => void;
}) {
  if (!pending) return null;
  return (
    <Alert
      role="status"
      className="mb-4 rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950"
    >
      <AlertDescription className="text-inherit">
        发现未保存的本地草稿（{new Date(pending.savedAt).toLocaleString()}
        ）。仅保存在当前浏览器，不会自动发布或同步到服务器。
      </AlertDescription>
      <div className="mt-2 flex gap-3">
        <Button
          variant="link"
          size="xs"
          type="button"
          className="h-auto p-0 text-inherit underline"
          onClick={restore}
        >
          恢复草稿
        </Button>
        <Button
          variant="link"
          size="xs"
          type="button"
          className="h-auto p-0 text-inherit font-normal underline"
          onClick={discard}
        >
          丢弃草稿
        </Button>
      </div>
    </Alert>
  );
}
