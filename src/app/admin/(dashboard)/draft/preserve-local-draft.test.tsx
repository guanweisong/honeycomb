import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, expect, it, vi } from "vitest";
import { useLocalDraft } from "./use-local-draft";
import {
  parsePostDraft,
  preservePostDraft,
} from "../post/edit/components/utils/post-draft";
import {
  parsePageDraft,
  preservePageDraft,
} from "../page/edit/components/page-draft";

const user = "reader@example.com";
const id = "record";
const saved = { content: { zh: "较早的编辑内容" }, baseVersion: 7 };
// UTF-16 character count is below 1 MiB, but the encoded draft exceeds it.
const oversize = { content: { zh: "文".repeat(350_000) }, baseVersion: 8 };

afterEach(() => {
  vi.restoreAllMocks();
  localStorage.clear();
});

it.each([
  ["post", preservePostDraft, parsePostDraft],
  ["page", preservePageDraft, parsePageDraft],
] as const)(
  "keeps a restorable %s draft when explicit preservation would exceed the UTF-8 limit",
  async (kind, preserve, parse) => {
    const key = `honeycomb:draft:${kind}:${encodeURIComponent(user)}:${id}`;

    expect(preserve(user, id, saved)).toBe(true);
    const old = localStorage.getItem(key);
    expect(old).not.toBeNull();
    expect(preserve(user, id, oversize)).toBe(false);
    expect(localStorage.getItem(key)).toBe(old);

    const container = document.createElement("div");
    const root = createRoot(container);
    function Probe() {
      const draft = useLocalDraft<{ content?: { zh?: string | null } | null }>({
        storageKey: key,
        values: {},
        dirty: false,
        ready: true,
        parse,
        onRestore: () => {},
      });
      return <output>{draft.pending?.values.content?.zh}</output>;
    }

    try {
      await act(async () => root.render(<Probe />));
      expect(container.textContent).toBe(saved.content.zh);
    } finally {
      await act(async () => root.unmount());
    }

    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("quota");
    });
    expect(preserve(user, id, { content: { zh: "新的内容" } })).toBe(false);
    expect(localStorage.getItem(key)).toBe(old);
  },
);
