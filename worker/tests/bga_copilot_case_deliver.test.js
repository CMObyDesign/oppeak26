// BGA Copilot — case workspace Review and deliver (src/bga_copilot/case_deliver.js).
import { _setCatalogForTests } from "../src/bga_copilot/services_catalog.js";
import { describe, it } from "node:test";
import assert from "node:assert/strict";

import { handleWorkspaceRedteam, handleWorkspacePrep, parseRedteamReply, parsePrepReply, cleanRoadmap, noPromises } from "../src/bga_copilot/case_deliver.js";
import { isAllowlisted } from "../src/portal_pass.js";

const env = { CONSOLE_PASSWORD: "pw", ANTHROPIC_API_KEY: "k", GHL_API_KEY: "g", GHL_LOCATION_ID: "loc" };
const checkPassword = (r) => r.headers.get("x-console-password") === "pw";
const ROADMAP = {
  findings: [{ kind: "threat", vital_sign: "Money", text: "Tax owed", evidence: "Returns", source: "2025 return.pdf", unconfirmed: false }],
  path: [{ when: "Now to day 90", what: "A file a lender can rely on." }],
  actions: [{ id: "A1", what: "Pull transcripts", owner: "Accounting", due: "Week 1", number: "Tax owed", start: "unconfirmed", target: "on a plan" }],
  client_view: { title: "Your path", intro: "You own a paid-off asset.", steps: ["CPA statements."], closing: "We'll track profit." },
};
const BODY = { contactId: "c1", goal: "A loan against the equipment.", roadmap: ROADMAP, documents: [{ filename: "2025 return.pdf", label: "Return", summary: "Owes tax." }] };

function stub(reply) {
  const calls = [];
  const orig = globalThis.fetch;
  globalThis.fetch = async (url, init) => {
    calls.push({ url: String(url), init });
    if (String(url).includes("/contacts/")) return new Response(JSON.stringify({ contact: { id: "c1", tags: ["bga_staff_case"], customFields: [] } }), { status: 200 });
    return new Response(JSON.stringify({ content: [{ type: "text", text: reply }], stop_reason: "end_turn" }), { status: 200 });
  };
  return { calls, restore: () => (globalThis.fetch = orig) };
}
const req = (path, body) => new Request(`https://x${path}`, { method: "POST", headers: { "x-console-password": "pw", "content-type": "application/json" }, body: JSON.stringify(body) });

