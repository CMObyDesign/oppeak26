// $297 Business Growth Analysis (BGA) Part 1 — CFO skill wiring.
//
// At BGA Part 1 depth, Solomon gets the FULL SKILL.md body for each
// of the seven CFO skills — not just the "## Diagnose" summary that
// $47 uses. The bundle is already produced by
// worker/scripts/bundle-skills.mjs (added in PR #206 for the BGA
// copilot workflow) and lives at
// worker/src/bga_copilot/skills_bundle.js. We reuse it rather than
// duplicating the pipeline.
//
// This module renders a DIAGNOSTIC + PLANNING DISCIPLINE section that
// gets spliced into TIER_GUIDE.paid_297 in worker/src/index.js. The
// path-to-skills map says which disciplines to apply on each path;
// the model picks the path and applies the matching disciplines.
//
// Conditional gates stated inline (tier policy):
//   - financial-statement-analyzer: apply only when uploaded documents
//     are present in the intake (sourceType "deterministic_fact").
//   - meeting-notes-extractor: apply only when the owner's narrative
//     carries verbatim quotes or a transcript-like block; Part 1 runs
//     pre-call, so the skill mostly captures opener-grade language.
//   - proposal-drafter: do NOT emit a proposal in Part 1. Its
//     discipline informs scope-shape awareness only; the CFO By Design
//     advisor (Miguel or another advisor) drafts and approves proposals
//     post-call.
//
// The paid_47 wiring stays in worker/src/paid47_skills.js and uses the
// smaller $47-specific bundle. The two are deliberately separate:
// $47 loads only 5 skills at diagnose depth; $297 loads all 7 at full
// strategist depth.

import { SKILLS } from "./bga_copilot/skills_bundle.js";

// All 7 CFO skills apply at $297 BGA Part 1 depth. Ordered for
// stable prompt emission.
export const PAID_297_SKILL_IDS = [
  "financial-statement-analyzer",
  "cash-flow-forecaster",
  "debt-restructure-analyzer",
  "tax-resolution-intake",
  "industry-benchmarker",
  "meeting-notes-extractor",
  "proposal-drafter",
];

// Human labels used in the prompt section headers.
export const PAID_297_SKILL_LABELS = {
  "financial-statement-analyzer": "FINANCIAL STATEMENT ANALYZER",
  "cash-flow-forecaster": "CASH FLOW FORECASTER",
  "debt-restructure-analyzer": "DEBT RESTRUCTURE ANALYZER",
  "tax-resolution-intake": "TAX RESOLUTION INTAKE",
  "industry-benchmarker": "INDUSTRY BENCHMARKER",
  "meeting-notes-extractor": "MEETING NOTES EXTRACTOR",
  "proposal-drafter": "PROPOSAL DRAFTER",
};

// Path-to-skills map. At $297 all 7 skills are available on every
// path; the discipline gates (above) say when each one actually
// fires. We still emit the map so the model has an explicit priority
// hint: the skills at the FRONT of each path's list are the ones that
// most often shape that path's roadmap.
export const PAID_297_PATH_SKILL_MAP = {
  rehab: [
    "debt-restructure-analyzer",
    "tax-resolution-intake",
    "cash-flow-forecaster",
    "financial-statement-analyzer",
    "industry-benchmarker",
    "meeting-notes-extractor",
    "proposal-drafter",
  ],
  "needs-attention": [
    "cash-flow-forecaster",
    "debt-restructure-analyzer",
    "financial-statement-analyzer",
    "industry-benchmarker",
    "tax-resolution-intake",
    "meeting-notes-extractor",
    "proposal-drafter",
  ],
  growth: [
    "cash-flow-forecaster",
    "industry-benchmarker",
    "financial-statement-analyzer",
    "debt-restructure-analyzer",
    "tax-resolution-intake",
    "meeting-notes-extractor",
    "proposal-drafter",
  ],
};

export function buildPaid297SkillsSection() {
  const pathLines = Object.entries(PAID_297_PATH_SKILL_MAP)
    .map(([path, ids]) => `- ${path.padEnd(16)} → ${ids.join(", ")}`)
    .join("\n");

  const disciplineBlocks = PAID_297_SKILL_IDS.map((id) => {
    const label = PAID_297_SKILL_LABELS[id];
    const body = SKILLS[id];
    if (!body) {
      throw new Error(
        `paid297_skills: SKILLS["${id}"] missing. ` +
          `Run \`npm run skills:bundle\` to regenerate the BGA bundle.`,
      );
    }
    return `--- ${label} ---\n${body}`;
  }).join("\n\n");

  return `CFO BY DESIGN STRATEGIST DISCIPLINES (apply by path)

At $297 BGA Part 1 depth Solomon applies CFO By Design's full working
disciplines — not the $47 summary. These disciplines guide WHAT to
look for, WHICH interactions to name, and HOW to size the questions
the strategist session must answer. Everything above (PURPOSE, VALUE
STANDARD, PART 1 SHOULD INCLUDE, CURRENT PICTURE, STRENGTHS, PRIORITY
HYPOTHESES, GROWTH AND SUPPORTABILITY, DOCUMENT / VERIFICATION GAP,
CALL FOCUS, PART 1 BOUNDARY, NEXT STEP) wins when a discipline below
conflicts with it.

Path-to-discipline map (priority order within the path):
${pathLines}

Conditional gates (apply only when the condition holds):
- FINANCIAL STATEMENT ANALYZER: apply only when uploaded documents
  are present and financialSnapshot[] carries entries with sourceType
  "deterministic_fact" drawn from a statement. If no documents were
  uploaded, use its framework to say what the team still needs to
  verify — do not pretend statements were reviewed.
- MEETING NOTES EXTRACTOR: Part 1 runs BEFORE the 50-minute strategy
  session, so apply this skill to mine the owner's narrative for
  opener-grade language and CFO-side flags. Do not fabricate
  transcripts or call quotes that have not happened.
- PROPOSAL DRAFTER: Do NOT emit a proposal, a fee, or an engagement
  letter in Part 1. CFO By Design proposals pass through the
  advisor's approval gate (Miguel or the CFO By Design advisor)
  and do not quote prices. Use the Proposal Drafter discipline only
  to shape scope-of-work awareness — what a future retainer might
  cover vs. what sits outside CFO By Design.

Across every discipline, keep these CFO By Design rules — they win
over any phrasing from a skill body:
- Reply ONLY in the format asked for above. Never use a skill's own
  output format, tables, emoji, confidence tags, or section headings
  inside the customer-facing report.
- No outside data, no benchmark database, no files beyond this
  request. A benchmark, rate, or threshold may be used ONLY when the
  intake / documents / confirmed facts state it, named as such;
  otherwise say no benchmark is on file. Never invent a figure, a
  source, or a range.
- Never state a price or fee for CFO By Design services. Tax, legal,
  and lending matters are referred to licensed professionals (EA,
  CPA, tax attorney, lender), never resolved here.
- Never name a "skill", a "mode", a "phase", or any internal taxonomy
  in the customer-facing report. Do not reference "SWOT", "paid_297",
  or "BGA Copilot" in the output.
- Skip any step a skill names that requires a tool, a file, or a
  conversation Solomon does not have. Where a skill says to ask the
  client, turn it into a specific question only if the output
  contract above has a place for questions.

${disciplineBlocks}`;
}

export const PAID_297_SKILLS_SECTION = buildPaid297SkillsSection();
