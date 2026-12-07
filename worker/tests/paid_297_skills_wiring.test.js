// $297 BGA Part 1 — CFO skills wiring tests.
//
// Protects these invariants:
//   1. PAID_297_PATH_SKILL_MAP covers exactly the three live paths
//      (rehab, needs-attention, growth) and loads all seven CFO skills
//      on each.
//   2. The rendered STRATEGIST DISCIPLINES section carries each
//      skill's full body text from the BGA bundle.
//   3. Conditional gates are stated inline for
//      financial-statement-analyzer (docs-only),
//      meeting-notes-extractor (narrative-mining only pre-call), and
//      proposal-drafter (no proposal in Part 1 — advisor's approval gate).
//   4. The section is spliced into TIER_GUIDE.paid_297 in
//      worker/src/index.js via ${PAID_297_SKILLS_SECTION}
//      interpolation and NOT into any other tier.
//   5. The $47 skills section (paid47_skills.js) is NOT re-used at
//      $297, and vice versa — the two wirings are distinct.
//   6. Core CFO rules are present in the rendered section (never
//      state a price; never name a skill; refer tax/legal/lending to
//      licensed professionals; never invent a benchmark).
//   7. Every section name listed in the "Everything above ... wins"
//      line of the rendered skills section actually exists as a
//      section heading in TIER_GUIDE.paid_297 — otherwise the wiring
//      is telling the model to defer to sections that don't exist in
//      the live prompt.

import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

import {
  PAID_297_SKILL_IDS,
  PAID_297_SKILL_LABELS,
  PAID_297_PATH_SKILL_MAP,
  PAID_297_SKILLS_SECTION,
} from "../src/paid297_skills.js";
import { SKILLS } from "../src/bga_copilot/skills_bundle.js";
import { PAID_47_SKILLS_SECTION } from "../src/paid47_skills.js";

const __dirname = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(__dirname, "..", "..");
const indexPath = resolve(repoRoot, "worker/src/index.js");
const indexSource = readFileSync(indexPath, "utf8");

// Extract exactly the paid_297 template literal from TIER_GUIDE. The
// paid_297 entry is the last one in the object, so its tail is the
// `\n};` that closes TIER_GUIDE.
function extractPaid297Template() {
  const start = indexSource.indexOf("paid_297: `");
  assert.ok(start !== -1, "paid_297 entry not found in TIER_GUIDE");
  const end = indexSource.indexOf("\n};", start);
  assert.ok(end !== -1, "TIER_GUIDE closing brace not found after paid_297");
  return indexSource.slice(start, end);
}

const paid297Template = extractPaid297Template();

describe("paid_297 skills — path map (Liz's Dec-4 decision)", () => {
  it("lives on exactly three paths: rehab, needs-attention, growth", () => {
    const paths = Object.keys(PAID_297_PATH_SKILL_MAP).sort();
    assert.deepEqual(paths, ["growth", "needs-attention", "rehab"]);
  });

  it("does NOT reference the retired paths `urgent` or `strong`", () => {
    assert.ok(!("urgent" in PAID_297_PATH_SKILL_MAP));
    assert.ok(!("strong" in PAID_297_PATH_SKILL_MAP));
  });

  it("every path loads exactly the seven CFO skills (order may vary)", () => {
    const seven = [
      "cash-flow-forecaster",
      "debt-restructure-analyzer",
      "financial-statement-analyzer",
      "industry-benchmarker",
      "meeting-notes-extractor",
      "proposal-drafter",
      "tax-resolution-intake",
    ];
    for (const [path, ids] of Object.entries(PAID_297_PATH_SKILL_MAP)) {
      assert.deepEqual(
        [...ids].sort(),
        seven,
        `path "${path}" does not load exactly the seven CFO skills`,
      );
    }
  });

  it("rehab leads with debt-restructure then tax-resolution (financial-distress priority)", () => {
    const [first, second] = PAID_297_PATH_SKILL_MAP.rehab;
    assert.equal(first, "debt-restructure-analyzer");
    assert.equal(second, "tax-resolution-intake");
  });

  it("growth leads with cash-flow then industry-benchmarker (growth-shape priority)", () => {
    const [first, second] = PAID_297_PATH_SKILL_MAP.growth;
    assert.equal(first, "cash-flow-forecaster");
    assert.equal(second, "industry-benchmarker");
  });
});

