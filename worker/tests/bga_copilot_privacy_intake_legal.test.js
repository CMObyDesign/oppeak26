import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { redactText, redactDeep } from "../src/bga_copilot/redact.js";
import { cleanDocuments, documentBlocks, parseDraftIntakeReply } from "../src/bga_copilot/draft_intake.js";
import { parseReadDocReply, parseLegal, legalLines, cleanBuildBaseBody, buildBaseContent, parseBuildBaseReply, READ_DOC_SYSTEM, INTAKE_SOURCE } from "../src/bga_copilot/case_workspace.js";

describe("redact", () => {
  it("removes SSNs, dates of birth and long account numbers", () => {
    assert.equal(redactText("Taxpayer J Doe, SSN 123-45-6789."), "Taxpayer J Doe, SSN [SSN removed].");
    assert.equal(redactText("SSN: 123456789"), "SSN: [SSN removed]");
    assert.equal(redactText("DOB 01/02/1980, Stilwell"), "DOB [date of birth removed], Stilwell");
    assert.equal(redactText("Date of Birth: 1980-01-02"), "Date of Birth: [date of birth removed]");
    assert.equal(redactText("born on March 3, 1975"), "born on [date of birth removed]");
    assert.equal(redactText("card 4111 1111 1111 1111"), "card [number ending 1111]");
    assert.equal(redactText("Account number: 12345678"), "Account number: [number ending 5678]");
    assert.equal(redactText("acct 123456789012, loan no. 4455667"), "acct [number ending 9012], loan no. [number ending 5667]");
  });
  it("leaves EINs, amounts, periods and masked numbers alone", () => {
    for (const t of ["Gross receipts 548900 535026", "2023 2024 2025", "requesting a loan of $250000", "loan 250000 for equipment", "Card: $45000 limit", "EIN 87-1446199", "Revenue $548,900 in 2024", "Paid 1,507.00 on 10/22/2026", "01/01/2024 - 12/31/2024", "XXX-XX-6789"]) assert.equal(redactText(t), t);
  });
  it("never changes file names or sources", () => {
    const v = redactDeep({ filename: "stmt 123-45-6789.pdf", source: "a 123-45-6789.pdf", text: "123-45-6789", duplicates: [["123-45-6789.pdf", "b"]] });
    assert.equal(v.filename, "stmt 123-45-6789.pdf");
    assert.equal(v.source, "a 123-45-6789.pdf");
    assert.equal(v.duplicates[0][0], "123-45-6789.pdf");
    assert.equal(v.text, "[SSN removed]");
  });
});

describe("label and value in separate fields", () => {
  it("removes the value when its sibling names an identity number", () => {
    const v = redactDeep({ dates: [{ what: "Date of birth", date: "04/12/1980" }, { what: "Signed", date: "Feb 1, 2025" }], intake: [{ question: "SSN", answer: "487654321" }, { question: "Annual revenue", answer: "3000000" }] });
    assert.deepEqual(v.dates, [{ what: "Date of birth", date: "[removed]" }, { what: "Signed", date: "Feb 1, 2025" }]);
    assert.deepEqual(v.intake, [{ question: "SSN", answer: "[removed]" }, { question: "Annual revenue", answer: "3000000" }]);
  });
  it("in a legal read and in build-base intake", () => {
    const r = parseReadDocReply(JSON.stringify({ doc_kind: "contract", doc_label: "x", summary: "", key_facts: [], candidates: [], legal: { dates: [{ what: "Buyer date of birth", date: "1980-01-02" }] } }));
    assert.equal(r.legal.dates[0].date, "[removed]");
    const clean = cleanBuildBaseBody({ contactId: "c", documents: [{ filename: "a.pdf" }], intake: [{ question: "Date of birth", answer: "01/02/1980" }] });
    assert.equal(clean.intake[0].answer, "[removed]");
  });
});

