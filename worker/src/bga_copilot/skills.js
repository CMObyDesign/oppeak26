// Solomon's CFO skills in the BGA (Liz, Dec 4: "built for the BGA and the $47 tier, wire them"). The skill texts are
// bundled from /skills/*/SKILL.md (scripts/bundle-skills.mjs). Each BGA step gets the skills that fit it:
//   document reading      financial-statement-analyzer
//   the base (facts)      financial-statement-analyzer, tax-resolution-intake
//   the roadmap           financial-statement-analyzer, cash-flow-forecaster, debt-restructure-analyzer,
//                         tax-resolution-intake, industry-benchmarker
//   call notes            meeting-notes-extractor
// proposal-drafter waits for a proposal step (it needs the advisor's approval gate and no prices).
import { SKILLS } from "./skills_bundle.js";

export const BGA_STEP_SKILLS = {
  read_doc: ["financial-statement-analyzer"],
  base: ["financial-statement-analyzer", "tax-resolution-intake"],
  roadmap: ["financial-statement-analyzer", "cash-flow-forecaster", "debt-restructure-analyzer", "tax-resolution-intake", "industry-benchmarker"],
  call_notes: ["meeting-notes-extractor"],
};

/** The skills for one BGA step, framed so the step's own rules and reply format always win. */
export function skillsFor(step) {
  const names = BGA_STEP_SKILLS[step] ?? [];
  if (!names.length) return "";
  const body = names.map((n) => `### Skill: ${n}\n${SKILLS[n]}`).join("\n\n");
  return `
CFO BY DESIGN SKILLS FOR THIS STEP
These are CFO by Design's working methods. Use them for what to look for, how to judge it and what to flag, at full
Business Growth Analysis depth. Everything above wins when they conflict:
- Reply ONLY in the format asked for above. Never use a skill's own output format, tables, emoji or confidence tags.
- You have no benchmark database, no outside data and no files beyond what is in this request. A benchmark, rate or
  threshold may be used only when this case's documents, notes or confirmed facts state it, named as such;
  otherwise say no benchmark is on file. Never invent a figure, a source or a range.
- Skip any step that needs a tool, a file or a conversation you don't have. Where a skill says to ask the client,
  turn it into a question only if this step has a place for questions.
- Never state a price or fee for CFO by Design services. Tax, legal and lending matters are referred to licensed
  professionals (EA, CPA, tax attorney, lender), never resolved here.
- These are internal methods: never name a skill, a "mode" or a "phase" in what you write.

${body}`;
}
