import { readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import ts from "typescript";
import { describe, expect, it } from "vitest";

function sourceFiles(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const file = join(directory, entry.name);
    return entry.isDirectory()
      ? sourceFiles(file)
      : file.endsWith(".tsx") && !file.includes(".spec.") ? [file] : [];
  });
}

describe("Drawer header coverage", () => {
  it("gives every drawer an explicit header and close action, including loading states", () => {
    const missing: string[] = [];
    let checked = 0;
    for (const file of sourceFiles(resolve("app"))) {
      const ast = ts.createSourceFile(file, readFileSync(file, "utf8"), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
      function visit(node: ts.Node) {
        if (ts.isJsxElement(node) && /^(Modal|AppModal)$/.test(node.openingElement.tagName.getText(ast))) {
          const attributes = node.openingElement.attributes.properties;
          const attribute = (name: string) => attributes.find((a) => ts.isJsxAttribute(a) && a.name.getText(ast) === name) as ts.JsxAttribute | undefined;
          if (attribute("presentation")?.initializer?.getText(ast) === '"center"') return;
          // Reservation variants receive their header through the local wrapper.
          if (attribute("title") && file.endsWith(join("reservations", "workspace.tsx"))) return;
          checked++;
          let header = false;
          let close = false;
          function inspect(child: ts.Node) {
            if (ts.isJsxElement(child) || ts.isJsxSelfClosingElement(child)) {
              const element = ts.isJsxElement(child) ? child.openingElement : child;
              if (element.attributes.properties.some((a) => ts.isJsxAttribute(a) && a.name.getText(ast) === "data-drawer-header")) {
                header = true;
                close = /<(button|Button|IconActionButton)\b/.test(child.getText(ast));
              }
            }
            ts.forEachChild(child, inspect);
          }
          node.children.forEach(inspect);
          if (!header || !close) missing.push(`${file}:${ast.getLineAndCharacterOfPosition(node.getStart(ast)).line + 1}`);
        }
        ts.forEachChild(node, visit);
      }
      visit(ast);
    }
    expect(checked).toBeGreaterThanOrEqual(43);
    expect(missing).toEqual([]);
  });
});
