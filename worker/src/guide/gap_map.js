// The gap map: the "is there more to the story?" questions Solomon may ask a client or a lead.
// Spec: client-portal-rebuild/specs/SOLOMON_AUDIENCES_AND_GAPS.md ("Story gaps"). Wording is a draft for
// Miguel; he adds and corrects rows. Every answer lands in a HighLevel field that already exists, and only
// after the person confirms it (the answer_gap card). Option lists are copied from HighLevel word for word.
//
// A gap is open when its trigger fires and its fields are still empty. Solomon is told about at most two
// open gaps and asks at most one per reply, only when it fits what the person asked.

const CAPITAL = ["growth_capital_question", "debt_service_pressure", "stacked_short_term_debt"];

// HighLevel field ids in CFO by Design (checked Dec 3, 2026), so a write never goes to a look-alike field.
export const FIELD_IDS = {
  property_address: "IQpyDBFEaT72D8APiHzB",
  partners_first_name: "GG96OIX6icdEG8EIWGCe",
  number_of_owners: "LA26othwYKJUkATz6GnF",
  estimated_credit_score: "GvAYn5ETbfjlGDnrnP9n",
  are_there_liens: "3p9k1I8GaKHT3fNDfbv2",
  what_is_the_timeline_were_aiming_for: "fbV3MvCVYekmPDrlFntD",
  married: "LENzKJ4RW4WR04rAVvo5",
  spouse_email: "Z8dNpHZvDQNjUwnXcHxz",
  spouses_email: "8TDjcIvfpaiRIaX3TiFw",
  vital_operations: "XDZ7ffFbcRa4I7e2AK33",
  vital_people: "OPwDaEXBl66yhgFd2r34",
};

export const STORY_GAPS = [
  {
    id: "other_assets",
    when: { signals_any: CAPITAL, hints_any: ["capital_goal"] },
    empty: ["property_address"],
    question: "Besides the business, do you own anything else that could help? Real estate, equipment, vehicles?",
    why: "More collateral can open more options.",
    field: { key: "property_address", type: "text" },
    audiences: ["client", "lead"],
  },
  {
    id: "cosigner",
    when: { signals_any: [...CAPITAL, "personal_credit_blocks_funding"], hints_any: ["capital_goal"] },
    empty: ["partners_first_name"], // a sole owner (number of owners 1) can still have a co-signer
    question: "Is there anyone who would stand with you on an application, like a business partner or a co-signer?",
    why: "A partner or co-signer can open programs that aren't open to one owner alone.",
    field: { key: "partners_first_name", type: "text" },
    audiences: ["client", "lead"],
  },
  {
    id: "credit_rehab_interest",
    when: { signals_any: ["personal_credit_blocks_funding", "business_credit_absent"], field_in: { estimated_credit_score: ["Below 520", "520-620"] } },
    empty: [],
    not_if_service: "credit_repair",
    question: "Your credit profile may be holding some options back. Would you like to talk with our team about improving it?",
    why: "Credit Rehab can strengthen the profile and open funding later.",
    field: null, // answered with a booking or ask_team, not a field
    audiences: ["client", "lead"],
  },
  {
    id: "liens",
    when: { signals_any: CAPITAL, hints_any: ["capital_goal", "has_equipment"] },
    empty: ["are_there_liens"],
    question: "Is anything owed against the equipment or property you have, like a loan or a lien?",
    why: "Lenders check for liens and filings, so it helps to know first.",
    field: { key: "are_there_liens", type: "option", options: ["Yes", "No"] },
    audiences: ["client", "lead"],
  },
  {
    id: "timeline",
    when: { always: true },
    empty: ["what_is_the_timeline_were_aiming_for"],
    question: "Is there a deadline, a purchase or an approval you're working toward?",
    why: "It sets the order of the steps.",
    field: {
      key: "what_is_the_timeline_were_aiming_for",
      type: "option",
      options: ["ASAP", "Yes, within the next 90 days", "Yes, within the next 6 months", "Not yet, but I want to be ready", "No deadline"],
    },
    audiences: ["client", "lead"],
  },
  {
    id: "other_income",
    when: { hints_any: ["revenue_mismatch"] },
    empty: [],
    question: "Are there other income sources, or another company, we should know about?",
    why: "It explains numbers that don't match before a lender asks.",
    field: null, // goes to the team as a note through ask_team
    audiences: ["client"],
  },
  {
    id: "signed_contracts",
    when: { signals_any: ["ar_concentration_risk"], hints_any: ["capital_goal"] },
    empty: [],
    question: "Do you have signed contracts or purchase orders coming in?",
    why: "Signed demand counts with lenders.",
    field: null, // answered with an upload
    audiences: ["client", "lead"],
  },
  // People and operations: the drivers behind the numbers (onboarding "Your team", Client_Dashboard_Build_Reference
  // section 11). No HighLevel field holds these yet, so the answer goes to the advisor as a team note.
  {
    id: "key_people",
    when: { always: true },
    empty: [],
    question: "Besides you, who helps run the business, and what does each person look after?",
    why: "Numbers move because of people. Knowing who runs what tells us who to ask and who owns each step.",
    field: { type: "note" },
    audiences: ["client"],
  },
  {
    id: "key_person_risk",
    when: { after: "key_people", field_in: { vital_people: ["Red", "Yellow"] } },
    empty: [],
    question: "If you were out for 30 days, what would stop working?",
    why: "It shows where the business depends on one person.",
    field: { type: "note" },
    audiences: ["client"],
  },
  {
    id: "ops_bottleneck",
    when: { signals_any: ["low_margin_visibility", "ar_aging_90_plus_present"], field_in: { vital_operations: ["Red", "Yellow"] } },
    empty: [],
    question: "What's the one thing that most often goes wrong or runs late?",
    why: "The usual hold-up is often what's driving the number.",
    field: { type: "note" },
    audiences: ["client", "lead"],
  },
  {
    id: "books_contact",
    when: { signals_any: ["bookkeeping_cleanup_needed", "monthly_close_absent_or_late"] },
    empty: [],
    question: "Who on your side handles the books, in case the team has a question?",
    why: "So questions about the numbers go straight to the right person.",
    field: { type: "note" },
    audiences: ["client"],
  },
  {
    id: "spouse",
    when: { field_in: { married: ["Yes"] } },
    empty: ["spouse_email", "spouses_email"], // two spouse email fields exist in HighLevel
    question: "Should your spouse be part of these conversations?",
    why: "Decision makers and co-applicants should hear the same plan.",
    field: { key: "spouse_email", type: "email" },
    audiences: ["client"],
  },
];

