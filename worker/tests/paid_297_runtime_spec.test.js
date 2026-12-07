// $297 BGA Part 1 — runtime spec tests.
//
// Pins two invariants Liz asked for when wiring the fuller
// prompts/PAID_297_RUNTIME_SPEC.md into the live TIER_GUIDE.paid_297:
//
//   1. TIER_GUIDE.paid_297 carries every section heading the spec names
//      (PURPOSE, VALUE STANDARD, PART 1 SHOULD INCLUDE, CURRENT PICTURE,
//      STRENGTHS, PRIORITY HYPOTHESES, GROWTH AND SUPPORTABILITY,
//      DOCUMENT / VERIFICATION GAP, CALL FOCUS, PART 1 BOUNDARY, NEXT
//      STEP) and no longer carries the pre-spec "turns the Full
//      Diagnostic into" wording — direct $297 buyers skip the
//      diagnostic and Part 1 has to stand on its own.
//
//   2. A paid_297 run writes all four of its canonical output fields —
//      business_playbook, swot_strategist_brief, swot_path,
//      swot_rehab_flag — regardless of whether the contact already has
//      a swot_full_report (i.e. whether a Full Diagnostic preceded the
//      $297 purchase).

import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

import { buildReportWritebackFields } from "../src/index.js";

const __dirname = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(__dirname, "..", "..");
const indexPath = resolve(repoRoot, "worker/src/index.js");
const indexSource = readFileSync(indexPath, "utf8");

function extractPaid297Template() {
  const start = indexSource.indexOf("paid_297: `");
  assert.ok(start !== -1, "paid_297 entry not found in TIER_GUIDE");
  const end = indexSource.indexOf("\n};", start);
  assert.ok(end !== -1, "TIER_GUIDE closing brace not found after paid_297");
  return indexSource.slice(start, end);
}

const paid297Template = extractPaid297Template();

// ---------------------------------------------------------------------------
// 1. Spec sections live in TIER_GUIDE.paid_297.
// ---------------------------------------------------------------------------

describe("paid_297 TIER_GUIDE — PAID_297_RUNTIME_SPEC section headings", () => {
  const REQUIRED_SECTIONS = [
    "PURPOSE",
    "VALUE STANDARD",
    "PART 1 SHOULD INCLUDE",
    "CURRENT PICTURE",
    "STRENGTHS",
    "PRIORITY HYPOTHESES",
    "GROWTH AND SUPPORTABILITY",
    "DOCUMENT / VERIFICATION GAP",
    "CALL FOCUS",
    "PART 1 BOUNDARY",
    "NEXT STEP",
  ];

  it("includes every section heading from the runtime spec", () => {
    for (const section of REQUIRED_SECTIONS) {
      // Heading on its own line, not embedded inside prose.
      const re = new RegExp(`\\n${section.replace(/ /g, " ")}\\n`);
      assert.match(
        paid297Template,
        re,
        `TIER_GUIDE.paid_297 is missing the "${section}" section heading`,
      );
    }
  });

  it("carries the paid297-2.0 tier-guide version tag", () => {
    assert.match(
      paid297Template,
      /tierGuideVersion: paid297-2\.0/,
    );
  });
});

describe("paid_297 TIER_GUIDE — direct-$297 buyers with no Full Diagnostic", () => {
  it("no longer carries the pre-spec 'turns the Full Diagnostic into' wording", () => {
    assert.ok(
      !/turns the Full Diagnostic into/.test(paid297Template),
      "pre-spec stub wording still present — direct $297 buyers have no diagnostic",
    );
  });

  it("names direct-$297 buyers and treats a prior diagnostic as optional", () => {
    // The spec calls out that Part 1 has to stand on its own and uses
    // Full Diagnostic context "when available". The test accepts either
    // the "direct $297 buyers" phrasing or the "when available" / "when
    // it exists" phrasing — as long as the prompt does not assume a
    // prior diagnostic is on file.
    assert.match(
      paid297Template,
      /direct \$297 buyers|when available|when it exists/,
      "paid_297 prompt should state that a prior Full Diagnostic may be absent",
    );
  });
});

// ---------------------------------------------------------------------------
// 2. paid_297 writes all four output fields even with no swot_full_report.
// ---------------------------------------------------------------------------

function paid297AgentFixture() {
  return {
    path: "growth",
    strategistBrief: "Internal: lean into recurring revenue; probe AR aging on the call.",
    opener: "Here is what the deeper intake tells us so far.",
  };
}

