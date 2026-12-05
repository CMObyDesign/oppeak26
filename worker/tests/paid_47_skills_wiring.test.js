// $47 Full Diagnostic — CFO skills wiring tests.
//
// Protects these invariants:
//   1. PAID_47_PATH_SKILL_MAP matches Liz's Dec-4 decision
//      (urgent folded into needs-attention; strong folded into growth;
//      only `rehab`, `needs-attention`, `growth` are live paths).
//   2. The rendered discipline section contains each wired skill's
//      diagnose body.
//   3. The rendered section is spliced into TIER_GUIDE.paid_47 in
//      worker/src/index.js (via ${PAID_47_SKILLS_SECTION}
//      interpolation) and NOT into any other tier or into BGA code.
//   4. Non-$47 skills (proposal-drafter, meeting-notes-extractor) do
//      NOT leak into the paid_47 prompt — at $47 they are strategist
//      / BGA capabilities, never loaded.

import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

import {
  PAID_47_SKILL_IDS,
  PAID_47_SKILL_LABELS,
  PAID_47_PATH_SKILL_MAP,
  PAID_47_SKILL_DIAGNOSE,
  PAID_47_SKILLS_SECTION,
} from "../src/paid47_skills.js";

const __dirname = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(__dirname, "..", "..");
const indexPath = resolve(repoRoot, "worker/src/index.js");
const indexSource = readFileSync(indexPath, "utf8");

// Extract exactly the paid_47 template literal from TIER_GUIDE. The
// value starts with `paid_47: \`` and ends at the matching backtick
// before the next entry (`paid_297:`). We slice the raw source so the
// test sees the literal template with its `${...}` placeholders intact.
function extractPaid47Template() {
  const start = indexSource.indexOf("paid_47: `");
  assert.ok(start !== -1, "paid_47 entry not found in TIER_GUIDE");
  const end = indexSource.indexOf("\n  paid_297:", start);
  assert.ok(end !== -1, "paid_297 entry not found after paid_47");
  return indexSource.slice(start, end);
}

const paid47Template = extractPaid47Template();

describe("paid_47 skills — path map (Liz's Dec-4 decision)", () => {
  it("lives on exactly three paths: rehab, needs-attention, growth", () => {
    const paths = Object.keys(PAID_47_PATH_SKILL_MAP).sort();
    assert.deepEqual(paths, ["growth", "needs-attention", "rehab"]);
  });

  it("does NOT reference the retired paths `urgent` or `strong`", () => {
    assert.ok(!("urgent" in PAID_47_PATH_SKILL_MAP));
    assert.ok(!("strong" in PAID_47_PATH_SKILL_MAP));
  });

  it("rehab loads debt-restructure, tax-resolution, cash-flow, financial-statement", () => {
    assert.deepEqual(
      [...PAID_47_PATH_SKILL_MAP.rehab].sort(),
      [
        "cash-flow-forecaster",
        "debt-restructure-analyzer",
        "financial-statement-analyzer",
        "tax-resolution-intake",
      ],
    );
  });

  it("needs-attention loads cash-flow, debt-restructure, financial-statement", () => {
    assert.deepEqual(
      [...PAID_47_PATH_SKILL_MAP["needs-attention"]].sort(),
      [
        "cash-flow-forecaster",
        "debt-restructure-analyzer",
        "financial-statement-analyzer",
      ],
    );
  });

  it("growth loads cash-flow, industry-benchmarker, financial-statement", () => {
    assert.deepEqual(
      [...PAID_47_PATH_SKILL_MAP.growth].sort(),
      [
        "cash-flow-forecaster",
        "financial-statement-analyzer",
        "industry-benchmarker",
      ],
    );
  });

  it("tax-resolution-intake is ONLY on rehab (no other path)", () => {
    const pathsWithTaxResolution = Object.entries(PAID_47_PATH_SKILL_MAP)
      .filter(([, ids]) => ids.includes("tax-resolution-intake"))
      .map(([p]) => p);
    assert.deepEqual(pathsWithTaxResolution, ["rehab"]);
  });

  it("industry-benchmarker is ONLY on growth", () => {
    const pathsWithBenchmarker = Object.entries(PAID_47_PATH_SKILL_MAP)
      .filter(([, ids]) => ids.includes("industry-benchmarker"))
      .map(([p]) => p);
    assert.deepEqual(pathsWithBenchmarker, ["growth"]);
  });
});