describe("case workspace: review and deliver", () => {
  it("is allowed for the portal, POST only", () => {
    for (const p of ["/asksolomon/case/workspace-redteam", "/asksolomon/case/workspace-prep"]) {
      assert.equal(isAllowlisted(p, "POST"), true);
      assert.equal(isAllowlisted(p, "GET"), false);
    }
  });

  it("red team: keeps known severities and places, redacts, caps at 12", () => {
    const out = parseRedteamReply(JSON.stringify({
      issues: [
        { severity: "must_fix", where: "a1", problem: "Account 12345678901 is in the action.", fix: "Remove it." },
        { severity: "should_fix", where: "client view", problem: "Jargon.", fix: "Plain words." },
        { severity: "nit", where: "A1", problem: "x" },
        { severity: "must_fix", where: "somewhere", problem: "Vague place.", fix: "" },
      ],
      summary: "Not ready.",
    }));
    assert.deepEqual(out.issues.map((i) => [i.severity, i.where]), [["must_fix", "A1"], ["should_fix", "Client view"], ["must_fix", "Overall"]]);
    assert.ok(!out.issues[0].problem.includes("12345678901"));
    assert.equal(parseRedteamReply("nope"), null);
  });

  it("prep: needs an opening and an agenda; minutes are bounded", () => {
    assert.equal(parsePrepReply('{"opening":"","agenda":[]}'), null);
    const p = parsePrepReply(JSON.stringify({ opening: "We read everything.", agenda: [{ topic: "Taxes", minutes: 90, goal: "Agree the plan" }, { topic: "", minutes: 5 }], ask: ["Who is Michael Wolf?", ""], decide: ["Which lender first"], watch: ["Related-party signatures"] }));
    assert.deepEqual(p.agenda, [{ topic: "Taxes", minutes: 30, goal: "Agree the plan" }]);
    assert.deepEqual(p.ask, ["Who is Michael Wolf?"]);
    const long = parsePrepReply(JSON.stringify({ opening: "x", agenda: [{ topic: "A", minutes: 30 }, { topic: "B", minutes: 30 }, { topic: "C", minutes: 10 }] }));
    assert.deepEqual(long.agenda.map((a) => [a.topic, a.minutes]), [["A", 30], ["B", 15]]); // 45 minutes in all
  });

  it("prep never promises loan terms, approval or our prices", () => {
    const p = parsePrepReply(JSON.stringify({ opening: "You're guaranteed approval for a $2M loan at 5%.", agenda: [{ topic: "Our fee of $500/month", minutes: 5 }], ask: ["Revenue was $535K last year?"], decide: ["Take the pre-approved line of credit for $250K"] }));
    assert.equal(p.opening, "You're [no promise: the lender decides] approval for a [from the lender] loan at [from the lender].");
    assert.equal(p.agenda[0].topic, "Our fee of [pricing: Liz]");
    assert.deepEqual(p.ask, ["Revenue was $535K last year?"]); // not about financing: left alone
    assert.equal(p.decide[0], "Take the [no promise: the lender decides] line of credit for [from the lender]");
    assert.equal(noPromises("Revenue grew 12%"), "Revenue grew 12%");
    assert.equal(noPromises("The customer retention rate is 82%"), "The customer retention rate is 82%");
    assert.equal(noPromises("30% of revenue is under long-term contracts"), "30% of revenue is under long-term contracts");
    assert.equal(noPromises("Revenue was $535K. Ask the lender about a $1M loan at 7%."), "Revenue was $535K. Ask the lender about a [from the lender] loan at [from the lender].");
  });

  it("needs a drafted roadmap and a confirmed goal", async () => {
    const s = stub("{}");
    try {
      let res = await handleWorkspaceRedteam(req("/asksolomon/case/workspace-redteam", { ...BODY, roadmap: {} }), env, { checkPassword });
      assert.equal(res.status, 400);
      res = await handleWorkspacePrep(req("/asksolomon/case/workspace-prep", { ...BODY, goal: "" }), env, { checkPassword });
      assert.equal(res.status, 400);
    } finally {
      s.restore();
    }
  });

  it("sends the sources and the roadmap, end to end", async () => {
    const s = stub(JSON.stringify({ issues: [{ severity: "must_fix", where: "A1", problem: "No source.", fix: "Confirm it." }], summary: "Fix A1." }));
    try {
      const res = await handleWorkspaceRedteam(req("/asksolomon/case/workspace-redteam", BODY), env, { checkPassword });
      const j = await res.json();
      assert.equal(res.status, 200);
      assert.equal(j.issues[0].where, "A1");
      const sent = JSON.parse(s.calls.find((c) => c.url.includes("anthropic")).init.body).messages[0].content;
      assert.ok(sent.includes("THE GOAL (confirmed): A loan"));
      assert.ok(sent.includes("A1: Pull transcripts · owner Accounting · Week 1"));
      assert.ok(sent.includes("Client view intro: You own a paid-off asset."));
      assert.ok(sent.trim().endsWith("Answer as JSON only."));
    } finally {
      s.restore();
    }
  });

  it("cleans a stored roadmap", () => {
    const r = cleanRoadmap({ actions: [{ id: "A1", what: "x" }, { what: "no id" }], client_view: { steps: ["a", 3, ""] } });
    assert.equal(r.actions.length, 1);
    assert.deepEqual(r.client_view.steps, ["a"]);
  });
});

