import { test } from "node:test";
import assert from "node:assert/strict";
import { bgaStatusUpdate, BGA_STATUS_FIELD_ID, BGA_PURPOSE_FIELD_ID } from "../src/bga_status.js";

const contact = (status, purpose) => ({
  customFields: [
    ...(status ? [{ id: BGA_STATUS_FIELD_ID, value: status }] : []),
    ...(purpose ? [{ id: BGA_PURPOSE_FIELD_ID, value: purpose }] : []),
  ],
});

test("BGA Status moves forward to Answers in", () => {
  assert.deepEqual(bgaStatusUpdate(contact(null), "Answers in"), [{ id: BGA_STATUS_FIELD_ID, field_value: "Answers in" }]);
  assert.deepEqual(bgaStatusUpdate(contact("Ordered"), "Answers in"), [{ id: BGA_STATUS_FIELD_ID, field_value: "Answers in" }]);
});

test("BGA Status never moves back, and never for a case study", () => {
  assert.equal(bgaStatusUpdate(contact("Answers in"), "Answers in"), null);
  assert.equal(bgaStatusUpdate(contact("Drafting"), "Answers in"), null);
  assert.equal(bgaStatusUpdate(contact(null, "Case study"), "Answers in"), null);
  assert.equal(bgaStatusUpdate(contact(null), "Not a stage"), null);
});
