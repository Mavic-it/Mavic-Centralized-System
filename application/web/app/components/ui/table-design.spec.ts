import { readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import ts from "typescript";
import { describe, expect, it } from "vitest";

function sourceFiles(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const file = join(directory, entry.name);
    return entry.isDirectory() ? sourceFiles(file) : file.endsWith(".tsx") && !file.includes(".spec.") ? [file] : [];
  });
}

describe("Shared table coverage", () => {
  it("covers every table and its scroll container, including skeleton and specialized tables", () => {
    const missing: string[] = [];
    const variants = new Set<string>();
    let checked = 0;
    for (const file of sourceFiles(resolve("app"))) {
      const ast = ts.createSourceFile(file, readFileSync(file, "utf8"), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
      function visit(node: ts.Node) {
        if (ts.isJsxElement(node) && node.openingElement.tagName.getText(ast) === "table") {
          checked++;
          const attribute = node.openingElement.attributes.properties.find((a) => ts.isJsxAttribute(a) && a.name.getText(ast) === "data-table-design") as ts.JsxAttribute | undefined;
          const design = attribute?.initializer;
          if (!design || !ts.isStringLiteral(design) || !["standard", "dense", "matrix"].includes(design.text)) missing.push(`${file}: table style`);
          else variants.add(design.text);
          let parent = node.parent;
          while (parent && !ts.isJsxElement(parent)) parent = parent.parent;
          if (!parent || !ts.isJsxElement(parent) || !parent.openingElement.attributes.properties.some((a) => ts.isJsxAttribute(a) && a.name.getText(ast) === "data-table-scroll")) missing.push(`${file}: scroll container`);
        }
        ts.forEachChild(node, visit);
      }
      visit(ast);
    }
    expect(checked).toBeGreaterThanOrEqual(33);
    expect(variants).toEqual(new Set(["standard", "dense", "matrix"]));
    expect(missing).toEqual([]);
  });
});
