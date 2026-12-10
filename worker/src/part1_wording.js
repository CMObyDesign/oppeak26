// Part 1 wording guard: the $297 report the client receives automatically.
//
// Two rules, applied to the client-facing fields only (never the strategist brief):
//   1. Filing status. Unless the owner's own answers say returns were not filed,
//      the report must not say they were. "unfiled or unpaid" becomes "unpaid", and
//      any other sentence that claims returns are unfiled is dropped.
//   2. Owner figures. An owner's number is what they told us, not a checked fact.
//      In a sentence that carries a figure, "is real" / "is verified" / "is confirmed"
//      (and the "are" forms) become "is what you reported" / "are what you reported".
//
// The prompt carries the same rules (TIER_GUIDE.paid_297); this guard is the backstop.

const OWNER_SAYS_UNFILED = /\b(unfiled|not (?:yet )?filed|haven'?t (?:yet )?filed|have not (?:yet )?filed|didn'?t file|did not file|never filed|not filing|behind on (?:my |our )?(?:tax )?filings?)\b/i;

const PAIR = /\b(unfiled|unpaid)\s*(?:\/|or|and\/or)\s*(unfiled|unpaid)\b/gi;
const UNFILED_CLAIM = /\b(unfiled|not (?:yet )?(?:been )?filed)\b/i;
const FIGURE = /[$%]|\b\d/;
const VERIFIED = /\b(is|are)\s+(?:(?:fully|actually|genuinely)\s+)?(real|verified|confirmed)\b/gi;

function ownerSaysUnfiled(answers) {
  return (answers || []).some((a) => OWNER_SAYS_UNFILED.test(String((a && a.answer) || "")));
}

function keepCase(sample, word) {
  return sample[0] === sample[0].toUpperCase() ? word[0].toUpperCase() + word.slice(1) : word;
}

// Split into sentences, keeping the end punctuation and following space with each.
// A sentence ends at . ! or ? followed by whitespace or the end of the text, so a
// decimal like "$1.2M" never splits a sentence.
function sentences(text) {
  const out = [];
  const end = /[.!?]+["')\]]*(?:\s+|$)/g;
  let last = 0;
  let m;
  while ((m = end.exec(text)) !== null) {
    out.push(text.slice(last, m.index + m[0].length));
    last = m.index + m[0].length;
    if (last >= text.length) break;
  }
  if (last < text.length) out.push(text.slice(last));
  return out.length ? out : [text];
}

function fixFiling(text) {
  let out = text.replace(PAIR, (m, a, b) => (a.toLowerCase() === b.toLowerCase() ? m : keepCase(m, "unpaid")));
  if (!UNFILED_CLAIM.test(out)) return out;
  const kept = sentences(out).filter((s) => !UNFILED_CLAIM.test(s));
  out = kept.join("").trim();
  return out;
}

// Words that make a verification a condition ("if your $870K is verified, ...").
// A conditional is a requirement, not a claim, so it stays as written.
const CONDITIONAL = /\b(if|once|until|unless|when|whether|after|before)\b/i;

function fixVerified(text) {
  return sentences(text)
    .map((s) => {
      if (!FIGURE.test(s)) return s;
      return s.replace(VERIFIED, (m, verb, _word, offset) =>
        CONDITIONAL.test(s.slice(0, offset)) ? m : `${verb} what you reported`);
    })
    .join("");
}

function guardText(text, opts) {
  if (typeof text !== "string" || !text) return text;
  let out = text;
  if (!opts.ownerSaysUnfiled) out = fixFiling(out);
  out = fixVerified(out);
  return out;
}

// Client-facing fields of a Solomon report. strategistBrief is internal and left alone.
const TOP_FIELDS = ["headline", "opener", "context", "nextStepHeadline", "nextStepBody"];
const LIST_FIELDS = { gaps: ["title", "impact"], opportunities: ["title", "desc", "impact"] };
const OBJECT_FIELDS = {
  strength: ["title", "desc"],
  contextualInsight: ["title", "body"],
  oneMove: ["title", "desc"],
  theGap: ["question", "known", "unknown", "whyItMatters", "whatPaidWillInvestigate"],
};

export function guardPart1Wording(agent, answers) {
  if (!agent || typeof agent !== "object") return agent;
  const opts = { ownerSaysUnfiled: ownerSaysUnfiled(answers) };
  for (const k of TOP_FIELDS) if (typeof agent[k] === "string") agent[k] = guardText(agent[k], opts);
  for (const [k, keys] of Object.entries(LIST_FIELDS)) {
    if (!Array.isArray(agent[k])) continue;
    for (const item of agent[k]) {
      if (!item || typeof item !== "object") continue;
      for (const f of keys) if (typeof item[f] === "string") item[f] = guardText(item[f], opts);
    }
  }
  for (const [k, keys] of Object.entries(OBJECT_FIELDS)) {
    const obj = agent[k];
    if (!obj || typeof obj !== "object") continue;
    for (const f of keys) if (typeof obj[f] === "string") obj[f] = guardText(obj[f], opts);
  }
  return agent;
}

export const _internals = { ownerSaysUnfiled, guardText };
