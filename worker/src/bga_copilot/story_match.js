// BGA Copilot — story match ("We've seen this before"), business-online v2 spec step 4, meaning A.
//
// CFO by Design's own case studies (worker/data/case_studies.json) go into the roadmap call, and Solomon
// says which ones this client matches, by each story's "Spot this" line. Same call as the roadmap, so no
// search and no extra Claude call.
//
// Advisor side only. A story is a pattern, never evidence: it is not a source for a finding and never
// reaches the client view. "No match" is a normal answer. Drafts (approved: false) are matched too and
// carry approved: false so the portal labels them "Draft, waiting on Miguel" (Liz, Dec 8, 2026).

import storiesJson from "../../data/case_studies.json" with { type: "json" };

const str = (v, n) => (typeof v === "string" ? v.trim().slice(0, n) : "");
export const MAX_MATCHES = 3;

export const STORIES = (Array.isArray(storiesJson?.stories) ? storiesJson.stories : [])
  .map((s) => ({
    id: str(s?.id, 60),
    title: str(s?.title, 160),
    situation: str(s?.situation, 600),
    did: (Array.isArray(s?.did) ? s.did : []).map((d) => str(d, 200)).filter(Boolean).slice(0, 5),
    result: str(s?.result, 200),
    spot: str(s?.spot, 200),
    service_id: str(s?.service_id, 60),
    approved: s?.approved === true,
  }))
  .filter((s) => s.id && s.title && s.spot);

/** The stories as the roadmap call sees them. */
export function storiesBlock(stories = STORIES) {
  const L = ["\nOUR STORIES (CFO by Design's past clients; patterns to match, never a source):"];
  if (!stories.length) L.push("(none)");
  for (const s of stories) {
    L.push(`- ${s.id}: ${s.title}. ${s.situation}`);
    L.push(`    Spot this: ${s.spot}`);
    L.push(`    What we did: ${s.did.join(" ")} Result: ${s.result}.`);
  }
  return L.join("\n");
}

/**
 * Keeps only real matches: a known story, a reason, and a source the roadmap accepts (the client's side,
 * not the story's). A reason with a figure no source supports is dropped. The story's own wording comes
 * from the bundle, never from the model.
 */
export function parseSeenBefore(raw, { okSource, fits, clean, stories = STORIES }) {
  const out = [];
  const seen = new Set();
  for (const m of Array.isArray(raw) ? raw : []) {
    const story = stories.find((s) => s.id === str(m?.story_id, 60));
    if (!story || seen.has(story.id)) continue;
    const why = clean(m?.why, 400);
    const source = okSource(m?.source);
    if (!why || !source || !fits(why)) continue;
    seen.add(story.id);
    // Redacted like a finding's source: a file name can carry an SSN or account number.
    out.push({ story_id: story.id, title: story.title, spot: story.spot, did: story.did, result: story.result, service_id: story.service_id, approved: story.approved, why, source: clean(source, 300) });
    if (out.length >= MAX_MATCHES) break;
  }
  return out;
}
