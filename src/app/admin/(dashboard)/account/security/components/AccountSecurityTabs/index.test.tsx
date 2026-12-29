import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const searchParams = new URLSearchParams();

vi.mock("next/navigation", () => ({
  useSearchParams: () => searchParams,
  usePathname: () => "/admin/account/security",
}));

vi.mock(
  "@/app/admin/(dashboard)/account/security/components/PasskeySettings",
  () => ({
    default: () => React.createElement("div", null, "Passkey settings"),
  }),
);
vi.mock(
  "@/app/admin/(dashboard)/account/security/components/PasswordSettings",
  () => ({
    default: () => React.createElement("div", null, "Password settings"),
  }),
);
vi.mock(
  "@/app/admin/(dashboard)/account/security/components/SessionSettings",
  () => ({
    default: () => React.createElement("div", null, "Session settings"),
  }),
);
vi.mock(
  "@/app/admin/(dashboard)/account/security/components/LinkedAccountsSettings",
  () => ({
    default: () => React.createElement("div", null, "Linked accounts settings"),
  }),
);
vi.mock(
  "@/app/admin/(dashboard)/account/security/components/LoginHistorySettings",
  () => ({
    default: () => React.createElement("div", null, "Login history settings"),
  }),
);

import { AccountSecurityTabs } from "@/app/admin/(dashboard)/account/security/components/AccountSecurityTabs/index";

describe("AccountSecurityTabs", () => {
  let pushState: ReturnType<typeof vi.spyOn>;
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    pushState = vi.spyOn(window.history, "pushState");
    searchParams.delete("tab");
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(async () => {
    pushState.mockRestore();
    await act(async () => root.unmount());
    container.remove();
  });

  it("uses the tab query parameter as the initial selection", async () => {
    searchParams.set("tab", "sessions");

    await act(async () =>
      root.render(
        React.createElement(AccountSecurityTabs, {
          socialProviders: ["google"],
          authenticatorNames: new Map(),
        }),
      ),
    );

    expect(
      container.querySelector('[role="tab"][data-state="active"]')?.textContent,
    ).toBe("登录会话");
    expect(container.textContent).toContain("Session settings");
  });

  it("falls back to Passkey for an unsupported tab query parameter", async () => {
    searchParams.set("tab", "unknown");

    await act(async () =>
      root.render(
        React.createElement(AccountSecurityTabs, {
          socialProviders: ["google"],
          authenticatorNames: new Map(),
        }),
      ),
    );

    expect(
      container.querySelector('[role="tab"][data-state="active"]')?.textContent,
    ).toBe("Passkey");
  });

  it("updates the selected tab without triggering router navigation", async () => {
    await act(async () =>
      root.render(
        React.createElement(AccountSecurityTabs, {
          socialProviders: ["google"],
          authenticatorNames: new Map(),
        }),
      ),
    );

    await act(async () => {
      container
        .querySelectorAll<HTMLButtonElement>('[role="tab"]')[2]
        ?.dispatchEvent(
          new MouseEvent("mousedown", { bubbles: true, button: 0 }),
        );
    });

    expect(pushState).toHaveBeenCalledWith(
      null,
      "",
      "/admin/account/security?tab=sessions",
    );
  });
});
