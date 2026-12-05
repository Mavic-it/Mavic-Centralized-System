import { describe, expect, it } from "vitest";
import {
  commonInventoryCategories,
  customInventoryCategory,
  inventoryCategoryChoice,
} from "./inventory-category-options";

describe("inventory category options", () => {
  it("defaults new categories to General", () => {
    expect(inventoryCategoryChoice()).toBe("General");
  });

  it("includes General and Common among common category presets", () => {
    expect(commonInventoryCategories).toContain("General");
    expect(commonInventoryCategories).toContain("Common");
  });

  it("keeps existing custom category names editable", () => {
    expect(inventoryCategoryChoice("Office supplies")).toBe(customInventoryCategory);
  });

  it("recognizes a preset category during editing", () => {
    expect(inventoryCategoryChoice("Furniture")).toBe("Furniture");
  });
});
