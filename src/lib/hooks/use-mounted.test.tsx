import React from "react";
import { cleanup, renderHook } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import { afterEach, expect, it } from "vitest";
import { useMounted } from "@/lib/hooks/use-mounted";

afterEach(cleanup);

it("reports pending on the server and mounted after the client effect runs", () => {
  function Harness() {
    return <span>{useMounted() ? "mounted" : "pending"}</span>;
  }
  expect(renderToString(<Harness />)).toBe("<span>pending</span>");
  expect(renderHook(useMounted).result.current).toBe(true);
});
