// BGA Copilot — story match on the roadmap (src/bga_copilot/story_match.js + case_roadmap.js).
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import { STORIES, storiesBlock, parseSeenBefore, MAX_MATCHES } from "../src/bga_copilot/story_match.js";
import { buildRoadmapContent, cleanRoadmapBody, parseRoadmapReply, ROADMAP_SYSTEM } from "../src/bga_copilot/case_roadmap.js";

const CATALOG = [{ service_id: "capital", name: "Business Capital", problem_solved: "Funding." }];
const BODY = {
  contactId: "c1",
  goal: "Get the debt payments under control.",
  confirmed: [{ question: "How is cash?", answer: "Busy every week, but there is never any cash left.", source: "Intake" }],
  numbers: [{ name: "Revenue", value: "$2.1M", period: "2025", source: "2025 return.pdf" }],
  documents: [{ filename: "2025 return.pdf", label: "2025 federal return", summary: "Revenue of $2.1M.", key_facts: [{ fact: "Revenue $2,100,000", quote: "Gross receipts 2,100,000" }] }],
  notes: [{ text: "Owner says they're busy but never have cash.", by: "Liz" }],
};
const REPLY = {
  findings: [{ kind: "strength", vital_sign: "Money", text: "Revenue held", evidence: "Return", source: "Verified: Revenue", feeds: "6 months" }],
  path: [{ when: "Now to day 90", what: "One payment." }, { when: "Then", what: "A cushion." }],
  actions: [{ id: "A1", what: "List every debt", vital_sign: "Money", owner: "Advisor", due: "Week 1", number: "Debts listed", start: "0", target: "all" }],
  client_view: { title: "Your path", intro: "Two sentences.", steps: ["Step one."], closing: "We'll check in." },
};
const reply = (seen_before) => parseRoadmapReply(JSON.stringify({ ...REPLY, seen_before }), cleanRoadmapBody(BODY), CATALOG);

describe("story match: the stories", () => {
  it("bundles the three CFO by Design stories, all drafts until Miguel approves", () => {
    assert.deepEqual(STORIES.map((s) => s.id), ["restaurant-group", "sports-complex", "marketing-company"]);
    for (const s of STORIES) {
      assert.ok(s.title && s.situation && s.spot && s.result && s.did.length, s.id);
      assert.equal(s.approved, false, s.id);
    }
  });

  it("names only services that exist in the bundled catalog", () => {
    const catalog = JSON.parse(readFileSync(new URL("../data/service_catalog.json", import.meta.url), "utf8"));
    const ids = new Set((catalog.services ?? catalog).map((s) => s.service_id ?? s.id));
    for (const s of STORIES) assert.ok(ids.has(s.service_id), `${s.id} → ${s.service_id}`);
  });

  it("has no prices or fees in the stories", () => {
    const raw = readFileSync(new URL("../data/case_studies.json", import.meta.url), "utf8");
    assert.doesNotMatch(raw, /\b(fee|price|per month|\/mo)\b/i);
  });

  it("goes into the roadmap call with each Spot this line, and the prompt asks for seen_before", () => {
    const t = buildRoadmapContent(cleanRoadmapBody(BODY), CATALOG);
    assert.ok(t.includes("OUR STORIES"));
    for (const s of STORIES) assert.ok(t.includes(`Spot this: ${s.spot}`), s.id);
    assert.ok(t.indexOf("OUR STORIES") < t.indexOf("Answer as JSON only."));
    assert.match(ROADMAP_SYSTEM, /"seen_before"/);
    assert.match(ROADMAP_SYSTEM, /never a source/);
    assert.match(ROADMAP_SYSTEM, /never mention it in the\s+client view/);
    assert.match(storiesBlock([]), /\(none\)/);
  });
});

describe("story match: what comes back", () => {
  it("keeps a grounded match and fills the story's wording from the bundle, not the model", () => {
    const out = reply([{ story_id: "restaurant-group", why: "Busy every week but never any cash.", source: "Team note", title: "Made up", approved: true }]);
    assert.equal(out.seen_before.length, 1);
    const m = out.seen_before[0];
    assert.equal(m.story_id, "restaurant-group");
    assert.equal(m.title, STORIES[0].title);
    assert.equal(m.spot, STORIES[0].spot);
    assert.equal(m.approved, false);
    assert.equal(m.source, "Team note");
    assert.equal(out.stories_checked, STORIES.length);
  });

  it("returns [] for no match, and for a missing or broken seen_before", () => {
    assert.deepEqual(reply([]).seen_before, []);
    assert.deepEqual(reply(undefined).seen_before, []);
    assert.deepEqual(reply("restaurant-group").seen_before, []);
  });

  it("drops unknown stories, repeats, missing reasons and sources the case doesn't have", () => {
    const out = reply([
      { story_id: "invented-story", why: "x", source: "Team note" },
      { story_id: "restaurant-group", why: "", source: "Team note" },
      { story_id: "restaurant-group", why: "Never any cash.", source: "invented.pdf" },
      { story_id: "restaurant-group", why: "Never any cash.", source: "Team note" },
      { story_id: "restaurant-group", why: "Never any cash, again.", source: "Team note" },
    ]);
    assert.deepEqual(out.seen_before.map((m) => m.why), ["Never any cash."]);
  });

  it("drops a reason with a figure no source supports (the story's figures don't count)", () => {
    const out = reply([
      { story_id: "restaurant-group", why: "Like the story, $6M across four locations.", source: "Team note" },
      { story_id: "sports-complex", why: "Revenue of $2.1M and a bank said no.", source: "Verified: Revenue" },
    ]);
    assert.deepEqual(out.seen_before.map((m) => m.story_id), ["sports-complex"]);
  });

  it("keeps at most three", () => {
    const many = [...STORIES, { id: "x4", title: "Four", spot: "s", did: ["d"], result: "r", service_id: "capital", approved: true }];
    const raw = many.map((s) => ({ story_id: s.id, why: "Never any cash.", source: "Team note" }));
    const out = parseSeenBefore(raw, { okSource: (s) => s, fits: () => true, clean: (v) => String(v ?? ""), stories: many });
    assert.equal(out.length, MAX_MATCHES);
  });

  it("redacts the source too: a file name can carry an SSN", () => {
    const body = { ...BODY, documents: [...BODY.documents, { filename: "Owner SSN 123-45-6789.pdf", label: "ID", summary: "Owner ID." }] };
    const out = parseRoadmapReply(JSON.stringify({ ...REPLY, seen_before: [{ story_id: "restaurant-group", why: "Never any cash.", source: "Owner SSN 123-45-6789.pdf" }] }), cleanRoadmapBody(body), CATALOG);
    assert.equal(out.seen_before.length, 1);
    assert.doesNotMatch(out.seen_before[0].source, /123-45-6789/);
  });

  it("redacts the reason like every other line", () => {
    const out = reply([{ story_id: "marketing-company", why: "Growing, SSN 123-45-6789 on file, can't say where the money goes.", source: "Team note" }]);
    assert.doesNotMatch(out.seen_before[0].why, /123-45-6789/);
  });
});
