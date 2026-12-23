import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { PaymentVerificationPanel } from "./payment-verification-panel";

const mocks = vi.hoisted(() => ({
  search: new URLSearchParams(),
}));

vi.mock("next/navigation", () => ({
  useSearchParams: () => mocks.search,
}));

describe("payment verification loading markup", () => {
  it("renders the embedded review drawer from the unified list URL without a queue page", () => {
    mocks.search = new URLSearchParams("paymentId=payment-1");
    const html = renderToStaticMarkup(
      <PaymentVerificationPanel branchId="branch-1" embedded />,
    );

    expect(html).toContain("Payment review");
    expect(html).toContain("Loading payment details");
    expect(html).not.toContain("Refresh queue");
    expect(html).not.toContain('aria-label="Payment verification results"');
  });

  it("renders without a parent query provider", () => {
    mocks.search = new URLSearchParams();
    expect(() =>
      renderToStaticMarkup(
        <PaymentVerificationPanel branchId="" embedded />,
      ),
    ).not.toThrow();
  });

  it("does not render a standalone verification queue without a selected payment", () => {
    mocks.search = new URLSearchParams();
    const html = renderToStaticMarkup(
      <PaymentVerificationPanel branchId="" embedded />,
    );
    expect(html).toBe("");
  });
});
