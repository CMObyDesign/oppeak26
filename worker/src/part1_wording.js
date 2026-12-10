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

const OWNER_SAYS_UNFILED = /\b(unfiled|not (?:yet )?(?:been )?filed|(?:hasn|haven|wasn|weren)'?t (?:yet )?(?:been )?filed|haven'?t (?:yet )?filed|have not (?:yet )?filed|didn'?t file|did not file|never filed|not filing|behind on (?:my |our )?(?:tax )?filings?)\b/i;

const PAIR = /\b(unfiled|unpaid)\s*(?:\/|or|and\/or)\s*(unfiled|unpaid)\b/gi;
const UNFILED_CLAIM = /\b(unfiled|not (?:yet )?(?:been )?filed)\b/i;
const FIGURE = /[$%]|\b\d/;
// "is real" / "is verified" / "is confirmed" used as a verdict: the word ends the clause
// (punctuation, end, or a joining word). "is real estate" is a description and stays.
const VERIFIED = /\b(is|are)\s+(?:(?:fully|actually|genuinely)\s+)?(real|verified|confirmed)\b(?=\s*(?:[,.;:!?)\u2014-]|$)|\s+(?:and|but|so|because|as|yet|though|although)\b)/gi;

// The owner admits unfiled tax returns only in a sentence that says so, is about taxes
// (the sentence or its question), and is not a denial ("no unfiled returns").
function ownerSaysUnfiled(answers) {
  return (answers || []).some((a) => {
    const question = String((a && a.question) || "");
    return sentences(String((a && a.answer) || "")).some((s) =>
      OWNER_SAYS_UNFILED.test(s)
      && (TAX_CONTEXT.test(s) || TAX_CONTEXT.test(question))
      && !DENIAL.test(s)
      && !/\b(no|none|nothing|never|zero)\b[^.]*\b(not (?:yet )?filed|unfiled)\b/i.test(s));
  });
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

// A question, a doubt or a request to check is not a claim, so it stays. The doubt
// must come before the filing words ("verify whether any returns are unfiled");
// "your unfiled returns block any financing, so check your options" is still a claim.
const DOUBT = /\b(verify|confirm|check|find out|determine|whether|if|may|might|could|unclear|unknown|possibly|any)\b/i;
function isQuestionOrDoubt(s) {
  if (/\?\s*$/.test(s)) return true;
  const at = s.search(UNFILED_CLAIM);
  return at > 0 && DOUBT.test(s.slice(0, at));
}
// Only tax filings are in scope ("your trademark application has not been filed" stays).
const TAX_CONTEXT = /\b(tax|taxes|returns?|irs|1040|1065|1120s?|schedule c)\b/i;
// "There are no unfiled returns" denies the claim; it is correct copy and stays.
const DENIAL = /\b(no|none|nothing|without|zero|never)\s+(?:[\w-]+\s+){0,3}unfiled\b/i;

function isFilingClaim(s) {
  return TAX_CONTEXT.test(s) && UNFILED_CLAIM.test(s) && !isQuestionOrDoubt(s) && !DENIAL.test(s);
}

function fixFiling(text) {
  const parts = sentences(text).map((s) =>
    TAX_CONTEXT.test(s) && !isQuestionOrDoubt(s) && !DENIAL.test(s)
      ? s.replace(PAIR, (m, a, b) => (a.toLowerCase() === b.toLowerCase() ? m : keepCase(m, "unpaid")))
      : s);
  if (!parts.some(isFilingClaim)) return parts.join("");
  const kept = parts.filter((s) => !isFilingClaim(s)).join("").trim();
  if (kept) return kept;
  // Every sentence was a claim (often a short title): say "unpaid" rather than leave it blank.
  // Keep the grammar: "has not been filed" -> "is unpaid", "have not been filed" -> "are unpaid".
  const AUX = { has: "is", have: "are", had: "was", is: "is", are: "are", was: "was", were: "were" };
  return parts.map((s) => s
    .replace(/\b(?:(has|have|had|is|are|was|were)\s+)?not (?:yet )?(?:been )?filed\b/gi, (m, aux) =>
      keepCase(m, aux ? `${AUX[aux.toLowerCase()]} unpaid` : "unpaid"))
    .replace(/\bunfiled\b/gi, (m) => keepCase(m, "unpaid"))).join("");
}

// Words that make a verification a condition ("if your $870K is verified, ...").
// A conditional is a requirement, not a claim, so it stays as written.
// A request to check ("verify that your $870K is confirmed") is also a requirement.
// A denial ("there is no evidence that your $870K is verified") is a warning and stays too.
const CONDITIONAL = /\b(if|once|until|unless|when|whether|after|before|verify|confirm|check|ensure|make sure|no|not|never|nothing|without|unclear|unknown|doubt)\b|n't\b/i;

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

// Client-facing fields of a Solomon report (plus structured_findings below).
// strategistBrief is internal and left alone.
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
  // Structured findings replace the prose gaps in the rendered report when present.
  if (Array.isArray(agent.structured_findings)) {
    for (const f of agent.structured_findings) {
      if (!f || typeof f !== "object") continue;
      for (const key of ["interpretation", "recommendation"]) {
        if (typeof f[key] === "string") f[key] = guardText(f[key], opts);
      }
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
