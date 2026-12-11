import { writeVerifiedText } from "./verified-storage";

const MAX_BYTES = 1024 * 1024;

export function localDraftKey(
  kind: "post" | "page",
  userId: string,
  recordId: string | null = null,
): string {
  return `honeycomb:draft:${kind}:${encodeURIComponent(userId)}:${recordId ?? "new"}`;
}

export function isLocalDraftWithinLimit(raw: string): boolean {
  return new TextEncoder().encode(raw).length <= MAX_BYTES;
}

export function serializeLocalDraftValue(value: unknown): string | null {
  try {
    const raw = JSON.stringify(value);
    return typeof raw === "string" && isLocalDraftWithinLimit(raw) ? raw : null;
  } catch {
    return null;
  }
}

export function serializeLocalDraftRecord(values: unknown): string | null {
  return serializeLocalDraftValue({ version: 1, savedAt: Date.now(), values });
}

/** Verify recoverability's byte limit before touching an existing backup. */
export function preserveLocalDraft(key: string, values: unknown): boolean {
  const raw = serializeLocalDraftRecord(values);
  return raw !== null && writeVerifiedText(key, raw);
}
