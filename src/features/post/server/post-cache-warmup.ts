import "server-only";

import { after } from "next/server";
import { clientEnv } from "@/env/client";
import { supportedLanguages } from "@/lib/i18n/i18n";
import { LogEvent } from "@/lib/observability/core/names";
import { getLogger } from "@/lib/observability/server";

const WARMUP_TIMEOUT_MS = 8_000;

/** Best-effort CDN warmup for a successfully invalidated, published post. */
export function schedulePostDetailWarmup(id: string) {
  // Preview deployments may be configured with the canonical production URL.
  if (process.env.VERCEL_ENV !== "production" || !/^[a-f0-9]{24}$/i.test(id)) {
    return;
  }
  const site = clientEnv.NEXT_PUBLIC_SITE_URL;
  if (!site) return;

  try {
    const origin = new URL(site);
    if (origin.protocol !== "https:" || origin.username || origin.password)
      return;

    after(async () => {
      await Promise.all(
        supportedLanguages.map(async (locale) => {
          try {
            const url = new URL(`/${locale}/archives/${id}`, origin);
            const response = await fetch(url, {
              redirect: "error",
              signal: AbortSignal.timeout(WARMUP_TIMEOUT_MS),
              // Skip the calling function's fetch cache without sending a CDN
              // bypass header or changing the reader's URL.
              next: { revalidate: 0 },
            });
            if (
              !response.ok ||
              !response.headers.get("content-type")?.startsWith("text/html")
            ) {
              await response.body?.cancel();
              getLogger().warn(LogEvent.cacheWarmupFailed, {
                locale,
                status: response.status,
              });
              return;
            }
            // Consume the regenerated HTML stream without buffering its contents.
            await response.body?.pipeTo(new WritableStream());
          } catch {
            getLogger().warn(LogEvent.cacheWarmupFailed, { locale });
          }
        }),
      );
    });
  } catch {
    // Scheduling is optional and must not turn a committed save into a failure.
    getLogger().warn(LogEvent.cacheWarmupFailed, { stage: "schedule" });
  }
}
