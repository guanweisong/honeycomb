/** Browser recovery reads are best-effort and remain schema-validated by each feature. */
export function readStoredJson(key: string): unknown {
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

/** Confirm that the exact serialized value survived the write. */
export function writeVerifiedText(key: string, raw: string): boolean {
  try {
    window.localStorage.setItem(key, raw);
    return window.localStorage.getItem(key) === raw;
  } catch {
    return false;
  }
}

/** Durable pre-send receipts require a synchronous, exact write/readback. */
export function writeVerifiedJson(key: string, value: unknown): boolean {
  try {
    const raw = JSON.stringify(value);
    return typeof raw === "string" && writeVerifiedText(key, raw);
  } catch {
    return false;
  }
}
