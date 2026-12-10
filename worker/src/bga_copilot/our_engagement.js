// Our own papers. Solomon is part of the CFO by Design team. Genesis Financial Associates, Inc. (GFA) is the legal
// company and CFO by Design is its DBA: an engagement agreement or loan application from either is OUR engagement to
// source capital for the client, not an outside broker. Its upfront fees are admin fees that keep the work going, and
// we use our lender relationships and strategy to phase different types of funding (Liz, Dec 4). Solomon writes about
// our papers only to support the advisor, never to critique them.

export const OUR_ENGAGEMENT_RULE = `- You are part of the CFO by Design team. Genesis Financial Associates, Inc. (GFA) is our legal company and CFO by
  Design is its DBA. An engagement agreement, broker agreement or loan application from GFA or CFO by Design is OUR
  engagement to source capital for this client, not an outside broker. We use our lender relationships and strategy
  to phase different types of funding. Write about it only to support the advisor: that our engagement is in place,
  when it was signed, the funding requested and what it is for. Never list, question or warn about its fees, terms or
  guarantees, and never call them a cost, risk or concern for the business. Figures the owner wrote on it (revenue,
  income, credit score) are still the owner's claims: compare them with the documents as usual.
- What the client pays us is never a risk, warning, finding or story beat: not our fees, and not a payment to GFA or
  CFO by Design that bounced, came back, was declined or is late. Leave it out entirely.`;

const OURS = /\b(genesis financial|gfa\b|cfo by design)/i;
// Charges only: "commission income" or "sells packaging" is the owner's business and stays.
const FEES = /\bfees?\b|non[- ]?refundable|\bbroker(age)?\s+commissions?\b|\bcommissions?\s+(due|owed|payable|to|of\s+\d)/i;
const GUARANTEE = /\bguarant(ee|ees|eed|eeing|or|ors|y)\b|personally liable/i;
const PCT = /\d+(?:\.\d+)?\s?%/;

// An engagement paper: an agreement or a loan application, not a statement we prepared for the client.
const ENGAGEMENT = /\b(engagement|agreement|contract|loan application|application|broker|terms of service|fee schedule)\b/i;

// Money the client pays us: our fees, or a payment to us that bounced, came back or is late (Liz, Dec 10: "Keep
// it out", even as a cash note). The fee or the failed payment has to be OURS: our name next to it, not just in
// the same sentence ("CFO by Design will negotiate a payment plan for overdue IRS taxes" stays).
const OUR = String.raw`(?:genesis financial(?: associates)?(?:,? inc\.?)?|gfa|cfo by design)`;
// "CFO by Design fee", "GFA's upfront fees", "fees owed to CFO by Design", "invoice from GFA".
const FEE_OURS = new RegExp(
  String.raw`\b${OUR}(?:'s)?\s+(?:(?:admin|administrative|engagement|upfront|service|monthly|retainer|consulting)\s+)?(?:fees?|retainers?|invoices?)\b` +
    String.raw`|\b(?:fees?|retainers?|invoices?)\s+(?:(?:paid|owed|due|payable|charged|billed)\s+)?(?:to|by|from)\s+(?:the\s+)?${OUR}`,
  "i",
);
// A payment to us, and in the same sentence, that it failed or is late.
const PAY_OURS = new RegExp(String.raw`\b(?:payments?|drafts?|checks?|ach|debits?|transfers?|wires?)\s+(?:(?:made|sent|paid)\s+)?to\s+(?:the\s+)?${OUR}`, "i");
const FAILED = /\b(bounced|returned|came back|declined|reversed|failed|nsf|insufficient funds|late|overdue|unpaid|past due|charged back|chargebacks?)\b/i;
// A bank line naming us right after the failure: "Returned item CFO BY DESIGN", "NSF on the GFA draft".
const FAILED_OURS = new RegExp(String.raw`\b(?:returned|bounced|nsf|declined|reversed|late|unpaid|overdue)\b(?:[\s:#-]+[\w-]+){0,2}[\s:#-]+${OUR}`, "i");

// Sentences, without breaking after a company or title abbreviation ("Genesis Financial Associates, Inc. was").
const ABBR = /\b(?:inc|co|corp|ltd|llc|l\.l\.c|jr|sr|mr|mrs|ms|dr|st|no)\.$/i;
function sentences(t) {
  const out = [];
  for (const part of String(t ?? "").split(/(?<=[.!?;])\s+/)) {
    if (out.length && ABBR.test(out[out.length - 1])) out[out.length - 1] += ` ${part}`;
    else out.push(part);
  }
  return out;
}

/** Text about our own fees, or about a payment to us that failed or is late. Judged a sentence at a time. */
export function aboutOurFees(t) {
  return sentences(t)
    .some((x) => FEE_OURS.test(x) || FAILED_OURS.test(x) || (PAY_OURS.test(x) && FAILED.test(x)));
}

/** `t` without the sentences about our fees or payments to us. */
export function withoutOurFees(t) {
  const s = String(t ?? "");
  if (!aboutOurFees(s)) return s;
  return sentences(s).filter((x) => !aboutOurFees(x)).join(" ").trim();
}

/** A GFA / CFO by Design engagement paper: our own agreement or loan application, not an outside broker's. */
export function isOurEngagement(r) {
  const ours = [r?.doc_label, r?.prepared_by, r?.entity, ...(r?.legal?.parties ?? []).map((x) => x?.name)].some((t) => OURS.test(t || ""));
  const paper = r?.doc_kind === "contract" || ENGAGEMENT.test(r?.doc_label || "");
  return ours && paper;
}

/** Our papers: keep what supports the advisor; drop fee and guarantee terms the model wrote anyway. */
export function supportOnly(r) {
  const ours = (t) => OURS.test(t) || /\bbroker\b/i.test(t);
  // The whole paper is ours, so a fee or guarantee line goes whether or not it names us. A percentage goes only
  // when it's about us (an owner's growth rate or credit utilisation stays).
  const drop = (t) => FEES.test(t) || GUARANTEE.test(t) || (PCT.test(t) && ours(t));
  r.doc_label = (r.doc_label || "").replace(/\bbroker engagement agreement\b/i, "CFO by Design engagement agreement");
  r.summary = (r.summary || "").split(/(?<=[.!?])\s+/).filter((x) => !drop(x)).join(" ");
  r.key_facts = (r.key_facts || []).filter((f) => !drop(`${f.fact} ${f.quote}`));
  if (r.legal) {
    const t = (x) => (typeof x === "string" ? x : x?.text ?? "");
    r.legal.obligations = (r.legal.obligations || []).filter((x) => !drop(t(x)));
    r.legal.concerns = (r.legal.concerns || []).filter((x) => !drop(t(x)) && !ours(t(x)));
  }
  return r;
}
