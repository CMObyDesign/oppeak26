// BGA Copilot — team lessons (Liz, Dec 16, 2026: "teaching Solomon strategies, identified gaps, and how to
// support the team").
//
// When an advisor adds an action by hand in the CFO Portal and notes what Solomon missed ("Added by hand ·
// gap for Solomon"), the team writes the pattern up here (worker/data/team_lessons.json), with no client
// names. Each lesson goes into the roadmap call: when this case shows its "Spot this" pattern, Solomon writes
// the team's step as an action, owned by the person on the team who usually does it, and tags it lesson_id.
//
// Advisor side only. A lesson is a method, never evidence: the action still needs this case's own number,
// start and target, and a lesson is never a source for a finding or a word in the client view. Drafts
// (approved: false) are used and come back marked as drafts, like the stories.

import lessonsJson from "../../data/team_lessons.json" with { type: "json" };
import { OWNERS, VITAL_SIGNS } from "./roadmap_enums.js";

const str = (v, n) => (typeof v === "string" ? v.trim().slice(0, n) : "");
export const MAX_LESSONS_USED = 5;

/** Complete, known-shape lessons only; the first of any repeated id wins. */
export function cleanLessons(raw) {
  const seen = new Set();
  const out = [];
  for (const l of Array.isArray(raw) ? raw : []) {
    const item = {
      id: str(l?.id, 60),
      gap: str(l?.gap, 300),
      spot: str(l?.spot, 200),
      strategy: str(l?.strategy, 300),
      owner: OWNERS.includes(l?.owner) ? l.owner : "",
      vital_sign: VITAL_SIGNS.includes(l?.vital_sign) ? l.vital_sign : "",
      approved: l?.approved === true,
    };
    if (!item.id || !item.gap || !item.spot || !item.strategy || !item.owner || !item.vital_sign || seen.has(item.id)) continue;
    seen.add(item.id);
    out.push(item);
  }
  return out;
}

export const LESSONS = cleanLessons(lessonsJson?.lessons);

/** The lessons as the roadmap call sees them. */
export function lessonsBlock(lessons = LESSONS) {
  const L = ["\nTEAM LESSONS (gaps advisors filled by hand on past plans; methods to apply, never a source):"];
  if (!lessons.length) L.push("(none yet)");
  for (const l of lessons) {
    L.push(`- ${l.id} (${l.vital_sign}): missed before: ${l.gap}`);
    L.push(`    Spot this: ${l.spot}`);
    L.push(`    Team step: ${l.strategy} (owner: ${l.owner})`);
  }
  return L.join("\n");
}

/**
 * Keeps a lesson_id only when it names a known lesson, and at most MAX_LESSONS_USED lessons per plan.
 * Mutates each action's lesson_id to "" or the known id; returns the lessons used, wording from the file.
 */
export function applyLessonIds(actions, raw, lessons = LESSONS) {
  const used = new Map();
  for (const a of actions) {
    const id = str(raw.get(a) ?? "", 60);
    const lesson = lessons.find((l) => l.id === id);
    if (!lesson || (!used.has(id) && used.size >= MAX_LESSONS_USED)) {
      a.lesson_id = "";
      continue;
    }
    a.lesson_id = id;
    if (!used.has(id)) used.set(id, { lesson_id: id, gap: lesson.gap, approved: lesson.approved, actions: [] });
    used.get(id).actions.push(a.id);
  }
  return [...used.values()];
}