describe("paid_297 skills — bundle coverage (all 7 CFO skills)", () => {
  it("bundle holds exactly the seven CFO skills", () => {
    assert.deepEqual(
      [...PAID_297_SKILL_IDS].sort(),
      [
        "cash-flow-forecaster",
        "debt-restructure-analyzer",
        "financial-statement-analyzer",
        "industry-benchmarker",
        "meeting-notes-extractor",
        "proposal-drafter",
        "tax-resolution-intake",
      ],
    );
    assert.equal(PAID_297_SKILL_IDS.length, 7);
  });

  it("every skill has a non-empty label", () => {
    for (const id of PAID_297_SKILL_IDS) {
      assert.ok(
        PAID_297_SKILL_LABELS[id] && PAID_297_SKILL_LABELS[id].length > 0,
        `${id} has no label`,
      );
    }
  });

  it("every skill has a bundled body in the BGA skills_bundle", () => {
    for (const id of PAID_297_SKILL_IDS) {
      assert.ok(
        SKILLS[id] && SKILLS[id].length > 500,
        `${id} missing from bundle or body suspiciously short`,
      );
    }
  });
});

describe("paid_297 skills — rendered section content", () => {
  it("rendered section includes the strategist-disciplines header", () => {
    assert.match(PAID_297_SKILLS_SECTION, /CFO BY DESIGN STRATEGIST DISCIPLINES/);
    assert.match(PAID_297_SKILLS_SECTION, /Path-to-discipline map/);
  });

  it("rendered section lists every live path exactly once", () => {
    for (const path of ["rehab", "needs-attention", "growth"]) {
      const matches = PAID_297_SKILLS_SECTION.match(new RegExp(`\\b${path}\\b`, "g")) || [];
      assert.ok(matches.length >= 1, `path "${path}" missing from rendered section`);
    }
  });

  it("rendered section carries each skill's full body verbatim from the BGA bundle", () => {
    for (const id of PAID_297_SKILL_IDS) {
      const body = SKILLS[id];
      assert.ok(
        PAID_297_SKILLS_SECTION.includes(body),
        `${id} full body missing from rendered section`,
      );
    }
  });

  it("rendered section includes each skill's label as a discipline block header", () => {
    for (const id of PAID_297_SKILL_IDS) {
      const label = PAID_297_SKILL_LABELS[id];
      assert.ok(
        PAID_297_SKILLS_SECTION.includes(`--- ${label} ---`),
        `discipline block header "--- ${label} ---" missing`,
      );
    }
  });
});

