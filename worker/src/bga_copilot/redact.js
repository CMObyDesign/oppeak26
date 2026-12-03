// Removes identity numbers from text Solomon writes or keeps: Social Security and taxpayer numbers, dates of
// birth, and full account or card numbers (the last 4 stay). Client data is identifiers-only: a reading can
// say an SSN or a date of birth is on a document, never what it is. The portal applies the same rules again
// before saving (cfo-portal src/pii.ts), except that it leaves never-issued SSNs (000, 666, 9xx) alone; here
// every 3-2-4 number goes.

const DATE = String.raw`(?:\d{1,2}[\/.-]\d{1,2}[\/.-]\d{2,4}|\d{4}-\d{2}-\d{2}|(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\.? \d{1,2},? \d{4}|\d{1,2} (?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]* \d{4})`;
const last4 = (_m, label, kind, gap, n) => `${label}${kind ?? ""}${gap}[number ending ${n.slice(-4)}]`;
const RULES = [
  // 123-45-6789 or 123 45 6789: always an SSN or ITIN shape.
  [/\b\d{3}[- ]\d{2}[- ]\d{4}\b/g, () => "[SSN removed]"],
  // A labelled number of 9 digits with no separators.
  [/\b(SSN|ITIN|TIN|social security(?: number| no\.?| #)?)([^\w]*)\d{9}\b/gi, (_m, label, gap) => `${label}${gap}[SSN removed]`],
  // A driver's license, passport or state ID number (any letters and digits after the label, with a digit in it).
  // A date is never an ID number: a license expiration date stays (Credit Rehab clients need it).
  [/\b(driver'?s?\s+licen[cs]e|licen[cs]e|DL|passport|state\s+ID|ID\s+card)([\s:#]*(?:(?:number|no\.?)[\s:#]*)?(?:is[\s:#]+)?)(?!\d{1,4}[\/.-]\d{1,2}[\/.-]\d{1,4}\b)(?=[A-Z0-9-]*\d)[A-Z0-9][A-Z0-9-]{4,19}\b/gi, (_m, label, gap) => `${label}${gap}[ID number removed]`],
  // A date that follows "date of birth", "DOB", "born" and the like.
  [new RegExp(String.raw`\b(date of birth|birth ?date|d\.?o\.?b\.?|born(?: on)?)([^0-9a-z]*|\s(?:is|was|of)\s)${DATE}`, "gi"), (_m, label, gap) => `${label}${gap}[date of birth removed]`],
  // Card and long account numbers: 12 to 19 digits in one run, or a card in groups (4-4-4-4, 4-6-5). Separate
  // amounts in a row ("548900 535026") are never joined. Keep the last 4.
  [/\b(?:\d{12,19}|\d{4}(?:[ -]\d{4}){3}(?:[ -]\d{1,3})?|\d{4}[ -]\d{6}[ -]\d{5})\b/g, (m) => `[number ending ${m.replace(/\D/g, "").slice(-4)}]`],
  // Account, routing, card or loan numbers of 6 to 11 digits when labelled as numbers, never an amount
  // ("loan $250000" stays). Keep the last 4.
  [/\b(account|acct|routing)( (?:number|no\.?|#))?([ :#]{0,4})(\d{6,11})\b/gi, last4],
  [/\b(card|loan)( (?:number|no\.?)| ?#)([ :#]{0,4})(\d{6,11})\b/gi, last4],
];

export function redactText(s) {
  if (typeof s !== "string" || !s) return s;
  let out = s;
  for (const [re, fn] of RULES) out = out.replace(re, fn);
  return out;
}

// Names that point at something (a file, a contact, a metric) stay exactly as they are, or they stop matching.
const KEEP = new Set(["filename", "source", "sources", "contactId", "metric_id", "key", "duplicates"]);

// A label that names an identity number. When one field of an object says it ({what: "Date of birth",
// date: "04/12/1980"}, {question: "SSN", answer: "..."}), any sibling with a digit in it goes too, because
// neither string alone looks like a date of birth.
// A bare number or date, nothing else: "04/12/1980", "487654321", "Jan 2, 1980", "K1234567".
const BARE_VALUE = new RegExp(String.raw`^(?:[A-Za-z]{0,2}[\d\s\/.\-#]*\d[\d\s\/.\-#]*|${DATE})$`, "i");
const SENSITIVE_LABEL = /\b(date of birth|birth ?date|d\.?o\.?b\.?|born|ssn|ss#|itin|social security|taxpayer id|driver'?s? licen[cs]e|passport)\b/i;

/** Every string in a JSON value, redacted, except identifiers under the keys in KEEP. */
export function redactDeep(v) {
  if (typeof v === "string") return redactText(v);
  if (Array.isArray(v)) return v.map(redactDeep);
  if (v && typeof v === "object") {
    const entries = Object.entries(v);
    const labelled = (k) => entries.some(([k2, x]) => k2 !== k && !KEEP.has(k2) && typeof x === "string" && x.length <= 60 && SENSITIVE_LABEL.test(x));
    return Object.fromEntries(entries.map(([k, x]) => [k, KEEP.has(k) ? x : typeof x === "string" && BARE_VALUE.test(x.trim()) && labelled(k) ? "[removed]" : redactDeep(x)]));
  }
  return v;
}
