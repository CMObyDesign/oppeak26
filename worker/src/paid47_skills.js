// $47 Full Diagnostic CFO skill wiring.
//
// Imports the auto-generated bundle (source of truth: each
// skills/<id>/SKILL.md "## Diagnose" section) and renders the
// DIAGNOSTIC DISCIPLINE section that gets spliced into
// TIER_GUIDE.paid_47 in worker/src/index.js.
//
// This module is deliberately small and pure so tests can import it
// in isolation (the full Worker module has fetch handlers that don't
// run in Node). The paid_47_skill_bundle_sync.test.js test verifies
// that the committed bundle matches what the generator would produce
// today; the paid_47_skills_wiring.test.js test verifies that the
// rendered section applies the correct path-to-skills mapping and
// that non-$47 skills (proposal-drafter, meeting-notes-extractor) are
// absent.

import {
  PAID_47_SKILL_IDS,
  PAID_47_SKILL_LABELS,
  PAID_47_PATH_SKILL_MAP,
  PAID_47_SKILL_DIAGNOSE,
} from "./generated/skill_bundle.js";

export function buildPaid47SkillsSection() {
  const pathLines = Object.entries(PAID_47_PATH_SKILL_MAP)
    .map(([path, ids]) => `- ${path.padEnd(16)} → ${ids.join(", ")}`)
    .join("\n");

  const disciplineBlocks = PAID_47_SKILL_IDS.map((id) => {
    const label = PAID_47_SKILL_LABELS[id];
    const body = PAID_47_SKILL_DIAGNOSE[id];
    return `--- ${label} ---\n${body}`;
  }).join("\n\n");

  return `DIAGNOSTIC DISCIPLINE (apply by path)

The Full Diagnostic applies the following senior-CFO disciplines on
top of the rules above. Apply ONLY the disciplines whose path-map
includes the path you emit. Each discipline guides what to look for
and what NOT to claim at $47 depth. None of them replaces the output
contract above — gaps[], connections[], questionsToClarify[],
decisionOrder[], and coverage{} still govern WHAT you emit.

Path-to-discipline map:
${pathLines}

The Financial Statements (Documents Only) discipline applies on every
path, but ONLY when the intake supplied uploaded documents and
financialSnapshot[] carries at least one entry with sourceType
"deterministic_fact" drawn from a statement. If no documents were
uploaded, skip it; do not pretend statements were reviewed.

Do not name these disciplines in customer-facing prose. Do not
reference "skills," "SWOT," "paid_47," or any internal taxonomy in the
output. The disciplines inform HOW you diagnose; the output contract
above governs WHAT you emit.

${disciplineBlocks}`;
}

export const PAID_47_SKILLS_SECTION = buildPaid47SkillsSection();

export {
  PAID_47_SKILL_IDS,
  PAID_47_SKILL_LABELS,
  PAID_47_PATH_SKILL_MAP,
  PAID_47_SKILL_DIAGNOSE,
};
