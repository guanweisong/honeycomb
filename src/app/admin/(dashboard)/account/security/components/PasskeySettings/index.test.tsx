vi.mock("@/app/admin/(dashboard)/providers/use-current-user", () => ({
  useCurrentUser: () => ({ user: { id: "user-1" } }),
}));
import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  listPasskeys: vi.fn(),
  refetch: vi.fn(),
  addPasskey: vi.fn(),
  updatePasskey: vi.fn(),
  deletePasskey: vi.fn(),
}));

vi.mock("@/lib/auth/client", () => ({
  authClient: {
    useListPasskeys: () => mocks.listPasskeys(),
    passkey: {
      addPasskey: mocks.addPasskey,
      updatePasskey: mocks.updatePasskey,
      deletePasskey: mocks.deletePasskey,
    },
    $store: { atoms: { listPasskeys: { get: () => ({ error: null }) } } },
  },
}));

import { commonAuthenticatorNames } from "@better-auth/passkey";
import PasskeySettings from "@/app/admin/(dashboard)/account/security/components/PasskeySettings/index";

const authenticatorNames = new Map(Object.entries(commonAuthenticatorNames));

describe("PasskeySettings", () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
    mocks.listPasskeys.mockReturnValue({
      data: [
        {
          id: "passkey-1",
          name: "MacBook",
          deviceType: "singleDevice",
          createdAt: new Date("2026-01-01T00:00:00.000Z"),
        },
      ],
      isPending: false,
      refetch: mocks.refetch,
    });
    mocks.addPasskey.mockResolvedValue({
      data: { id: "passkey-2" },
      error: null,
    });
    mocks.updatePasskey.mockResolvedValue({ data: {}, error: null });
    mocks.deletePasskey.mockResolvedValue({ data: {}, error: null });
    mocks.refetch.mockResolvedValue(undefined);
    vi.stubGlobal("PublicKeyCredential", class {});
  });

  afterEach(async () => {
    await act(async () => root.unmount());
    container.remove();
    vi.unstubAllGlobals();
    vi.clearAllMocks();
  });

  it("uses server-supplied authenticator names and preserves explicit names and generic fallbacks", async () => {
    const names = new Map([
      ["ea9b8d66-4d01-1d21-3ce4-b6b48cb575d4", "Server supplied name"],
    ]);
    mocks.listPasskeys.mockReturnValue({
      data: [
        {
          id: "known",
          aaguid: " EA9B8D66-4D01-1D21-3CE4-B6B48CB575D4 ",
          deviceType: "singleDevice",
        },
        {
          id: "custom",
          name: "My explicit name",
          aaguid: "ea9b8d66-4d01-1d21-3ce4-b6b48cb575d4",
          deviceType: "singleDevice",
        },
        {
          id: "anonymous",
          aaguid: "00000000-0000-0000-0000-000000000000",
          deviceType: "singleDevice",
        },
        { id: "unknown", aaguid: "constructor", deviceType: "singleDevice" },
        { id: "missing", deviceType: "singleDevice" },
      ],
      isPending: false,
      refetch: mocks.refetch,
    });
    await act(async () =>
      root.render(<PasskeySettings authenticatorNames={names} />),
    );
    const labels = [
      ...container.querySelectorAll('li [data-slot="item-title"]'),
    ].map((node) => node.textContent);
    expect(labels).toEqual([
      "Server supplied name",
      "My explicit name",
      "Passkey",
      "Passkey",
      "Passkey",
    ]);
  });

  it("names registration and rename inputs independently of their dialog", async () => {
    await act(async () =>
      root.render(<PasskeySettings authenticatorNames={authenticatorNames} />),
    );
    expect(
      container.querySelector('input[aria-label="Passkey 名称（可选）"]'),
    ).not.toBeNull();
    await act(async () =>
      container
        .querySelector<HTMLButtonElement>(
          '[data-testid="passkey-rename-button"]',
        )
        ?.click(),
    );
    expect(
      document.body.querySelector(
        '[role="dialog"] input[aria-label="Passkey 名称"]',
      ),
    ).not.toBeNull();
  });

  it("lists passkeys and registers a named passkey", async () => {
    await act(async () =>
      root.render(React.createElement(PasskeySettings, { authenticatorNames })),
    );

    expect(container.querySelector("section")?.className).toContain("pb-6");
    expect(container.querySelector("section")?.className).not.toContain("pt-6");
    expect(container.querySelector("h2")).toBeNull();
    expect(container.textContent).toContain("MacBook");
    expect(container.querySelector('ul > li[data-slot="item"]')).not.toBeNull();
    const nameInput = container.querySelector<HTMLInputElement>(
      '[data-testid="passkey-name-input"]',
    );
    const addButton = container.querySelector<HTMLButtonElement>(
      '[data-testid="passkey-add-button"]',
    );
    expect(nameInput).not.toBeNull();
    expect(addButton).not.toBeNull();
    if (!nameInput || !addButton)
      throw new Error("passkey controls were not rendered");

    await act(async () => {
      nameInput.value = "iPhone";
      nameInput.dispatchEvent(new Event("change", { bubbles: true }));
      addButton.click();
    });

    expect(mocks.addPasskey).toHaveBeenCalledWith({ name: "iPhone" });
  });

  it("hides passkey controls when WebAuthn is unavailable", async () => {
    vi.stubGlobal("PublicKeyCredential", undefined);

    await act(async () =>
      root.render(React.createElement(PasskeySettings, { authenticatorNames })),
    );

    expect(
      container.querySelector('[data-testid="passkey-add-button"]'),
    ).toBeNull();
    expect(container.textContent).toContain("当前浏览器不支持 Passkey");
  });

  it("shows shadcn skeletons while passkeys are loading", async () => {
    mocks.listPasskeys.mockReturnValue({ data: null, isPending: true });

    await act(async () =>
      root.render(React.createElement(PasskeySettings, { authenticatorNames })),
    );

    expect(
      container.querySelectorAll('[data-slot="skeleton"]').length,
    ).toBeGreaterThan(0);
    expect(container.textContent).not.toContain("正在加载 Passkey");
  });

  it("renames a passkey through the dialog and refreshes the list", async () => {
    await act(async () =>
      root.render(React.createElement(PasskeySettings, { authenticatorNames })),
    );

    await act(async () => {
      container
        .querySelector<HTMLButtonElement>(
          '[data-testid="passkey-rename-button"]',
        )
        ?.click();
    });

    const renameInput = document.querySelector<HTMLInputElement>(
      '[data-testid="passkey-rename-input"]',
    );
    expect(renameInput).not.toBeNull();
    const setInputValue = Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      "value",
    )!.set!;
    await act(async () => {
      setInputValue.call(renameInput, "办公室 Mac");
      renameInput!.dispatchEvent(new Event("input", { bubbles: true }));
    });

    await act(async () => {
      const submitButton = Array.from(document.querySelectorAll("button")).find(
        (button) => button.textContent?.includes("保存"),
      );
      submitButton?.click();
    });

    expect(mocks.updatePasskey).toHaveBeenCalledExactlyOnceWith(
      { id: "passkey-1", name: "办公室 Mac" },
      { disableSignal: true },
    );
    expect(mocks.refetch).toHaveBeenCalledOnce();
  });

  it("keeps the delete dialog open and does not refresh when deletion fails", async () => {
    mocks.deletePasskey.mockResolvedValueOnce({
      data: null,
      error: { message: "删除失败" },
    });
    await act(async () =>
      root.render(React.createElement(PasskeySettings, { authenticatorNames })),
    );

    await act(async () => {
      container
        .querySelector<HTMLButtonElement>(
          '[data-testid="passkey-delete-button"]',
        )
        ?.click();
    });

    await act(async () => {
      document
        .querySelector<HTMLButtonElement>("#passkey-delete-confirm-button")
        ?.click();
    });

    expect(mocks.deletePasskey).toHaveBeenCalledExactlyOnceWith(
      { id: "passkey-1" },
      { disableSignal: true },
    );
    expect(document.body.textContent).toContain("删除 Passkey");
    expect(mocks.refetch).not.toHaveBeenCalled();
  });
});
