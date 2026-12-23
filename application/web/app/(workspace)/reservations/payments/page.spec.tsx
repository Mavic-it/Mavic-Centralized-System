import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  redirect: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  redirect: mocks.redirect,
}));

import Page from "./page";

describe("legacy reservation payments route", () => {
  beforeEach(() => {
    mocks.redirect.mockClear();
  });

  it("redirects to the unified reservation list and preserves a valid branch", async () => {
    await Page({
      searchParams: Promise.resolve({
        branchId: "makati-branch",
        paymentId: "payment-1",
      }),
    });

    expect(mocks.redirect).toHaveBeenCalledWith(
      "/reservations/list?branchId=makati-branch&paymentId=payment-1",
    );
  });

  it("drops absent, duplicated, blank, oversized, and control-character branch values", async () => {
    for (const branchId of [
      undefined,
      ["branch-a", "branch-b"],
      "   ",
      "x".repeat(101),
      "branch\u0000id",
    ]) {
      await Page({ searchParams: Promise.resolve({ branchId }) });
      expect(mocks.redirect).toHaveBeenLastCalledWith("/reservations/list");
    }
  });

  it("does not preserve an invalid payment identifier", async () => {
    await Page({
      searchParams: Promise.resolve({
        branchId: "branch-a",
        paymentId: ["payment-1", "payment-2"],
      }),
    });

    expect(mocks.redirect).toHaveBeenCalledWith(
      "/reservations/list?branchId=branch-a",
    );
  });
});