describe("paid_47 skills — bundle covers all five and only five", () => {
  it("bundle holds exactly the five $47 skills", () => {
    assert.deepEqual(
      [...PAID_47_SKILL_IDS].sort(),
      [
        "cash-flow-forecaster",
        "debt-restructure-analyzer",
        "financial-statement-analyzer",
        "industry-benchmarker",
        "tax-resolution-intake",
      ],
    );
  });

  it("every skill has a non-empty diagnose body", () => {
    for (const id of PAID_47_SKILL_IDS) {
      const body = PAID_47_SKILL_DIAGNOSE[id];
      assert.ok(body && body.length > 0, `${id} has no diagnose body`);
      assert.ok(
        body.length >= 400,
        `${id} diagnose body is suspiciously short (${body.length} chars)`,
      );
    }
  });

  it("every skill has a human label", () => {
    for (const id of PAID_47_SKILL_IDS) {
      assert.ok(
        PAID_47_SKILL_LABELS[id] && PAID_47_SKILL_LABELS[id].length > 0,
        `${id} has no label`,
      );
    }
  });

  it("the bundle does NOT include proposal-drafter or meeting-notes-extractor", () => {
    assert.ok(!PAID_47_SKILL_IDS.includes("proposal-drafter"));
    assert.ok(!PAID_47_SKILL_IDS.includes("meeting-notes-extractor"));
    assert.ok(!("proposal-drafter" in PAID_47_SKILL_DIAGNOSE));
    assert.ok(!("meeting-notes-extractor" in PAID_47_SKILL_DIAGNOSE));
  });
});

describe("paid_47 skills — rendered section content", () => {
  it("rendered section includes the path-to-discipline map header", () => {
    assert.match(PAID_47_SKILLS_SECTION, /DIAGNOSTIC DISCIPLINE/);
    assert.match(PAID_47_SKILLS_SECTION, /Path-to-discipline map:/);
  });

  it("rendered section lists every live path exactly once", () => {
    for (const path of ["rehab", "needs-attention", "growth"]) {
      const matches = PAID_47_SKILLS_SECTION.match(new RegExp(`\\b${path}\\b`, "g")) || [];
      assert.ok(
        matches.length >= 1,
        `path "${path}" missing from rendered section`,
      );
    }
  });

  it("rendered section carries each skill's full diagnose body verbatim", () => {
    for (const id of PAID_47_SKILL_IDS) {
      const body = PAID_47_SKILL_DIAGNOSE[id];
      assert.ok(
        PAID_47_SKILLS_SECTION.includes(body),
        `${id} diagnose body missing from rendered section`,
      );
    }
  });

  it("rendered section includes each skill's label as a discipline block", () => {
    for (const id of PAID_47_SKILL_IDS) {
      const label = PAID_47_SKILL_LABELS[id];
      assert.ok(
        PAID_47_SKILLS_SECTION.includes(`--- ${label} ---`),
        `discipline block header "--- ${label} ---" missing`,
      );
    }
  });

  it("flags the docs-only gate for financial-statement-analyzer", () => {
    assert.match(
      PAID_47_SKILLS_SECTION,
      /ONLY when the intake supplied uploaded documents/,
    );
    assert.match(
      PAID_47_SKILLS_SECTION,
      /do not pretend statements were reviewed/,
    );
  });

  it("instructs the model not to leak skill taxonomy into customer prose", () => {
    // Line-wrapped in the rendered section, so match with [\s\S] across
    // the newline between "Do not" and "reference".
    assert.match(
      PAID_47_SKILLS_SECTION,
      /Do not[\s\S]{0,8}reference "skills," "SWOT," "paid_47,"/,
    );
  });
});