describe("read-doc", () => {
  const reply = (o) => JSON.stringify({ doc_kind: "contract", doc_label: "Bill of sale", summary: "Buyer B Trotter, DOB 01/02/1980.", key_facts: [{ fact: "SSN 123-45-6789 on page 1", quote: "SSN 123-45-6789" }], candidates: [], ...o });
  it("asks Solomon not to copy identity numbers and to read legal papers", () => {
    assert.match(READ_DOC_SYSTEM(), /Never copy a Social Security/);
    assert.match(READ_DOC_SYSTEM(), /"legal":/);
  });
  it("redacts what the model wrote", () => {
    const r = parseReadDocReply(reply({}));
    assert.equal(r.summary, "Buyer B Trotter, DOB [date of birth removed].");
    assert.equal(r.key_facts[0].fact, "SSN [SSN removed] on page 1");
    assert.equal(r.key_facts[0].quote, "SSN [SSN removed]");
    assert.equal(r.legal, null);
  });
  it("keeps the legal read, trimmed and cleaned", () => {
    const r = parseReadDocReply(reply({ legal: { parties: [{ name: "COBOD", role: "seller" }, { name: "" }], ownership: [{ owner: "B Trotter", share: "100%", of: "Pivot Solar LLC" }], signed_by: ["B Trotter, owner, 2025-02-01"], obligations: [], liens: ["free and clear"], dates: [{ what: "signed", date: "2025-02-01" }, { what: "x" }], concerns: ["Guarantor SSN 123-45-6789 written on page 2"] } }));
    // An older reading (plain strings, no pages) still reads: page null, concern severity medium.
    assert.deepEqual(r.legal.parties, [{ name: "COBOD", role: "seller", page: null }]);
    assert.deepEqual(r.legal.ownership, [{ owner: "B Trotter", share: "100%", of: "Pivot Solar LLC", page: null }]);
    assert.deepEqual(r.legal.dates, [{ what: "signed", date: "2025-02-01", page: null }]);
    assert.deepEqual(r.legal.signed_by, [{ text: "B Trotter, owner, 2025-02-01", page: null }]);
    assert.deepEqual(r.legal.concerns[0], { text: "Guarantor SSN [SSN removed] written on page 2", page: null, severity: "medium" });
  });
  it("the new shape keeps each line's page, each concern's severity, and the documents it refers to", () => {
    const r = parseReadDocReply(reply({ legal: { parties: [{ name: "Hartwell Machine Tools", role: "seller", page: 1 }], liens: [{ text: "Free and clear of liens", page: 3 }], concerns: [{ text: "Unclear who holds title", severity: "high", page: 1 }, { text: "Signed four days apart", severity: "loud", page: 0 }], references: [{ what: "Master agreement", page: 3 }, "Exhibit A", { what: "" }] } }));
    assert.deepEqual(r.legal.parties, [{ name: "Hartwell Machine Tools", role: "seller", page: 1 }]);
    assert.deepEqual(r.legal.liens, [{ text: "Free and clear of liens", page: 3 }]);
    assert.deepEqual(r.legal.concerns, [{ text: "Unclear who holds title", page: 1, severity: "high" }, { text: "Signed four days apart", page: null, severity: "medium" }]);
    assert.deepEqual(r.legal.references, [{ what: "Master agreement", page: 3 }, { what: "Exhibit A", page: null }]);
    assert.ok(legalLines(r.legal).includes("- Legal concern (high): Unclear who holds title"));
    assert.ok(legalLines(r.legal).includes("- Refers to: Master agreement; Exhibit A"));
  });
  it("an empty legal block is null", () => {
    assert.equal(parseLegal({ parties: [], liens: [] }), null);
    assert.equal(parseLegal("x"), null);
  });
});

