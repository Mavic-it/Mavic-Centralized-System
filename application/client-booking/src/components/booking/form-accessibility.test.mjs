import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import ts from "typescript";

const file = new URL("./form.tsx", import.meta.url);
const source = readFileSync(file, "utf8");
const root = ts.createSourceFile(
  file.pathname,
  source,
  ts.ScriptTarget.Latest,
  true,
  ts.ScriptKind.TSX,
);

const tagName = (node) => {
  if (ts.isJsxElement(node)) return node.openingElement.tagName.getText();
  if (ts.isJsxSelfClosingElement(node)) return node.tagName.getText();
  return undefined;
};

const attribute = (node, name) => {
  const opening = ts.isJsxElement(node)
    ? node.openingElement
    : ts.isJsxSelfClosingElement(node)
      ? node
      : undefined;
  return opening?.attributes.properties.find(
    (item) => ts.isJsxAttribute(item) && item.name.getText() === name,
  );
};

const jsxNodes = (tag) => {
  const matches = [];
  const visit = (node) => {
    if (
      (ts.isJsxElement(node) || ts.isJsxSelfClosingElement(node)) &&
      tagName(node) === tag
    ) {
      matches.push(node);
    }
    ts.forEachChild(node, visit);
  };
  visit(root);
  return matches;
};

test("associates phone validation with its input", () => {
  const phoneInputs = jsxNodes("input").filter(
    (node) => attribute(node, "type")?.initializer?.getText() === '"tel"',
  );

  assert.equal(phoneInputs.length, 1);
  const phoneInput = phoneInputs[0];
  const invalidAttribute = attribute(phoneInput, "aria-invalid");
  assert.ok(invalidAttribute?.initializer);
  assert.ok(ts.isJsxExpression(invalidAttribute.initializer));
  assert.ok(ts.isConditionalExpression(invalidAttribute.initializer.expression));
  assert.equal(
    invalidAttribute.initializer.expression.condition.getText(),
    "phoneValidation",
  );
  assert.equal(
    invalidAttribute.initializer.expression.whenTrue.kind,
    ts.SyntaxKind.TrueKeyword,
  );

  const describedByAttribute = attribute(phoneInput, "aria-describedby");
  assert.ok(describedByAttribute?.initializer);
  assert.ok(ts.isJsxExpression(describedByAttribute.initializer));
  assert.ok(
    ts.isConditionalExpression(describedByAttribute.initializer.expression),
  );
  const describedBy = describedByAttribute.initializer.expression;
  assert.equal(describedBy.condition.getText(), "phoneValidation");
  assert.ok(ts.isStringLiteral(describedBy.whenTrue));

  const errorId = describedBy.whenTrue.text;
  const errorElements = jsxNodes("small").filter(
    (node) => attribute(node, "id")?.initializer?.getText() === `"${errorId}"`,
  );
  assert.equal(errorElements.length, 1);
  assert.ok(ts.isBinaryExpression(errorElements[0].parent));
  assert.equal(errorElements[0].parent.operatorToken.kind, ts.SyntaxKind.AmpersandAmpersandToken);
  assert.equal(errorElements[0].parent.left.getText(), "phoneValidation");
});
