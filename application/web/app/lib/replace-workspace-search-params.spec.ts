import { afterEach, describe, expect, it, vi } from "vitest";
import { replaceWorkspaceSearchParams } from "./replace-workspace-search-params";

describe("replaceWorkspaceSearchParams", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("updates view state while retaining unrelated query parameters and hash", () => {
    const replaceState = vi.fn();
    vi.stubGlobal("window", {
      location: {
        href: "https://workspace.test/inventory?branch=makati&tab=overview#results",
      },
      history: { replaceState },
    });

    replaceWorkspaceSearchParams({ tab: "stock" });

    expect(replaceState).toHaveBeenCalledWith(
      null,
      "",
      "/inventory?branch=makati&tab=stock#results",
    );
  });

  it("removes default state values from the URL", () => {
    const replaceState = vi.fn();
    vi.stubGlobal("window", {
      location: {
        href: "https://workspace.test/attendance?section=dtr&branch=makati",
      },
      history: { replaceState },
    });

    replaceWorkspaceSearchParams({ section: null });

    expect(replaceState).toHaveBeenCalledWith(
      null,
      "",
      "/attendance?branch=makati",
    );
  });

  it("does nothing during server rendering", () => {
    vi.stubGlobal("window", undefined);

    expect(() => replaceWorkspaceSearchParams({ tab: "stock" })).not.toThrow();
  });
});
