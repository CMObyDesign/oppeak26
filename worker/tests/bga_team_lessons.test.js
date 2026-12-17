// BGA Copilot — team lessons on the roadmap (src/bga_copilot/team_lessons.js + case_roadmap.js).
// A lesson is a gap an advisor filled by hand on a past plan ("Added by hand · gap for Solomon" in the
// portal), written up with no client names. Solomon reads them so the next plan doesn't miss the same thing,
// and so each step lands with the person on the team who usually does it.
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import { LESSONS, lessonsBlock, cleanLessons, MAX_LESSONS_USED } from "../src/bga_copilot/team_lessons.js";
import { buildRoadmapContent, cleanRoadmapBody, parseRoadmapReply, ROADMAP_SYSTEM } from "../src/bga_copilot/case_roadmap.js";

const CATALOG = [{ service_id: "capital", name: "Business Capital", problem_solved: "Funding." }];
const BODY = {
  contactId: "c1",
  goal: "Get the debt payments under control.",
  confirmed: [{ question: "How is cash?", answer: "Busy every week, but there is never any cash left.", source: "Intake" }],
  numbers: [{ name: "Revenue", value: "$2.1M", period: "2025", source: "2025 return.pdf" }],
  documents: [{ filename: "2025 return.pdf", label: "2025 federal return", summary: "Revenue of $2.1M.", key_facts: [] }],
  notes: [{ text: "Two bank accounts, nobody adds them up.", by: "Liz" }],
};
const TEST_LESSONS = cleanLessons([
  {
    id: "count-every-account",
    gap: "The plan read cash from one bank account when the business has several.",
    spot: "More than one bank account, or cash read from a single statement.",
    strategy: "Add every bank account together before setting a cash target.",
    owner: "Accounting",
    vital_sign: "Money",
    approved: true,
  },
  {
    id: "draft-lesson",
    gap: "Missed a follow-up on open quotes.",
    spot: "Open quotes with no follow-up.",
    strategy: "Follow up every open quote this week.",
    owner: "Client",
    vital_sign: "Customers",
    approved: false,
  },
]);
const ACTION = { id: "A1", what: "Add both bank accounts together", vital_sign: "Money", owner: "Accounting", due: "Week 1", number: "Accounts added", start: "0", target: "all" };
const REPLY = {
  findings: [{ kind: "strength", vital_sign: "Money", text: "Revenue held", evidence: "Return", source: "Verified: Revenue", feeds: "6 months" }],
  path: [{ when: "Now to day 90", what: "One cash number." }],
  client_view: { title: "Your path", intro: "Two sentences.", steps: ["Step one."], closing: "We'll check in." },
};
const reply = (actions, lessons = TEST_LESSONS) =>
  parseRoadmapReply(JSON.stringify({ ...REPLY, actions }), cleanRoadmapBody(BODY), CATALOG, { lessons });

describe("team lessons: the file", () => {
  it("starts empty: lessons come from real gaps, never invented", () => {
    const raw = JSON.parse(readFileSync(new URL("../data/team_lessons.json", import.meta.url), "utf8"));
    assert.ok(Array.isArray(raw.lessons));
    assert.equal(LESSONS.length, raw.lessons.length);
    assert.match(raw._about, /no client names/i);
  });

  it("keeps only complete lessons, with a known owner and vital sign", () => {
    const out = cleanLessons([
      { id: "ok", gap: "g", spot: "s", strategy: "do it", owner: "Advisor", vital_sign: "People" },
      { id: "no-spot", gap: "g", strategy: "do it", owner: "Advisor", vital_sign: "Money" },
      { id: "bad-owner", gap: "g", spot: "s", strategy: "do it", owner: "Liz", vital_sign: "Money" },
      { id: "ok", gap: "repeat", spot: "s", strategy: "do it", owner: "Advisor", vital_sign: "Money" },
    ]);
    assert.deepEqual(out.map((l) => l.id), ["ok"]);
    assert.equal(out[0].approved, false);
  });

  it("has no prices or client names in the shipped file", () => {
    const raw = readFileSync(new URL("../data/team_lessons.json", import.meta.url), "utf8");
    assert.doesNotMatch(raw.replace(/"_about"[^\n]*/, ""), /\$\s?\d|\b(fee|price|per month|\/mo)\b/i);
  });
});

