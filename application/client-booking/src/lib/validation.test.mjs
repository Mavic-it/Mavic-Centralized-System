import { test } from "node:test";
import assert from "node:assert/strict";
import {
  customerSchema,
  splitCustomerValidationErrors,
} from "./validation.ts";

const validCustomer = {
  customerName: "Test Customer",
  customerEmail: "client@example.invalid",
  customerPhone: "09171234567",
  purpose: "Planning",
  companyName: "",
  specialRequests: "",
};

test("associates invalid phone validation with the phone field", () => {
  const result = customerSchema.safeParse({
    ...validCustomer,
    customerPhone: "invalid",
  });
  assert.equal(result.success, false);
  const fieldErrors = splitCustomerValidationErrors(result.error);
  assert.match(fieldErrors.phoneError, /valid contact number/);
  assert.equal(fieldErrors.summary, "");
});

test("keeps other customer validation issues in the form summary", () => {
  const result = customerSchema.safeParse({
    ...validCustomer,
    customerName: "",
    customerPhone: "invalid",
  });
  assert.equal(result.success, false);
  const fieldErrors = splitCustomerValidationErrors(result.error);
  assert.match(fieldErrors.phoneError, /valid contact number/);
  assert.equal(fieldErrors.summary, "Enter your full name.");
});