describe("photos", () => {
  it("are accepted up to 5 MB and sent as images", () => {
    const d = cleanDocuments([{ filename: "a.jpg", mime_type: "image/jpeg", document_base64: "QUJD" }]);
    assert.equal(d.documents[0].kind, "image");
    const blocks = documentBlocks(d.documents);
    assert.deepEqual(blocks[1], { type: "image", source: { type: "base64", media_type: "image/jpeg", data: "QUJD" } });
    // 4 MB as a file is over 5 MB once encoded, which Claude refuses.
    const big = cleanDocuments([{ filename: "b.png", mime_type: "image/png", document_base64: "A".repeat(Math.ceil((4 * 1024 * 1024) / 3) * 4) }]);
    assert.match(big.error, /3.7 MB/);
  });
});

describe("draft-intake", () => {
  it("never drafts an answer with an SSN", () => {
    const r = parseDraftIntakeReply(JSON.stringify({ answers: [{ key: "Q_A", answer: "Owner SSN 123-45-6789", sources: ["a.pdf"] }] }), [{ key: "Q_A", label: "x" }], [{ filename: "a.pdf" }]);
    assert.equal(r.answers[0].answer, "Owner SSN [SSN removed]");
  });
});

describe("build-base", () => {
  const body = {
    contactId: "c",
    documents: [{ filename: "a.pdf", doc_label: "Bill of sale", summary: "DOB 01/02/1980", key_facts: [], legal: { parties: [{ name: "COBOD", role: "seller" }], liens: ["free and clear"] } }],
    intake: [{ question: "Annual revenue", answer: "3000000" }, { question: "Empty", answer: "" }],
    confirmed: [{ key: "owner", question: "Who owns it?", answer: "B Trotter, SSN 123-45-6789" }],
  };
  it("sends intake answers and legal reads, cleaned", () => {
    const clean = cleanBuildBaseBody(body);
    assert.equal(clean.intake.length, 1);
    assert.equal(clean.documents[0].summary, "DOB [date of birth removed]");
    assert.equal(clean.confirmed[0].answer, "B Trotter, SSN [SSN removed]");
    const text = buildBaseContent(clean);
    assert.match(text, /INTAKE ANSWERS/);
    assert.match(text, /- Annual revenue\n  3000000/);
    assert.match(text, /Parties: COBOD \(seller\)/);
    assert.match(text, /Lien or collateral: free and clear/);
    assert.doesNotMatch(text, /123-45-6789|01\/02\/1980/);
  });
  it("accepts 'Intake answers' as a source only when there are answers", () => {
    const clean = cleanBuildBaseBody(body);
    const reply = JSON.stringify({ story: { headline: "h", steps: [{ when: "2026", what: "Says $3M", source: "Intake answers" }] }, facts: [{ key: "goal", question: "The goal", suggested: "Grow", source: "Intake answers" }], warnings: [{ title: "SSN", text: "Owner SSN 123-45-6789 on the return" }] });
    const p = parseBuildBaseReply(reply, clean);
    assert.equal(p.story.steps[0].source, INTAKE_SOURCE);
    assert.equal(p.facts.find((f) => f.key === "goal").source, INTAKE_SOURCE);
    assert.equal(p.warnings[0].text, "Owner SSN [SSN removed] on the return");
    const none = parseBuildBaseReply(reply, cleanBuildBaseBody({ ...body, intake: [] }));
    assert.equal(none.story.steps[0].source, "");
  });
});

describe("identity documents", () => {
  it("keep only what they are", () => {
    const r = parseReadDocReply(JSON.stringify({ doc_kind: "id", doc_label: "Kansas driver's license", summary: "License for B Trotter, DOB 01/02/1980, No. K12345678", key_facts: [{ fact: "License number K12345678" }], candidates: [{ metric_id: "revenue_ttm", value: 1, period: "x", quote: "x" }], legal: { parties: [{ name: "B" }] } }));
    assert.equal(r.doc_label, "Identity document");
    assert.equal(r.summary, "An identity document.");
    assert.deepEqual(r.key_facts, []);
    assert.deepEqual(r.candidates, []);
    assert.equal(r.legal, null);
  });
});
