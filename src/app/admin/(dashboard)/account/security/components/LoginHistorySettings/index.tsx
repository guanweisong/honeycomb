"use client";

import { EmptyState } from "@/components/EmptyState";

import { Item } from "@/components/Item";
import { RetryAlert } from "@/components/Alert";
import { useEffect } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { trpc } from "@/lib/trpc/client/trpc";
import { toast } from "sonner";

import type { LoginHistoryEvent } from "@/features/user/account-security/login-history-events";
import { SOCIAL_PROVIDER_LABELS } from "@/lib/auth/providers";
import { formatAccountSecurityDate } from "@/app/admin/(dashboard)/account/security/components/account-security-date";

const eventLabels: Record<LoginHistoryEvent, string> = {
  LOGIN_SUCCESS: "登录成功",
  LOGIN_FAILURE: "登录失败",
  SIGN_OUT: "退出登录",
  REVOKE_OTHER_SESSIONS: "退出其他设备",
};

const providerLabels: Record<string, string> = {
  password: "用户名密码",
  passkey: "Passkey",
  session: "会话管理",
  ...SOCIAL_PROVIDER_LABELS,
  oauth: "OAuth",
};

const LoginHistorySettings = () => {
  const {
    data: history,
    error,
    isPending,
    isFetching,
    refetch,
  } = trpc.accountSecurity.loginHistory.useQuery();

  useEffect(() => {
    if (error) toast.error("登录历史加载失败，请稍后重试");
  }, [error]);

  if (isPending) {
    return (
      <section className="space-y-3" aria-label="正在加载登录历史">
        <Skeleton className="h-20 w-full" />
        <Skeleton className="h-20 w-full" />
      </section>
    );
  }

  if (error && !history) {
    return (
      <section className="space-y-3">
        <RetryAlert
          description="登录历史加载失败，请稍后重试。"
          retrying={isFetching}
          onRetry={() => refetch()}
        />
      </section>
    );
  }

  if (!history?.length) {
    return (
      <EmptyState title="暂无登录历史。" className="items-start text-left" />
    );
  }

  return (
    <section>
      <ul className="space-y-3">
        {history.map((item) => (
          <Item
            key={item.id}
            title={eventLabels[item.event]}
            description={
              <>
                方式：
                {providerLabels[item.provider ?? ""] ?? item.provider ?? "未知"}
                <br />
                {item.ipAddress ?? "未知 IP"} · {item.userAgent ?? "未知设备"}
              </>
            }
            actions={
              <time className="text-muted-foreground">
                {formatAccountSecurityDate(item.createdAt)}
              </time>
            }
          />
        ))}
      </ul>
    </section>
  );
};

export default LoginHistorySettings;
/**
 * 登录历史组件，负责展示登录安全事件和时间格式化。
 */