describe("buildReportWritebackFields — paid_297 output contract", () => {
  it("writes all four canonical paid_297 fields with no prior swot_full_report", () => {
    // Simulate the direct-$297 buyer: contact carries no swot_full_report
    // custom field. The helper writes the paid_297 output contract from
    // the agent + tier alone — nothing it does reads the contact's
    // existing fields, so the invariant holds by construction.
    const fields = buildReportWritebackFields({
      tier: "paid_297",
      agent: paid297AgentFixture(),
      reportHtml: "<section>playbook body</section>",
      reportPathUrl: "https://example.com/report/abc",
    });

    const keyed = Object.fromEntries(fields.map((f) => [f.key, f.field_value]));

    // 1. business_playbook — the paid_297 report body.
    assert.ok(
      "business_playbook" in keyed,
      "paid_297 writeback must include business_playbook",
    );
    assert.equal(keyed.business_playbook, "<section>playbook body</section>");

    // 2. swot_strategist_brief — internal-only CFO brief, written on
    //    every tier when the agent produced one.
    assert.ok(
      "swot_strategist_brief" in keyed,
      "paid_297 writeback must include swot_strategist_brief",
    );
    assert.equal(
      keyed.swot_strategist_brief,
      "Internal: lean into recurring revenue; probe AR aging on the call.",
    );

    // 3. swot_path — customer-facing classification.
    assert.ok(
      "swot_path" in keyed,
      "paid_297 writeback must include swot_path",
    );
    assert.equal(keyed.swot_path, "growth");

    // 4. swot_rehab_flag — "true"/"false" stringly-typed by HL convention.
    assert.ok(
      "swot_rehab_flag" in keyed,
      "paid_297 writeback must include swot_rehab_flag",
    );
    assert.equal(keyed.swot_rehab_flag, "false");
  });

  it("writes swot_rehab_flag=true when the agent emits path=rehab", () => {
    const fields = buildReportWritebackFields({
      tier: "paid_297",
      agent: { ...paid297AgentFixture(), path: "rehab" },
      reportHtml: "<section>playbook body</section>",
      reportPathUrl: "https://example.com/report/abc",
    });
    const keyed = Object.fromEntries(fields.map((f) => [f.key, f.field_value]));
    assert.equal(keyed.swot_rehab_flag, "true");
    assert.equal(keyed.swot_path, "rehab");
  });

  it("writes to business_playbook — NOT swot_full_report — at paid_297", () => {
    // The GHL field key for the paid_297 report body is
    // business_playbook; swot_full_report is paid_47's field and is
    // never written on a paid_297 run.
    const fields = buildReportWritebackFields({
      tier: "paid_297",
      agent: paid297AgentFixture(),
      reportHtml: "<section>playbook body</section>",
      reportPathUrl: "https://example.com/report/abc",
    });
    const keys = fields.map((f) => f.key);
    assert.ok(keys.includes("business_playbook"));
    assert.ok(!keys.includes("swot_full_report"));
  });

  it("writes swot_strategist_brief only when agent.strategistBrief is set", () => {
    const fields = buildReportWritebackFields({
      tier: "paid_297",
      agent: { path: "growth" }, // no strategistBrief, no opener
      reportHtml: "<section>playbook body</section>",
      reportPathUrl: "https://example.com/report/abc",
    });
    const keys = fields.map((f) => f.key);
    assert.ok(keys.includes("business_playbook"));
    assert.ok(keys.includes("swot_path"));
    assert.ok(keys.includes("swot_rehab_flag"));
    assert.ok(!keys.includes("swot_strategist_brief"));
    assert.ok(!keys.includes("swot_email_blurb"));
  });

  it("adds swot_deep_dive_booked only when includeDeepDiveBooked=true", () => {
    const withoutFlag = buildReportWritebackFields({
      tier: "paid_297",
      agent: paid297AgentFixture(),
      reportHtml: "<section>playbook body</section>",
      reportPathUrl: "https://example.com/report/abc",
    });
    assert.ok(!withoutFlag.map((f) => f.key).includes("swot_deep_dive_booked"));

    const withFlag = buildReportWritebackFields({
      tier: "paid_297",
      agent: paid297AgentFixture(),
      reportHtml: "<section>playbook body</section>",
      reportPathUrl: "https://example.com/report/abc",
      includeDeepDiveBooked: true,
    });
    const keyedWith = Object.fromEntries(withFlag.map((f) => [f.key, f.field_value]));
    assert.equal(keyedWith.swot_deep_dive_booked, "true");
  });

  it("includeDeepDiveBooked=true does not add swot_deep_dive_booked on paid_47 or free", () => {
    for (const tier of ["paid_47", "free"]) {
      const fields = buildReportWritebackFields({
        tier,
        agent: paid297AgentFixture(),
        reportHtml: "<section>body</section>",
        reportPathUrl: "https://example.com/report/abc",
        includeDeepDiveBooked: true,
      });
      assert.ok(
        !fields.map((f) => f.key).includes("swot_deep_dive_booked"),
        `swot_deep_dive_booked leaked into ${tier} writeback`,
      );
    }
  });

  it("paid_47 writes to swot_full_report and free writes to swot_free_report", () => {
    const paid47 = buildReportWritebackFields({
      tier: "paid_47",
      agent: paid297AgentFixture(),
      reportHtml: "<section>body</section>",
      reportPathUrl: "https://example.com/report/abc",
    });
    assert.ok(paid47.map((f) => f.key).includes("swot_full_report"));
    assert.ok(!paid47.map((f) => f.key).includes("business_playbook"));
    assert.ok(!paid47.map((f) => f.key).includes("swot_free_report"));

    const free = buildReportWritebackFields({
      tier: "free",
      agent: paid297AgentFixture(),
      reportHtml: "<section>body</section>",
      reportPathUrl: "https://example.com/report/abc",
    });
    assert.ok(free.map((f) => f.key).includes("swot_free_report"));
    assert.ok(!free.map((f) => f.key).includes("business_playbook"));
    assert.ok(!free.map((f) => f.key).includes("swot_full_report"));
  });

  it("the writeback does NOT read from the contact, so swot_full_report presence is irrelevant", () => {
    // Contract test: the helper signature doesn't take the contact.
    // This is the structural invariant that pins "paid_297 with no
    // swot_full_report still writes all four" — there's no way for
    // the helper to short-circuit on the contact's existing field set.
    assert.ok(
      !/\bcontact\b/.test(buildReportWritebackFields.toString()),
      "buildReportWritebackFields must not read the contact; " +
        "the paid_297 output contract is tier+agent only, so a direct " +
        "$297 buyer with no prior Full Diagnostic still gets all four fields",
    );
  });
});
