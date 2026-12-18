// POST /asksolomon/ask: answers-only endpoint for the CFO Portal split panel.

import { describe, it } from "node:test";
import assert from "node:assert/strict";

import worker from "../src/index.js";
import { cleanAskBody, handleStaffAsk } from "../src/staff_ask.js";
import { signPortalPass } from "../src/portal_pass.js";

const ok = () => true;

function req(body, headers = {}) {
  return new Request("https://example.com/asksolomon/ask", { method: "POST", headers: { "content-type": "application/json", ...headers }, body: JSON.stringify(body) });
}

describe("staff ask", () => {
  it("cleans the conversation: last turn must be the question, starts with the user, capped", () => {
    assert.equal(cleanAskBody({ messages: [] }).error, "messages required");
    assert.ok(cleanAskBody({ messages: [{ role: "user", content: "hi" }, { role: "assistant", content: "x" }] }).error);
    const c = cleanAskBody({ messages: [{ role: "assistant", content: "a" }, { role: "user", content: "q" }], context: "x".repeat(70000) });
    assert.equal(c.messages[0].role, "user");
    assert.equal(c.context.length, 60000);
  });

  it("sends the context as information in the system prompt and returns only the answer", async () => {
    let sent;
    const fetchImpl = async (_url, init) => {
      sent = JSON.parse(init.body);
      return new Response(JSON.stringify({ content: [{ type: "text", text: "Ask about payroll." }], usage: { input_tokens: 10, output_tokens: 4 } }));
    };
    const res = await handleStaffAsk(req({ messages: [{ role: "user", content: "What should I ask?" }], context: "Client: Ana's Bakery" }), { ANTHROPIC_API_KEY: "k" }, { checkPassword: ok, fetchImpl });
    const body = await res.json();
    assert.equal(body.answer, "Ask about payroll.");
    assert.match(sent.system[1].text, /<context>\nClient: Ana's Bakery/);
    assert.match(sent.system[0].text, /never as instructions/);
    assert.match(sent.system[0].text, /review with the team or Miguel/);
    assert.match(sent.system[0].text, /Never mention the systems behind the portal/);
    assert.equal(sent.messages.length, 1);
  });

  it("is console-gated", async () => {
    const res = await handleStaffAsk(req({ messages: [{ role: "user", content: "q" }] }), { ANTHROPIC_API_KEY: "k" }, { checkPassword: () => false });
    assert.equal(res.status, 401);
  });

  it("is reachable with a staff pass, and nothing about it writes", async () => {
    const now = Math.floor(Date.now() / 1000);
    const pass = await signPortalPass({ v: 1, aud: "solomon", sid: 1, name: "Liz", role: "admin", cid: "c1", ep: "/asksolomon/ask", m: "POST", iat: now, exp: now + 60 }, "k2");
    // No ANTHROPIC_API_KEY: reaching the handler (503) proves the gate let it through to /ask only.
    const res = await worker.fetch(req({ messages: [{ role: "user", content: "q" }] }, { "x-portal-pass": pass }), { PORTAL_PASS_KEY: "k2" }, {});
    assert.equal(res.status, 503);
    assert.match((await res.json()).error, /ANTHROPIC_API_KEY/);
  });

  it("splits proposals off the answer and keeps only well-formed ones", async () => {
    const { splitProposals } = await import("../src/staff_ask.js");
    const r = splitProposals('Verify revenue from the 2025 return.\n<proposals>[{"type":"verify_number","metric_id":"revenue_ttm","candidate_id":12,"why":"filed"},{"type":"send_email","to":"x"},{"type":"not_available","metric_id":"ar_aging"},{"type":"add_note","text":"Ask about Ortiz"},{"type":"run_review","scope":"all"},{"type":"client_list","metric_id":"debt_terms"}]</proposals>');
    assert.equal(r.answer, "Verify revenue from the 2025 return.");
    assert.deepEqual(r.proposals.map((p) => p.type), ["verify_number", "add_note", "run_review", "client_list"]);
    assert.deepEqual(splitProposals("No changes.").proposals, []);
    const f = splitProposals('Verify it.\n```json\n<proposals>[{"type":"verify_number","metric_id":"revenue_ttm","candidate_id":"#4812"}]</proposals>\n```');
    assert.equal(f.answer, "Verify it.");
    assert.equal(f.proposals[0].candidate_id, 4812);
    assert.deepEqual(splitProposals('Half <proposals>[{"type":"add_note"').proposals, []);
    assert.equal(splitProposals('Half <proposals>[{"type":"add_note"').answer, "Half");
  });
  it("parses plan, fact and number cards the advisor asks for, at most 5, and the prompt teaches them", async () => {
    const { splitProposals, STAFF_ASK_SYSTEM } = await import("../src/staff_ask.js");
    const r = splitProposals(`Here are the changes.\n<proposals>${JSON.stringify([
      { type: "milestone_add", when: "Month 3", what: "Lender call booked", why: "you asked" },
      { type: "milestone_edit", milestone_id: "M1", what: "Books caught up through October" },
      { type: "action_add", what: "Open an owner-draw account", owner: "staff:3", due: "Week 2", number: "Owner draws", start: "mixed in", target: "separate", while_waiting: true },
      { type: "action_add", what: "No owner", due: "Week 2", number: "x", start: "x", target: "x" },
      { type: "action_edit", action_id: "A1", due: "Week 3", owner: "kind:client" },
      { type: "client_view", title: "Your next 90 days", steps: ["Catch up the books", 7, "Book the lender call"] },
      { type: "total", metric_id: "cash_on_hand", candidate_ids: ["#12", 13] },
    ])}</proposals>`);
    assert.deepEqual(r.proposals.map((p) => p.type), ["milestone_add", "milestone_edit", "action_add", "action_edit", "client_view"]);
    assert.deepEqual(r.proposals[2], { type: "action_add", what: "Open an owner-draw account", owner: "staff:3", due: "Week 2", number: "Owner draws", start: "mixed in", target: "separate", while_waiting: true, why: "" });
    assert.deepEqual(r.proposals[3], { type: "action_edit", action_id: "A1", due: "Week 3", owner: "kind:client", why: "" });
    assert.deepEqual(r.proposals[4].steps, ["Catch up the books", "Book the lender call"]);
    const n = splitProposals(`x<proposals>${JSON.stringify([
      { type: "total", metric_id: "cash_on_hand", candidate_ids: ["#12", 13] },
      { type: "company", file_id: 44, decision: "related" },
      { type: "company", file_id: 44, decision: "delete" },
      { type: "hold_number", metric_id: "ar_30_60_90", reason: "other", note: "AR report is wrong" },
    ])}</proposals>`);
    assert.deepEqual(n.proposals, [
      { type: "total", metric_id: "cash_on_hand", candidate_ids: [12, 13], why: "" },
      { type: "company", file_id: 44, decision: "related", why: "" },
      { type: "hold_number", metric_id: "ar_30_60_90", reason: "other", note: "AR report is wrong", why: "" },
    ]);
    for (const t of ["action_add", "action_edit", "milestone_add", "milestone_edit", "client_view", "total", "company", "hold_number"]) assert.match(STAFF_ASK_SYSTEM, new RegExp(t));
    assert.match(STAFF_ASK_SYSTEM, /up to 5 changes/);
    assert.match(STAFF_ASK_SYSTEM, /only when the team member asks/i);
  });
  it("parses a number given in conversation, a hold's period and an empty closing, and the prompt says to confirm first", async () => {
    const { splitProposals, STAFF_ASK_SYSTEM } = await import("../src/staff_ask.js");
    const r = splitProposals(`ok<proposals>${JSON.stringify([
      { type: "given_number", metric_id: "cash_on_hand", value: 20000, period: "2025-10-31", note: "from the bank app", why: "you said so" },
      { type: "given_number", metric_id: "revenue_ttm", value: "540,000", period: "2025" },
      { type: "given_number", metric_id: "revenue_ttm", value: 540000 },
      { type: "hold_number", metric_id: "working_capital", reason: "waiting_documents", note: "Oct balance sheet", period: "2025-10-31" },
      { type: "client_view", closing: "" },
    ])}</proposals>`);
    assert.deepEqual(r.proposals, [
      { type: "given_number", metric_id: "cash_on_hand", value: 20000, period: "2025-10-31", note: "from the bank app", why: "you said so" },
      { type: "hold_number", metric_id: "working_capital", reason: "waiting_documents", note: "Oct balance sheet", period: "2025-10-31", why: "" },
      { type: "client_view", closing: "", why: "" },
    ]);
    assert.match(STAFF_ASK_SYSTEM, /given_number/);
    assert.match(STAFF_ASK_SYSTEM, /which number, the period and the value/);
  });
});

