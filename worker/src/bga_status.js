// HighLevel "BGA Status" contact field (CFO by Design): one stage per BGA, shared with the CFO portal
// (cfo-portal src/bga-status.ts). Values are HighLevel's own, in order. Solomon sets only "Answers in",
// when the $297 survey is complete. Forward only; a case study (BGA Purpose) is never touched.

export const BGA_STAGES = ["Ordered", "Answers in", "Session booked", "Session held", "Drafting", "Delivered", "Plan agreed"];
export const BGA_STATUS_FIELD_ID = "yDz85sdrftJY3n0L80ka";
export const BGA_PURPOSE_FIELD_ID = "PrGG7NxkZ8JQe0drRImH";

const valueOf = (contact, id) => {
  const f = (contact?.customFields || []).find((x) => x.id === id);
  return f ? String(f.value ?? f.field_value ?? "") : "";
};

/** The field update that moves `contact` forward to `to`, or null when it's already there or further along. */
export function bgaStatusUpdate(contact, to) {
  const target = BGA_STAGES.indexOf(to);
  if (target < 0) return null;
  if (valueOf(contact, BGA_PURPOSE_FIELD_ID) === "Case study") return null;
  if (BGA_STAGES.indexOf(valueOf(contact, BGA_STATUS_FIELD_ID)) >= target) return null;
  return [{ id: BGA_STATUS_FIELD_ID, field_value: to }];
}
