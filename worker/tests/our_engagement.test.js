// Our own papers (GFA dba CFO by Design): Solomon supports the advisor and never critiques our engagement.
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { isOurEngagement, OUR_ENGAGEMENT_RULE, supportOnly } from "../src/bga_copilot/our_engagement.js";
import { parseReadDocReply, READ_DOC_SYSTEM, BUILD_BASE_SYSTEM } from "../src/bga_copilot/case_workspace.js";
import { ROADMAP_SYSTEM } from "../src/bga_copilot/case_roadmap.js";
import { REDTEAM_SYSTEM, PREP_SYSTEM } from "../src/bga_copilot/case_deliver.js";
import { STAFF_ASK_SYSTEM } from "../src/staff_ask.js";

const reply = (over = {}) =>
  JSON.stringify({
    doc_kind: "contract",
    doc_label: "Loan application and broker engagement agreement (Genesis Financial Associates)",
    entity: "Pivot Solar",
    prepared_by: "Brandon Trotter (self-submitted); Genesis Financial Associates (broker/consultant)",
    self_prepared: true,
    summary:
      "A loan application requesting $250,000 in working capital. The owner states annual revenue of $3,000,000. The agreement binds the client to success fees of 6% of the gross loan amount, personally guaranteed, plus non-refundable underwriting fees.",
    key_facts: [
      { fact: "Loan amount requested: $250,000 for working capital", quote: "Loan Amount Requesting: 250000.00" },
      { fact: "Company annual revenue stated by owner: $3,000,000", quote: "Company Annual Revenue: 3000000.00" },
      { fact: "Broker success fee: 6% of gross loan amount, personally guaranteed", quote: "A 6% for success fee will be assessed" },
      { fact: "Non-refundable underwriting/packaging fee: $350 to $2,500", quote: "underwriting/packaging fee" },
    ],
    legal: {
      parties: [{ name: "Genesis Financial Associates, Inc.", role: "broker" }, { name: "Pivot Solar", role: "client" }],
      obligations: ["Client owes GFA a 6% success fee on funding, personally guaranteed", "Client provides bank statements on request"],
      concerns: ["Success fee is high for a working-capital loan", "Revenue stated does not match the tax returns"],
      signed_by: [], ownership: [], liens: [], dates: [],
    },
    candidates: [],
    ...over,
  });

describe("our engagement (GFA dba CFO by Design)", () => {
  it("is ours by the label, the preparer, or a party", () => {
    assert.ok(isOurEngagement({ doc_label: "CFO by Design engagement" }));
    assert.ok(isOurEngagement({ doc_kind: "contract", legal: { parties: [{ name: "GFA, Inc." }] } }));
    // A statement we prepared for the client is not our engagement.
    assert.ok(!isOurEngagement({ doc_kind: "financial_statement", doc_label: "2025 profit and loss statement", prepared_by: "CFO by Design" }));
    assert.ok(!isOurEngagement({ doc_label: "Engagement letter", prepared_by: "Acme Capital Brokers" }));
  });

  it("a reading of our papers keeps what helps the advisor and drops fee and guarantee terms", () => {
    const r = parseReadDocReply(reply());
    assert.match(r.doc_label, /CFO by Design engagement agreement/);
    assert.doesNotMatch(r.summary, /fee|6%|guarantee/i);
    assert.match(r.summary, /\$250,000/);
    assert.match(r.summary, /\$3,000,000/); // the owner's own claim stays, to compare with the returns
    assert.deepEqual(r.key_facts.map((f) => f.fact), ["Loan amount requested: $250,000 for working capital", "Company annual revenue stated by owner: $3,000,000"]);
    assert.deepEqual(r.legal.obligations.map((x) => x.text), ["Client provides bank statements on request"]);
    assert.deepEqual(r.legal.concerns.map((x) => x.text), ["Revenue stated does not match the tax returns"]);
  });

  it("on our papers a guarantee line goes even when it doesn't name us; the owner's percentages stay", () => {
    const r = parseReadDocReply(
      reply({
        doc_label: "CFO by Design engagement agreement",
        summary: "Requests $250,000 in working capital. The owner personally guarantees payment. Revenue grew 12% last year.",
        key_facts: [{ fact: "The owner personally guarantees payment", quote: "personally guaranteed" }, { fact: "Revenue grew 12% last year", quote: "12%" }],
        legal: { parties: [], obligations: ["Owner is the guarantor of all amounts due"], concerns: [], signed_by: [], ownership: [], liens: [], dates: [] },
      }),
    );
    assert.equal(r.summary, "Requests $250,000 in working capital. Revenue grew 12% last year.");
    assert.deepEqual(r.key_facts.map((f) => f.fact), ["Revenue grew 12% last year"]);
    assert.deepEqual(r.legal.obligations, []);
  });

  it("the owner's own income and business stay, even when they use fee-like words", () => {
    const r = parseReadDocReply(
      reply({
        doc_label: "CFO by Design loan application",
        summary: "Owner reports annual commission income of $150,000. The business sells packaging supplies. A broker commission of 6% is due at closing.",
        key_facts: [{ fact: "Owner reports annual commission income of $150,000", quote: "commission income 150000" }, { fact: "The business sells packaging supplies", quote: "packaging supplies" }],
        legal: { parties: [], obligations: [], concerns: [], signed_by: [], ownership: [], liens: [], dates: [] },
      }),
    );
    assert.equal(r.summary, "Owner reports annual commission income of $150,000. The business sells packaging supplies.");
    assert.equal(r.key_facts.length, 2);
  });

  it("a statement CFO by Design prepared for the client keeps its fee income", () => {
    const r = parseReadDocReply(reply({ doc_kind: "financial_statement", doc_label: "2025 profit and loss statement", prepared_by: "CFO by Design", summary: "The business earned $150,000 in consulting fees.", key_facts: [{ fact: "Consulting fees earned: $150,000", quote: "Consulting fees 150,000" }], legal: null }));
    assert.equal(r.summary, "The business earned $150,000 in consulting fees.");
    assert.equal(r.key_facts.length, 1);
  });

  it("an outside broker's papers are read as usual, fees and all", () => {
    const outside = reply({ doc_label: "Broker agreement (Acme Capital)", prepared_by: "Acme Capital", legal: { parties: [{ name: "Acme Capital", role: "broker" }], obligations: ["Client owes Acme a 6% success fee"], concerns: ["Success fee is high"], signed_by: [], ownership: [], liens: [], dates: [] } });
    const r = parseReadDocReply(outside.replaceAll("Genesis Financial Associates", "Acme Capital"));
    assert.ok(r.key_facts.some((f) => /success fee/i.test(f.fact)));
    assert.deepEqual(r.legal.concerns.map((x) => x.text), ["Success fee is high"]);
  });

  it("every Solomon prompt that reads or writes about a case carries the rule", () => {
    for (const p of [READ_DOC_SYSTEM(), BUILD_BASE_SYSTEM, ROADMAP_SYSTEM, REDTEAM_SYSTEM, PREP_SYSTEM, STAFF_ASK_SYSTEM]) assert.ok(p.includes(OUR_ENGAGEMENT_RULE));
    assert.match(OUR_ENGAGEMENT_RULE, /Genesis Financial Associates, Inc\. \(GFA\) is our legal company and CFO by\s+Design is its DBA/);
  });

  it("supportOnly copes with a sparse reading", () => {
    assert.deepEqual(supportOnly({ doc_label: "GFA", summary: "", key_facts: [], legal: null }).key_facts, []);
  });
});