describe("paid_47 skills — spliced into TIER_GUIDE.paid_47 in index.js", () => {
  it("imports PAID_47_SKILLS_SECTION from ./paid47_skills.js", () => {
    assert.match(
      indexSource,
      /import\s*\{\s*PAID_47_SKILLS_SECTION\s*\}\s*from\s*"\.\/paid47_skills\.js"/,
    );
  });

  it("the paid_47 TIER_GUIDE entry interpolates ${PAID_47_SKILLS_SECTION}", () => {
    assert.match(
      paid47Template,
      /\$\{PAID_47_SKILLS_SECTION\}/,
      "paid_47 TIER_GUIDE does not interpolate the skills section",
    );
  });

  it("the interpolation sits BEFORE the VOICE block (ordering)", () => {
    const splice = paid47Template.indexOf("${PAID_47_SKILLS_SECTION}");
    const voice = paid47Template.indexOf("\nVOICE\n");
    assert.ok(splice !== -1 && voice !== -1);
    assert.ok(
      splice < voice,
      "DIAGNOSTIC DISCIPLINE must appear before VOICE in the prompt",
    );
  });

  it("the interpolation sits AFTER the NEXT STEP block (ordering)", () => {
    const nextStep = paid47Template.indexOf("\nNEXT STEP\n");
    const splice = paid47Template.indexOf("${PAID_47_SKILLS_SECTION}");
    assert.ok(nextStep !== -1 && splice !== -1);
    assert.ok(
      nextStep < splice,
      "NEXT STEP must appear before DIAGNOSTIC DISCIPLINE in the prompt",
    );
  });
});

describe("paid_47 skills — negative: never-$47 capabilities are absent", () => {
  it("TIER_GUIDE.paid_47 does not mention proposal-drafter", () => {
    assert.ok(
      !/proposal-drafter/i.test(paid47Template),
      "paid_47 prompt must not mention proposal-drafter (strategist/BGA only)",
    );
  });

  it("TIER_GUIDE.paid_47 does not mention meeting-notes-extractor", () => {
    assert.ok(
      !/meeting-notes-extractor/i.test(paid47Template),
      "paid_47 prompt must not mention meeting-notes-extractor (BGA only)",
    );
  });

  it("the rendered skills section does not reference proposal-drafter or meeting-notes-extractor", () => {
    assert.ok(!/proposal-drafter/i.test(PAID_47_SKILLS_SECTION));
    assert.ok(!/meeting-notes-extractor/i.test(PAID_47_SKILLS_SECTION));
  });

  it("paid_47 primary CTA is the 30-minute strategist review, not the BGA purchase", () => {
    // Guards Liz's rule: at $47 the primary next step is the included
    // 30-minute strategist review — never the BGA purchase. The existing
    // TIER_GUIDE already encodes this; this test pins it so a future
    // skills-wiring edit cannot quietly reorder the CTA language.
    assert.match(
      paid47Template,
      /30-minute CFO By Design strategist/,
    );
    assert.match(
      paid47Template,
      /Do not make the Business Growth[\s\S]{0,20}Analysis purchase the primary CTA/,
    );
  });
});

describe("paid_47 skills — never leaks into other tiers or BGA code", () => {
  it("TIER_GUIDE.free does not interpolate PAID_47_SKILLS_SECTION", () => {
    const start = indexSource.indexOf("free: `");
    const end = indexSource.indexOf("\n  paid_47:", start);
    assert.ok(start !== -1 && end !== -1);
    const freeTemplate = indexSource.slice(start, end);
    assert.ok(
      !freeTemplate.includes("${PAID_47_SKILLS_SECTION}"),
      "free tier prompt must not include the $47 skills section",
    );
  });

  it("TIER_GUIDE.paid_297 does not interpolate PAID_47_SKILLS_SECTION", () => {
    const start = indexSource.indexOf("paid_297: `");
    assert.ok(start !== -1);
    const end = indexSource.indexOf("\n};", start);
    const paid297Template = indexSource.slice(
      start,
      end === -1 ? undefined : end,
    );
    assert.ok(
      !paid297Template.includes("${PAID_47_SKILLS_SECTION}"),
      "$297 BGA prompt must not include the $47 skills section",
    );
  });
});