describe("team lessons: the roadmap call", () => {
  it("goes in with each Spot this line, the strategy and who on the team does it", () => {
    const t = buildRoadmapContent(cleanRoadmapBody(BODY), CATALOG, { lessons: TEST_LESSONS });
    assert.ok(t.includes("TEAM LESSONS"));
    assert.ok(t.includes("count-every-account"));
    assert.ok(t.includes(`Spot this: ${TEST_LESSONS[0].spot}`));
    assert.ok(t.includes(`Team step: ${TEST_LESSONS[0].strategy} (owner: Accounting)`));
    assert.ok(t.indexOf("TEAM LESSONS") < t.indexOf("Answer as JSON only."));
    assert.match(lessonsBlock([]), /\(none yet\)/);
  });

  it("the prompt asks for lesson_id on an action and keeps lessons out of findings and the client view", () => {
    assert.match(ROADMAP_SYSTEM, /"lesson_id"/);
    assert.match(ROADMAP_SYSTEM, /Team lessons:/);
    assert.match(ROADMAP_SYSTEM, /never a source/);
  });
});

describe("team lessons: what comes back", () => {
  it("keeps a known lesson_id on the action and lists the lessons used", () => {
    const out = reply([{ ...ACTION, lesson_id: "count-every-account" }]);
    assert.equal(out.actions[0].lesson_id, "count-every-account");
    assert.deepEqual(out.lessons_used, [{ lesson_id: "count-every-account", gap: TEST_LESSONS[0].gap, approved: true, actions: ["A1"] }]);
    assert.equal(out.lessons_checked, 2);
  });

  it("drops an unknown lesson_id but keeps the action", () => {
    const out = reply([{ ...ACTION, lesson_id: "made-up" }]);
    assert.equal(out.actions.length, 1);
    assert.equal(out.actions[0].lesson_id, "");
    assert.deepEqual(out.lessons_used, []);
  });

  it("marks a draft lesson as a draft, and groups actions under one lesson", () => {
    const out = reply([
      { ...ACTION, owner: "Client", vital_sign: "Customers", what: "Follow up open quotes", lesson_id: "draft-lesson" },
      { ...ACTION, id: "A2", owner: "Client", vital_sign: "Customers", what: "Call back last month's quotes", lesson_id: "draft-lesson" },
    ]);
    assert.equal(out.lessons_used.length, 1);
    assert.equal(out.lessons_used[0].approved, false);
    assert.deepEqual(out.lessons_used[0].actions, ["A1", "A2"]);
  });

  it("caps how many lessons one plan can lean on", () => {
    const many = cleanLessons(Array.from({ length: MAX_LESSONS_USED + 3 }, (_, i) => ({ id: `l${i}`, gap: "g", spot: "s", strategy: "do it", owner: "Advisor", vital_sign: "Money" })));
    const out = reply(many.map((l, i) => ({ ...ACTION, id: `A${i + 1}`, lesson_id: l.id })), many);
    assert.equal(out.lessons_used.length, MAX_LESSONS_USED);
    assert.equal(out.actions.filter((a) => a.lesson_id).length, MAX_LESSONS_USED);
  });

  it("with no lessons on file, nothing changes", () => {
    const out = reply([{ ...ACTION, lesson_id: "count-every-account" }], []);
    assert.equal(out.actions[0].lesson_id, "");
    assert.deepEqual(out.lessons_used, []);
    assert.equal(out.lessons_checked, 0);
  });
});
