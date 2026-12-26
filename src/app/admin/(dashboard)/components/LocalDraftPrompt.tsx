"use client";

import {
  EditorRecoveryNotice,
  RecoveryAction,
} from "@/app/admin/(dashboard)/components/EditorRecoveryNotices";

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
    <EditorRecoveryNotice
      message={`发现未保存的本地草稿（${new Date(pending.savedAt).toLocaleString()}）。仅保存在当前浏览器，不会自动发布或同步到服务器。`}
      className="mb-4 rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950"
    >
      <RecoveryAction
        className="h-auto p-0 text-inherit underline"
        onClick={restore}
      >
        恢复草稿
      </RecoveryAction>
      <RecoveryAction onClick={discard}>丢弃草稿</RecoveryAction>
    </EditorRecoveryNotice>
  );
}
