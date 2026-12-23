import { describe, expect, it } from "vitest";
import { formDataSignature } from "./form-dirty-state";

function formData(entries: Array<[string, string]>): FormData {
  const data = new FormData();
  for (const [name, value] of entries) data.append(name, value);
  return data;
}

describe("form data signatures", () => {
  it("matches identical form values and detects edits or reverted values", () => {
    const initial = formDataSignature(
      formData([
        ["firstName", "Avery"],
        ["workBranchIds", "branch-1"],
        ["workBranchIds", "branch-2"],
      ]),
    );

    expect(
      formDataSignature(
        formData([
          ["firstName", "Avery"],
          ["workBranchIds", "branch-1"],
          ["workBranchIds", "branch-2"],
        ]),
      ),
    ).toBe(initial);
    expect(
      formDataSignature(
        formData([
          ["firstName", "Maya"],
          ["workBranchIds", "branch-1"],
          ["workBranchIds", "branch-2"],
        ]),
      ),
    ).not.toBe(initial);
  });
});
