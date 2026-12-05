export const commonInventoryCategories = [
  "General",
  "Common",
  "Office Supplies",
  "Equipment",
  "Furniture",
  "Tools",
  "Consumables",
  "Spare Parts",
  "Safety Supplies",
  "IT Equipment",
] as const;

export const customInventoryCategory = "__CUSTOM__";

export function inventoryCategoryChoice(categoryName?: string | null) {
  if (!categoryName) return "General";
  return commonInventoryCategories.includes(categoryName as (typeof commonInventoryCategories)[number])
    ? categoryName
    : customInventoryCategory;
}
