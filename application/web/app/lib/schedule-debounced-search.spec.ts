import { afterEach, describe, expect, it, vi } from "vitest";
import {
  scheduleDebouncedSearch,
  SEARCH_DEBOUNCE_MS,
} from "./schedule-debounced-search";

afterEach(() => {
  vi.useRealTimers();
});

describe("scheduleDebouncedSearch", () => {
  it("applies the trimmed query after the debounce delay", () => {
    vi.useFakeTimers();
    const apply = vi.fn();

    scheduleDebouncedSearch("  customer name  ", "", apply);
    vi.advanceTimersByTime(SEARCH_DEBOUNCE_MS - 1);
    expect(apply).not.toHaveBeenCalled();

    vi.advanceTimersByTime(1);
    expect(apply).toHaveBeenCalledTimes(1);
    expect(apply).toHaveBeenCalledWith("customer name");
  });

  it("cancels stale searches and skips unchanged values", () => {
    vi.useFakeTimers();
    const apply = vi.fn();

    const cancel = scheduleDebouncedSearch(
      "customer name x",
      "customer name",
      apply,
    );
    cancel();
    scheduleDebouncedSearch(" customer name ", "customer name", apply);
    vi.advanceTimersByTime(SEARCH_DEBOUNCE_MS);

    expect(apply).not.toHaveBeenCalled();
  });
});
