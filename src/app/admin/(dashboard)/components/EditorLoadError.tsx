"use client";

import Link from "next/link";
import { Button } from "@/components/ui/button";
import { LoadingButton } from "@/components/LoadingButton";
import { Alert, AlertDescription } from "@/components/ui/alert";

export function EditorLoadError({
  kind,
  notFound,
  listHref,
  onRetry,
}: {
  kind: "文章" | "页面";
  notFound: boolean;
  listHref: string;
  onRetry: () => Promise<unknown>;
}) {
  const retry = async () => {
    try {
      await onRetry();
    } catch {
      // Keep the actionable error visible if the retry also fails.
    }
  };

  return (
    <Alert variant="destructive" className="gap-4 p-6">
      <AlertDescription>
        {notFound ? `${kind}不存在或已被删除` : `${kind}加载失败，请稍后重试`}
      </AlertDescription>
      <div className="flex gap-3">
        <LoadingButton type="button" loadingLabel="正在重试…" onClick={retry}>
          重试
        </LoadingButton>
        <Button variant="outline" asChild>
          <Link href={listHref}>返回{kind}列表</Link>
        </Button>
      </div>
    </Alert>
  );
}