it("the red-team check and call prep see the whole roadmap (up to 25 findings and 25 actions)", () => {
  const many = (n, f) => Array.from({ length: n }, (_, i) => f(i));
  const r = cleanRoadmap({
    findings: many(20, (i) => ({ kind: "weak_spot", vital_sign: "Money", text: `Finding ${i} ${"x".repeat(400)}`, evidence: "e", source: "s" })),
    actions: many(18, (i) => ({ id: `A${i + 1}`, what: `Action ${i}`, owner: "Client", due: "Week 2", number: "n", start: "a", target: "b" })),
    client_view: { title: "t", intro: "i", steps: ["s"], closing: "c" },
    path: [],
  });
  assert.equal(r.findings.length, 20);
  assert.equal(r.actions.length, 18);
  assert.ok(r.findings[0].text.length > 400);
});

describe("workspace challenge (five lenses and a verdict)", () => {
  const good = {
    lenses: [
      { lens: "symptom_cause", flags: [{ where: "a1", problem: "Collections are the symptom; pricing is the cause.", fix: "Add a pricing review first." }] },
      { lens: "supportability", flags: [] },
      { lens: "catalog_bias", flags: [] },
      { lens: "dependencies", flags: [] },
      { lens: "certainty", flags: [] },
    ],
    verdict: "revise",
    why: "One real concern.",
  };
  it("reads all five lenses in order, normalizes where, and keeps the verdict", async () => {
    const { parseChallengeReply, CHALLENGE_LENSES } = await import("../src/bga_copilot/case_deliver.js");
    const r = parseChallengeReply(JSON.stringify(good));
    assert.deepEqual(r.lenses.map((l) => l.lens), CHALLENGE_LENSES);
    assert.equal(r.lenses[0].flags[0].where, "A1");
    assert.equal(r.verdict, "revise");
  });
  it("refuses a reply that skips a lens or has no valid verdict (a skipped lens would let its risk through)", async () => {
    const { parseChallengeReply } = await import("../src/bga_copilot/case_deliver.js");
    assert.equal(parseChallengeReply(JSON.stringify({ ...good, lenses: good.lenses.slice(0, 4) })), null);
    assert.equal(parseChallengeReply(JSON.stringify({ ...good, verdict: "maybe" })), null);
  });
  it("runs end to end on the roadmap and is open to the portal's staff pass", async () => {
    const { handleWorkspaceChallenge, CHALLENGE_SYSTEM } = await import("../src/bga_copilot/case_deliver.js");
    const s = stub(JSON.stringify(good));
    try {
      const res = await handleWorkspaceChallenge(req("/asksolomon/case/workspace-challenge", BODY), env, { checkPassword });
      const j = await res.json();
      assert.equal(res.status, 200);
      assert.equal(j.verdict, "revise");
      const sent = JSON.parse(s.calls.find((c) => c.url.includes("anthropic")).init.body);
      assert.ok(sent.messages[0].content.includes("A1: Pull transcripts"));
      assert.equal(sent.system, CHALLENGE_SYSTEM);
    } finally {
      s.restore();
    }
    // Catalog bias needs the real assignments: two roadmaps that differ only in an action's service differ in the request.
    _setCatalogForTests([{ service_id: "capital", name: "Business Capital", problem_solved: "Funding." }, { service_id: "credit_repair", name: "Credit Rehab", problem_solved: "Credit." }]);
    try {
      const sentFor = async (service_id) => {
        const st = stub(JSON.stringify(good));
        try {
          const body = { ...BODY, roadmap: { ...BODY.roadmap, actions: BODY.roadmap.actions.map((x) => ({ ...x, service_id })) } };
          await handleWorkspaceChallenge(req("/asksolomon/case/workspace-challenge", body), env, { checkPassword });
          return JSON.parse(st.calls.find((c) => c.url.includes("anthropic")).init.body).messages[0].content;
        } finally {
          st.restore();
        }
      };
      const a = await sentFor("capital");
      const b = await sentFor("credit_repair");
      assert.notEqual(a, b);
      assert.match(a, /A1: Pull transcripts.*service capital \(Business Capital\)/);
      assert.match(a, /credit_repair: Credit Rehab/); // the catalog it chose from
    } finally {
      _setCatalogForTests(null);
    }
    assert.ok(isAllowlisted("/asksolomon/case/workspace-challenge", "POST"));
    assert.match(CHALLENGE_SYSTEM, /Skill: debt-restructure-analyzer/); // judged with the same CFO methods as the roadmap
  });
});