const BY_ID = new Map(STORY_GAPS.map((g) => [g.id, g]));
export const gapById = (id) => BY_ID.get(id) ?? null;

const filled = (profile, key) => {
  const v = profile?.[key];
  return v !== undefined && v !== null && String(v).trim() !== "";
};

/**
 * Open story gaps for one person.
 * profile: {fieldKey: value} for the fields the gap map reads.
 * signals: canonical signal slugs (signals.js). hints: what the portal knows ("capital_goal", "revenue_mismatch",
 * "has_equipment"). services: service ids the client already has. answered: gap ids they already answered or
 * declined (the portal remembers). Most relevant first, at most `limit`.
 */
export function openGaps({ audience, profile = {}, signals = [], hints = [], services = [], answered = [], limit = 2 }) {
  const sig = new Set(signals);
  const hint = new Set(hints);
  const done = new Set(answered);
  const out = [];
  for (const g of STORY_GAPS) {
    if (!g.audiences.includes(audience) || done.has(g.id)) continue;
    if (g.not_if_service && services.includes(g.not_if_service)) continue;
    const w = g.when;
    const fires =
      w.always ||
      (w.after && done.has(w.after)) ||
      (w.signals_any ?? []).some((s) => sig.has(s)) ||
      (w.hints_any ?? []).some((h) => hint.has(h)) ||
      Object.entries(w.field_in ?? {}).some(([k, vals]) => vals.includes(String(profile[k] ?? "")));
    if (!fires) continue;
    if (g.empty.length && g.empty.some((k) => filled(profile, k))) continue;
    out.push(g);
  }
  // Gaps that fire for everyone ("timeline", "key_people") go behind any gap a signal, hint or field raised.
  out.sort((a, b) => (a.when.always ? 1 : 0) - (b.when.always ? 1 : 0));
  return out.slice(0, limit);
}

/** The fields the gap map reads, so the caller fetches only these. */
export const GAP_FIELD_KEYS = [...new Set(STORY_GAPS.flatMap((g) => [...g.empty, ...Object.keys(g.when.field_in ?? {}), ...(g.field ? [g.field.key] : [])]))];

/** Checks an answer the person confirmed against the gap's field. Returns the value to save, or an error. */
export function checkGapAnswer(gapId, answer) {
  const g = gapById(gapId);
  if (!g) return { error: "Unknown question" };
  if (!g.field) return { error: "This one is answered by talking to the team" };
  const v = typeof answer === "string" ? answer.trim() : "";
  if (!v) return { error: "Empty answer" };
  if (g.field.type === "note") return { destination: "note", value: v.slice(0, 1000) }; // a team note for the advisor
  if (g.field.type === "option") {
    const hit = g.field.options.find((o) => o.toLowerCase() === v.toLowerCase());
    return hit ? { key: g.field.key, field_id: FIELD_IDS[g.field.key], value: hit } : { error: `Pick one of: ${g.field.options.join(", ")}` };
  }
  if (g.field.type === "email") return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v) && v.length <= 200 ? { key: g.field.key, field_id: FIELD_IDS[g.field.key], value: v } : { error: "That doesn't look like an email address" };
  return { key: g.field.key, field_id: FIELD_IDS[g.field.key], value: v.slice(0, 500) };
}