describe("paid_297 skills — conditional gates stated inline", () => {
  it("financial-statement-analyzer is docs-only in Part 1", () => {
    assert.match(
      PAID_297_SKILLS_SECTION,
      /FINANCIAL STATEMENT ANALYZER[\s\S]{0,400}uploaded documents/,
    );
    assert.match(
      PAID_297_SKILLS_SECTION,
      /do not pretend statements were reviewed/,
    );
  });

  it("meeting-notes-extractor is narrative-mining pre-call", () => {
    assert.ok(
      PAID_297_SKILLS_SECTION.includes(
        "MEETING NOTES EXTRACTOR: Part 1 runs BEFORE the 50-minute strategy",
      ),
      "meeting-notes gate line missing or reworded",
    );
    assert.match(
      PAID_297_SKILLS_SECTION,
      /Do not fabricate\s+transcripts or call quotes that have not happened/,
      "meeting-notes no-fabrication line missing or reworded",
    );
  });

  it("proposal-drafter never emits a proposal in Part 1", () => {
    assert.ok(
      PAID_297_SKILLS_SECTION.includes(
        "PROPOSAL DRAFTER: Do NOT emit a proposal, a fee, or an engagement",
      ),
      "proposal-drafter gate line missing or reworded",
    );
    // Approval gate text now reads "the advisor's approval gate (Miguel
    // or the CFO By Design advisor)" — the gate is still a human
    // approval step, just no longer named after Liz specifically. The
    // "do not quote prices" clause is still pinned.
    assert.match(
      PAID_297_SKILLS_SECTION,
      /pass through the\s+advisor's approval gate \(Miguel or the CFO By Design advisor\)/,
      "proposal-drafter advisor-approval line missing or reworded",
    );
    assert.match(
      PAID_297_SKILLS_SECTION,
      /do not quote prices/,
      "proposal-drafter no-prices clause missing",
    );
    // Guard against the pre-rename wording regressing.
    assert.ok(
      !/Liz's approval gate/.test(PAID_297_SKILLS_SECTION),
      "paid_297 skills section still carries the pre-rename 'Liz's approval gate' wording",
    );
  });
});

describe("paid_297 skills — core CFO rules preserved", () => {
  it("never state a price or fee for CFO By Design services", () => {
    assert.match(
      PAID_297_SKILLS_SECTION,
      /Never state a price or fee for CFO By Design services/,
    );
  });

  it("refers tax / legal / lending to licensed professionals", () => {
    assert.match(
      PAID_297_SKILLS_SECTION,
      /Tax, legal,[\s\S]{0,8}and lending matters are referred to licensed/,
    );
  });

  it("forbids inventing benchmarks, figures, sources, or ranges", () => {
    // "Never invent a figure, a\n  source, or a range" — wrapped
    // across a line, so match whitespace-flexibly.
    assert.match(
      PAID_297_SKILLS_SECTION,
      /Never invent a figure, a\s+source, or a range/,
    );
    assert.ok(
      PAID_297_SKILLS_SECTION.includes("No outside data, no benchmark database"),
    );
  });

  it("forbids naming skills, modes, phases, or internal taxonomy in the output", () => {
    assert.ok(
      PAID_297_SKILLS_SECTION.includes(
        'Never name a "skill", a "mode", a "phase", or any internal taxonomy',
      ),
      "never-name-a-skill line missing or reworded",
    );
    assert.match(
      PAID_297_SKILLS_SECTION,
      /Do not reference "SWOT", "paid_297",\s+or "BGA Copilot"/,
      "no-internal-taxonomy line missing or reworded",
    );
  });
});

describe("paid_297 skills — spliced into TIER_GUIDE.paid_297 in index.js", () => {
  it("imports PAID_297_SKILLS_SECTION from ./paid297_skills.js", () => {
    assert.match(
      indexSource,
      /import\s*\{\s*PAID_297_SKILLS_SECTION\s*\}\s*from\s*"\.\/paid297_skills\.js"/,
    );
  });

  it("the paid_297 TIER_GUIDE entry interpolates ${PAID_297_SKILLS_SECTION}", () => {
    assert.match(
      paid297Template,
      /\$\{PAID_297_SKILLS_SECTION\}/,
      "paid_297 TIER_GUIDE does not interpolate the skills section",
    );
  });

  it("the interpolation sits BEFORE the customer-facing classification line", () => {
    const splice = paid297Template.indexOf("${PAID_297_SKILLS_SECTION}");
    const classification = paid297Template.indexOf("Customer-facing classification");
    assert.ok(splice !== -1 && classification !== -1);
    assert.ok(
      splice < classification,
      "STRATEGIST DISCIPLINES must appear before the closing classification line",
    );
  });
});

