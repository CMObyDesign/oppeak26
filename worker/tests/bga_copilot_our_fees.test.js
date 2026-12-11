// Our own fees, and payments to us, stay out of the case workspace (Liz, Dec 10: "Keep it out").
import { describe, it } from "node:test";
import assert from "node:assert/strict";

import { aboutOurFees, withoutOurFees, OUR_ENGAGEMENT_RULE } from "../src/bga_copilot/our_engagement.js";
import { cleanBuildBaseBody, parseBuildBaseReply, parseReadDocReply } from "../src/bga_copilot/case_workspace.js";
import { cleanRoadmapBody, parseRoadmapReply } from "../src/bga_copilot/case_roadmap.js";

describe("payments to us are never a risk", () => {
  it("knows what is about our fees, and what isn't", () => {
    for (const t of ["Returned CFO by Design fees", "Two payments to CFO by Design bounced in March.", "NSF on the GFA draft", "Late payment to Genesis Financial Associates", "CFO by Design fee of $3,500 is non-refundable"]) assert.ok(aboutOurFees(t), t);
    // Codex review: wording the rule names, without the word "fees".
    for (const t of ["Two payments to CFO by Design came back.", "The payment to CFO by Design is late.", "Returned item: CFO BY DESIGN $500", "GFA's upfront fees are due Friday.", "Fees owed to Genesis Financial Associates, Inc. were paid late."]) assert.ok(aboutOurFees(t), t);
    for (const t of ["Two payments to the landlord bounced in March.", "Signed an engagement with CFO by Design to source capital.", "CFO by Design will set up an IRS payment plan.", "Returned items on the business account: 6 in 2025.",
      // Codex review: our help with someone else's fee or late payment stays.
      "CFO by Design will negotiate a payment plan for overdue IRS taxes.", "CFO by Design will help cut the bank's monthly fees.", "The bank charged late fees; CFO by Design flagged them.", "Rent payments are late, and GFA is sourcing working capital."]) assert.ok(!aboutOurFees(t), t);
    assert.equal(withoutOurFees("Cash is tight. A payment to CFO by Design bounced in May. Payroll is covered."), "Cash is tight. Payroll is covered.");
    // Codex review: the legal name ends in "Inc." without ending the sentence.
    assert.ok(aboutOurFees("The payment to Genesis Financial Associates, Inc. was returned NSF."));
    assert.equal(withoutOurFees("Balance $4,210. The payment to Genesis Financial Associates, Inc. was returned NSF. Rent cleared."), "Balance $4,210. Rent cleared.");
    assert.equal(withoutOurFees("Paid Acme Co. on time. A draft to GFA bounced."), "Paid Acme Co. on time.");
    assert.match(OUR_ENGAGEMENT_RULE, /bounced, came back, was declined or is late/);
  });

  it("build-base drops such a step and warning, and the sentence in the headline", () => {
    const clean = cleanBuildBaseBody({ contactId: "c1", documents: [{ filename: "bank.pdf", doc_kind: "bank_statement", summary: "Statement." }], notes: [{ text: "Wants capital.", by: "Liz", at: "Dec 10" }] });
    const out = parseBuildBaseReply(JSON.stringify({
      story: { headline: "A kids program grew to two sites. Its payments to CFO by Design bounced twice.", steps: [
        { when: "2024", beat: "goal", what: "Opened a second site.", source: "bank.pdf" },
        { when: "2025", beat: "trouble", what: "Two payments to CFO by Design came back for insufficient funds.", source: "bank.pdf" },
        { when: "2025", beat: "trouble", what: "Two rent payments bounced.", source: "bank.pdf" },
      ] },
      facts: [],
      warnings: [{ title: "Returned CFO by Design Fees", text: "Two drafts to CFO by Design returned NSF." }, { title: "Returned items", text: "Six returned items on the business account." }],
    }), clean);
    assert.equal(out.story.headline, "A kids program grew to two sites.");
    assert.deepEqual(out.story.steps.map((s) => s.what), ["Opened a second site.", "Two rent payments bounced."]);
    assert.deepEqual(out.warnings.map((w) => w.title), ["Returned items"]);
  });

  it("a document reading drops facts and sentences about payments to us, on any document", () => {
    const r = parseReadDocReply(JSON.stringify({
      doc_kind: "bank_statement", doc_label: "Business checking, March", summary: "Ending balance $4,210. A $500 draft to CFO by Design was returned NSF.",
      key_facts: [{ fact: "Returned item: CFO by Design $500", quote: "RETURNED ITEM CFO BY DESIGN" }, { fact: "Ending balance $4,210", quote: "4,210.00" }],
    }));
    assert.equal(r.summary, "Ending balance $4,210.");
    assert.deepEqual(r.key_facts.map((f) => f.fact), ["Ending balance $4,210"]);
  });

  it("the roadmap drops a finding about our fees, keeps the rest", () => {
    const c = cleanRoadmapBody({ contactId: "c1", goal: "Working capital.", notes: [{ text: "Payments bounce. Rent was late twice.", by: "Liz" }] });
    const out = parseRoadmapReply(JSON.stringify({
      findings: [
        { kind: "threat", vital_sign: "Money", text: "Returned CFO by Design fees", evidence: "Bank statements", source: "Team note" },
        { kind: "weak_spot", vital_sign: "Money", text: "Rent was late twice", evidence: "Team note", source: "Team note" },
        // Codex review: named only in the quote.
        { kind: "threat", vital_sign: "Money", text: "Returned payments", evidence: "Team noted failed drafts.", source: "Team note", quote: "Two payments to CFO by Design bounced." },
      ],
      path: [], actions: [], client_view: { title: "T", intro: "I", steps: ["s"], closing: "c" },
    }), c, []);
    assert.deepEqual(out.findings.map((f) => f.text), ["Rent was late twice"]);
  });
});
