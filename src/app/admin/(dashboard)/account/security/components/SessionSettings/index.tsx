"use client";

import { focusDialogOpener } from "@/lib/hooks/use-dialog-return-focus";
import { EmptyState } from "@/components/EmptyState";

import { Item } from "@/components/Item";
import { RetryAlert } from "@/components/Alert";
import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useCurrentUser } from "@/app/admin/(dashboard)/providers/use-current-user";
import { useAccountMutation } from "@/app/admin/(dashboard)/account/security/components/use-account-mutation";
import { authClient } from "@/lib/auth/client";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Dialog } from "@/components/Dialog";
import { toast } from "sonner";
import { parseSessionList } from "@/app/admin/(dashboard)/account/security/components/SessionSettings/session-contract";
import { formatAccountSecurityDate } from "@/app/admin/(dashboard)/account/security/components/account-security-date";

function getDeviceName(userAgent: string | null | undefined) {
  if (!userAgent) return "未知设备";
  if (/iphone|ipad/i.test(userAgent)) return "iPhone / iPad";
  if (/android/i.test(userAgent)) return "Android 设备";
  if (/macintosh|mac os/i.test(userAgent)) return "Mac 设备";
  if (/windows/i.test(userAgent)) return "Windows 设备";
  return "其他设备";
}

const SessionSettings = () => {
  const { user } = useCurrentUser();
  return <SessionPanel key={user?.id} userId={user?.id} />;
};

const SessionPanel = ({ userId }: { userId?: string }) => {
  const mutation = useAccountMutation();
  const isRevoking = mutation.pending;
  const [isRevokeDialogOpen, setIsRevokeDialogOpen] = useState(false);
  const queryClient = useQueryClient();
  const sessionsQuery = useQuery({
    queryKey: ["account-security", "sessions", userId],
    queryFn: async () => {
      const result = await authClient.listSessions();
      if (result.error)
        throw new Error(result.error.message || "登录会话加载失败");
      return parseSessionList(result.data ?? []);
    },
    staleTime: 0,
  });
  const sessions = sessionsQuery.data;
  const isLoading = sessionsQuery.isPending;

  useEffect(() => {
    if (sessionsQuery.error) toast.error("登录会话加载失败，请稍后重试");
  }, [sessionsQuery.error]);

  const revokeOtherSessions = () =>
    mutation.run({
      // Keep the explicit refresh below as the sole post-commit refresh.
      mutate: () => authClient.revokeOtherSessions({}, { disableSignal: true }),
      failure: "退出其他设备失败",
      success: "其他设备已退出登录",
      committed: () => setIsRevokeDialogOpen(false),
      refresh: () =>
        queryClient.invalidateQueries(
          { queryKey: ["account-security", "sessions", userId] },
          { throwOnError: true },
        ),
    });

  return (
    <section className="space-y-4">
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="text-sm text-muted-foreground">
            查看当前账号的有效登录设备。
          </p>
        </div>
        <Button
          data-testid="revoke-other-sessions-button"
          type="button"
          variant="outline"
          size="sm"
          disabled={isRevoking || !sessions || sessions.length < 2}
          onClickCapture={focusDialogOpener}
          onClick={() => setIsRevokeDialogOpen(true)}
        >
          退出其他设备
        </Button>
      </div>

      {isLoading ? (
        <div className="space-y-3" aria-label="正在加载登录会话">
          <Skeleton className="h-16 w-full" />
          <Skeleton className="h-16 w-full" />
        </div>
      ) : sessionsQuery.error && !sessions ? (
        <div className="space-y-3">
          <RetryAlert
            description="登录会话加载失败，请稍后重试。"
            retrying={sessionsQuery.isFetching}
            onRetry={() => sessionsQuery.refetch()}
          />
        </div>
      ) : !sessions?.length ? (
        <EmptyState
          title="暂无有效登录会话。"
          className="items-start text-left"
        />
      ) : (
        <ul className="space-y-3">
          {sessions.map((session) => (
            <Item
              key={session.id}
              title={getDeviceName(session.userAgent)}
              description={
                <>
                  {session.ipAddress || "未知 IP"} · 登录于{" "}
                  {formatAccountSecurityDate(session.createdAt)}
                  <br />
                  到期于 {formatAccountSecurityDate(session.expiresAt)}
                </>
              }
            />
          ))}
        </ul>
      )}

      <Dialog
        open={isRevokeDialogOpen}
        onOpenChange={(open) => {
          if (!open) mutation.cancelFeedback();
          setIsRevokeDialogOpen(open);
        }}
        title="退出其他设备"
        description="确认后，其他设备上的登录会话将立即失效。当前设备不会退出。"
        onOK={revokeOtherSessions}
        OKProps={{ children: "确认退出", disabled: mutation.pending }}
        type="danger"
      />
    </section>
  );
};

export default SessionSettings;
/**
 * 会话设置组件，负责展示和撤销当前用户会话。
 */