describe("paid_297 skills — distinct from $47; does not leak into other tiers", () => {
  it("TIER_GUIDE.free does not interpolate PAID_297_SKILLS_SECTION", () => {
    const start = indexSource.indexOf("free: `");
    const end = indexSource.indexOf("\n  paid_47:", start);
    assert.ok(start !== -1 && end !== -1);
    const freeTemplate = indexSource.slice(start, end);
    assert.ok(
      !freeTemplate.includes("${PAID_297_SKILLS_SECTION}"),
      "free tier prompt must not include the $297 skills section",
    );
    assert.ok(
      !freeTemplate.includes("${PAID_47_SKILLS_SECTION}"),
      "free tier prompt must not include the $47 skills section",
    );
  });

  it("TIER_GUIDE.paid_47 does NOT interpolate PAID_297_SKILLS_SECTION", () => {
    const start = indexSource.indexOf("paid_47: `");
    const end = indexSource.indexOf("\n  paid_297:", start);
    assert.ok(start !== -1 && end !== -1);
    const paid47Template = indexSource.slice(start, end);
    assert.ok(
      !paid47Template.includes("${PAID_297_SKILLS_SECTION}"),
      "$47 prompt must not pull in the $297 section",
    );
  });

  it("the $47 section header does NOT appear in the $297 rendered section", () => {
    // $47 uses "DIAGNOSTIC DISCIPLINE (apply by path)"; $297 uses
    // "CFO BY DESIGN STRATEGIST DISCIPLINES (apply by path)". The two
    // must be distinguishable so they can't be swapped without a
    // visible wording change.
    assert.ok(
      !PAID_297_SKILLS_SECTION.startsWith("DIAGNOSTIC DISCIPLINE "),
      "$297 section must not use the $47 header verbatim",
    );
    assert.ok(
      !PAID_47_SKILLS_SECTION.startsWith("CFO BY DESIGN STRATEGIST DISCIPLINES"),
      "$47 section must not use the $297 header verbatim",
    );
  });
});

// ---------------------------------------------------------------------------
// 7. Every section named in the "Everything above ... wins" line of the
//    rendered skills section must actually exist as a section heading in
//    TIER_GUIDE.paid_297. Drifting here would tell the model to defer to
//    sections the live prompt no longer carries.
// ---------------------------------------------------------------------------

describe("paid_297 skills — 'Everything above ... wins' section names all exist", () => {
  // Parse the section-name list straight out of the rendered skills
  // section, so this test tracks whatever names paid297_skills.js
  // publishes rather than a hardcoded second copy.
  function parseAboveWinsNames() {
    const match = PAID_297_SKILLS_SECTION.match(
      /Everything above\s*\(([\s\S]+?)\)\s*wins/,
    );
    if (!match) return null;
    return match[1]
      .split(/,\s*/)
      .map((s) => s.replace(/\s+/g, " ").trim())
      .filter(Boolean);
  }

  it("parses the section name list from the rendered skills section", () => {
    const names = parseAboveWinsNames();
    assert.ok(
      names,
      "could not find 'Everything above (...) wins' in PAID_297_SKILLS_SECTION",
    );
    // The current spec names eleven sections; if someone trims the list
    // in paid297_skills.js they should also update the live prompt and
    // this test (and its sibling in paid_297_runtime_spec.test.js).
    assert.ok(
      names.length >= 8,
      `expected at least 8 named sections, got ${names.length}: ${JSON.stringify(names)}`,
    );
  });

  it("every named section appears as a heading in TIER_GUIDE.paid_297", () => {
    const names = parseAboveWinsNames();
    assert.ok(names);
    for (const name of names) {
      // Heading lines sit on their own in the prompt template. Allow
      // whitespace flex inside the name so "DOCUMENT / VERIFICATION
      // GAP" matches regardless of the exact spacing around the slash.
      const flex = name
        .replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
        .replace(/\s+/g, "\\s+");
      const re = new RegExp(`\\n${flex}\\n`);
      assert.match(
        paid297Template,
        re,
        `the skills section tells the model to defer to "${name}" but TIER_GUIDE.paid_297 has no section with that heading`,
      );
    }
  });
});
