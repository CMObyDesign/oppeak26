// POST /asksolomon/guide: Solomon for clients, leads and affiliates.
// Spec: client-portal-rebuild/specs/SOLOMON_AUDIENCES_AND_GAPS.md.
//
// Who is asking decides the rules, never the browser: a client or lead pass from the CFO Portal, or an
// affiliate pass from the Back Office, names the audience and the contact (portal_pass.js). Staff may
// preview an audience with the console password or a staff pass.
//
// Answers only. It never writes anything: cards are offers the person taps, and the portal or the Back
// Office checks each one again before doing it. Every answer is cleaned of identity numbers and checked
// for prices, rates, approval promises and system names before it leaves.

import { fetchGhlContact, readCustomField } from "../bga_copilot/case_handlers.js";
import { tagsToSignals } from "../bga_copilot/signals.js";
import { redactDeep, redactText } from "../bga_copilot/redact.js";
import { portalPassFor } from "../portal_pass.js";
import { dbFromEnv } from "../db.js";
import { AUDIENCES, CALENDARS, GUIDE_ROLES, RULES, systemFor } from "./audiences.js";
import { DRIVER_FIELDS, FIELD_IDS, GAP_FIELD_KEYS, checkGapAnswer, gapById, openGaps } from "./gap_map.js";

const MAX_MESSAGES = 20;
const MAX_MESSAGE_CHARS = 2000;
const MAX_CONTEXT_CHARS = 30000;
const HINTS = new Set(["capital_goal", "revenue_mismatch", "has_equipment"]);
// Questions a day per person (TRIAL_RULES: Solomon has a cap). Counted in the rate_limits table
// (migrations/0010). Fails open, like the audit limiter, if the table isn't there.
const DAILY_DEFAULT = { client: 40, lead: 10, affiliate: 40 };

export async function overDailyCap(env, audience, contactId) {
  const db = dbFromEnv(env);
  if (!db || !contactId) return false;
  const limit = Number.parseInt(env[`GUIDE_DAILY_LIMIT_${audience.toUpperCase()}`], 10) || DAILY_DEFAULT[audience] || 10;
  const now = Math.floor(Date.now() / 1000);
  const day = now - (now % 86400);
  try {
    const row = await db
      .prepare("INSERT INTO rate_limits (bucket_key, count, expires_at) VALUES (?1, 1, ?2) ON CONFLICT(bucket_key) DO UPDATE SET count = count + 1 RETURNING count")
      .bind(`guide|${audience}|${contactId}|${day}`, day + 86400)
      .first();
    return Number(row?.count || 0) > limit;
  } catch (err) {
    console.warn(`[guide] daily cap check failed, allowing: ${err?.message || err}`);
    return false;
  }
}

function json(body, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", "cache-control": "no-store" } });
}
const clip = (v, n) => (typeof v === "string" ? v.trim().slice(0, n) : "");
const list = (v, n, re) => (Array.isArray(v) ? v : []).map((x) => clip(x, 60)).filter((x) => x && (!re || re.test(x))).slice(0, n);

export function cleanGuideBody(body) {
  if (!body || typeof body !== "object") return { error: "Invalid body" };
  const raw = Array.isArray(body.messages) ? body.messages : [];
  if (!raw.length) return { error: "messages required" };
  const messages = raw.slice(-MAX_MESSAGES).map((m) => ({ role: m && m.role === "assistant" ? "assistant" : "user", content: String((m && m.content) || "").slice(0, MAX_MESSAGE_CHARS) }));
  if (messages[messages.length - 1].role !== "user" || !messages[messages.length - 1].content.trim()) return { error: "The last message must be the question" };
  while (messages.length && messages[0].role !== "user") messages.shift();
  return {
    messages,
    context: typeof body.context === "string" ? body.context.slice(0, MAX_CONTEXT_CHARS) : "",
    hints: list(body.hints, 10).filter((h) => HINTS.has(h)),
    services: list(body.services, 20, /^[a-z_]+$/),
    answered: list(body.answered, 20, /^[a-z_]+$/),
    audience: typeof body.audience === "string" ? body.audience : "",
    contactId: clip(body.contactId, 40),
  };
}

// ---- what may never reach a client, lead or affiliate ----
// A client's own numbers (their costs, their loan's rate) are facts from their file and may be said. What
// may not: our prices, rates or terms offered on a program, approval promises, and the systems behind it.
const NEVER = [
  // Our pricing only: a client's own bank fee or software subscription is a fact from their file.
  { why: "price", re: /\b(?:our|cfo by design'?s?)\s+(?:prices?|pricing|fees?|subscriptions?|retainers?|packages?|plans?|services?)\b[^.\n]{0,40}\$\s?\d/i },
  { why: "price", re: /\b(?:the\s+)?(?:bga|business growth analysis|cfo bundle|membership|retainer|consultation|deep dive)\s+(?:costs?|is|runs|starts at|price is)\b[^.\n]{0,20}\$\s?\d/i },
  { why: "price", re: /\bcosts?\s+\$\s?\d[\d,]*(?:\.\d{2})?\s+to\s+(?:join|start|sign up|enroll|get started)\b/i },
  { why: "price", re: /\$\s?\d[\d,]*(?:\.\d{2})?\s*(?:\/\s*mo\b|per month|a month|monthly)[^.\n]{0,30}\b(?:for (?:our|the|this) (?:service|program|plan|bundle)|to (?:join|start|sign up))/i },
  { why: "rate", re: /\b(?:rates?|apr|terms?)\s+(?:start(?:ing)?|as low as|from|around|of about|between)\b[^.\n]{0,20}\d/i },
  // Stated as our own offer ("Our rate is 8% APR", "We offer a 12-month term"). A client's own loan ("your loan
  // is at 12%") is not "our" or "we".
  { why: "rate", re: /\bour\s+(?:rates?|apr|terms?|programs?|loans?|financing)\b[^.\n]{0,30}(?:\d{1,2}(?:\.\d+)?\s?%|\d{1,3}[- ](?:month|year)|\$\s?\d)/i },
  { why: "rate", re: /\bwe\s+(?:can\s+|could\s+)?(?:offer|provide|lend|fund|charge)\b[^.\n]{0,40}(?:\d{1,2}(?:\.\d+)?\s?%|\d{1,3}[- ](?:month|year)|\$\s?\d)/i },
  { why: "rate", re: /\b(?:you|they|your client)\s+(?:could|can|would|will|might)\s+(?:get|qualify for|be offered|borrow)\b[^.\n]{0,40}(?:\d{1,2}(?:\.\d+)?\s?%|\$\s?\d)/i },
  { why: "promise", re: /\b(?:you|they|your client)(?:'ll| will| are|'re)\s+(?:definitely\s+|likely\s+|surely\s+|going to\s+)?(?:be\s+)?(?:approved|qualif(?:y|ied))\b/i },
  // "Personal guarantee" is a real term in their loan papers; only a promise from us is blocked.
  { why: "promise", re: /\b(?:we|i|cfo by design)\s+(?:can\s+)?guarantee\b|\bguaranteed\s+(?:approval|funding|results?|outcome)\b/i },
  // A client may be named Claude, and a business may talk about its own CRM: only our own systems.
  { why: "systems", re: /\b(?:HighLevel|GoHighLevel|GHL|LeadConnector|custom fields?|webhooks?|Anthropic)\b/i },
  { why: "jargon", re: /\b(?:Balanced Scorecard|OKRs?)\b/i },
];
const SAFE = {
  client: "That one is for your CFO team: the details depend on your full file and, for funding, on underwriting. Want me to set up a call with your advisor?",
  lead: "That one is for our team: the details depend on your full file and, for funding, on underwriting. Want to book a short call?",
  affiliate: "Those details are handled by underwriting once your referral comes in. Send the referral and the team takes it from there.",
};
const SAFE_CARD = {
  client: { type: "book_call", calendar: "advisor", calendar_id: CALENDARS.advisor.id, label: CALENDARS.advisor.name, why: "to go over the details with your advisor" },
  lead: { type: "book_call", calendar: "consult_support", calendar_id: CALENDARS.consult_support.id, label: CALENDARS.consult_support.name, why: "to go over the details with our team" },
  affiliate: { type: "book_call", calendar: "consult_support", calendar_id: CALENDARS.consult_support.id, label: CALENDARS.consult_support.name, why: "to talk through how to refer" },
};

/** Returns the reasons an answer can't go out as written (empty when it can). */
export function neverHits(text) {
  return [...new Set(NEVER.filter((n) => n.re.test(text)).map((n) => n.why))];
}

// ---- how it reads ----
const EMOJI = String.raw`(?:(?![\u00A9\u00AE\u2122])[\p{Extended_Pictographic}\p{Regional_Indicator}][\p{Emoji_Modifier}\uFE0F\u200D\u20E3]*)+`;
const EMOJI_BEFORE_STOP = new RegExp(`[ \\t]*${EMOJI}(?=[ \\t]*(?:[.,!?;:]|$))`, "gmu");
const EMOJI_ANY = new RegExp(`${EMOJI}[ \\t]?`, "gu");

// He's an AI guide with no track record of his own, so "what I've seen work" becomes "what tends to work".
const SEEN_WORK = /\b(what) I(?:['\u2019]ve| have) seen work\b/gi;

/** Solomon talks, he doesn't write reports: no headings, emoji, em dashes or claimed experience, even when the model slips. */
export function humanText(text) {
  return String(text)
    .replace(/^[ \t]{0,3}#{1,6}[ \t]+/gm, "")
    .replace(EMOJI_BEFORE_STOP, "")
    .replace(EMOJI_ANY, "")
    .replace(/^([ \t]*)\u2014[ \t]*/gm, "$1- ")
    .replace(/(\d)[ \t]*\u2014[ \t]*(?=\$?\d)/g, "$1 to ")
    .replace(/([.!?:;,])[ \t]*\u2014[ \t]*/g, "$1 ")
    .replace(/[ \t]*\u2014[ \t]*$/gm, "")
    .replace(/[ \t]*\u2014[ \t]*/g, ", ")
    .replace(SEEN_WORK, "$1 tends to work")
    .trim();
}

// ---- phone numbers ----
// He once made up a number for the text line. A number may leave only if it's ours, or the person or their file
// gave it. His own earlier turns don't count: a made-up number there would vouch for itself.
const PHONE = /(?<![\w$.,-])(?:\+?1[ .-]?)?(?:\([2-9]\d{2}\)[ .-]?|[2-9]\d{2}[ .-]?)[2-9]\d{2}[ .-]?\d{4}(?![\w-]|[.,]\d)/g;
const last10 = (v) => String(v).replace(/\D/g, "").slice(-10);

/** The phone numbers in a text, as 10 digits. */
export function phonesIn(text) {
  return (String(text).match(PHONE) || []).map(last10);
}

/**
 * A wrong number in the text line ("text CFO to ...") becomes ours, the main number included: that one is for
 * calls. Any other number stays, for the caller to check. `given` is what the person or their file gave.
 */
export function fixTextLine(text, given, ours) {
  if (!ours) return String(text);
  return String(text).replace(PHONE, (m, at, all) => {
    if (given.has(last10(m))) return m;
    // The words since the last sentence or the last number, from the last "text" on.
    const before = all.slice(0, at).split(/[.!?]\s|\n/).pop().split(PHONE).pop();
    const verb = before.match(/\btext(?:s|ing)?\b(?![\s\S]*\btext(?:s|ing)?\b)[\s\S]*$/i)?.[0] ?? "";
    // "Or call us at" switches to calling. "To reach the team at" and "to schedule a call at" say why to text.
    const calling = /(?<!\b(?:a|the|your|phone) )\b(?:call|dial|ring)\b|(?<!\bto )\b(?:talk|speak|reach)\b/i.test(verb);
    return /\bCFO\b/.test(verb) && !calling ? ours : m;
  });
}

/** The line a partner gives someone, or "" when there is no number for it. */
const textLine = (n, partnerNumber) => (n ? `Text CFO${partnerNumber ? ` ${partnerNumber}` : ""} to ${n} to get started with CFO by Design.` : "");

/** What he may say about phone numbers: the main number for calls, and for partners the exact text line. */
function phoneBlock(audience, n, main, partnerNumber) {
  const lines = ["PHONE NUMBERS"];
  lines.push(main
    ? `CFO by Design's main number is ${main}, for calls. Give it when someone wants to call; a booked call is still the best way to get time with the team.`
    : "You don't have a number to call CFO by Design. To connect them with the team, offer a card.");
  if (audience === "affiliate" && n) {
    lines.push(`The text line, word for word: "${textLine(n, partnerNumber)}"\nGive it exactly as written, with the text_line card so they can copy it, only when they ask how someone can text or it is plainly the next step. Don't add it to other answers.`);
  }
  lines.push("Never write a phone number that isn't here, in this conversation or in the context. Never guess one or leave a blank for one.");
  return lines.join("\n");
}

// ---- cards ----
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export function splitCards(text, audience, open, extras = {}) {
  const m = String(text).match(/<cards>([\s\S]*?)(<\/cards>|$)/);
  const answer = (m ? String(text).slice(0, m.index) : String(text)).replace(/```(?:json)?\s*$/i, "").trim();
  if (!m) return { answer, cards: [] };
  let raw = [];
  try {
    raw = JSON.parse(m[1]);
  } catch {
    return { answer, cards: [] };
  }
  const rules = RULES[audience];
  const openIds = new Set(open.map((g) => g.id));
  const allowed = new Set([...rules.cardTypes, ...(open.length ? ["asked"] : [])]);
  const cards = (Array.isArray(raw) ? raw : [])
    .map((c) => {
      const t = c && typeof c === "object" ? c.type : "";
      if (!allowed.has(t)) return null;
      if (t === "answer_gap") {
        if (!openIds.has(c.gap_id)) return null;
        const g = gapById(c.gap_id);
        const ok = checkGapAnswer(c.gap_id, redactText(String(c.answer ?? "")));
        if (ok.error) return null;
        return ok.destination === "note"
          ? { type: t, gap_id: g.id, question: g.question, destination: "note", value: ok.value }
          : { type: t, gap_id: g.id, question: g.question, destination: "field", field_id: ok.field_id, value: ok.value };
      }
      if (t === "ask_team") return clip(c.question, 1000) ? { type: t, question: redactText(clip(c.question, 1000)) } : null;
      if (t === "book_call") {
        if (!rules.calendars.includes(c.calendar)) return null;
        const cal = CALENDARS[c.calendar];
        return { type: t, calendar: c.calendar, calendar_id: cal.id, label: cal.name, why: clip(c.why, 200) };
      }
      if (t === "asked") return openIds.has(c.gap_id) ? { type: t, gap_id: c.gap_id } : null;
      if (t === "upload") return clip(c.document, 120) ? { type: t, document: clip(c.document, 120), why: clip(c.why, 200) } : null;
      if (t === "send_referral") {
        const name = clip(c.name, 120);
        const email = clip(c.email, 200);
        if (!name || !EMAIL.test(email)) return null;
        // US numbers only (Liz, Dec 3): anyone else is reached by email. 10 digits, or 11 starting with 1.
        const digits = String(c.phone ?? "").replace(/\D/g, "");
        const us = digits.length === 11 && digits.startsWith("1") ? digits.slice(1) : digits;
        const phone = /^[2-9]\d{9}$/.test(us) ? us : "";
        return { type: t, name, email, phone, goal: redactText(clip(c.goal, 300)) };
      }
      if (t === "text_line") {
        const n = extras.textNumber;
        return {
          type: t,
          keyword: `CFO${extras.partnerNumber ? ` ${extras.partnerNumber}` : ""}`,
          text: textLine(n, extras.partnerNumber),
          ready: Boolean(n), // without a number the Back Office shows the referral form
        };
      }
      return null;
    })
    .filter(Boolean)
    // Card text reaches the person too: cleaned of identity numbers, and dropped if it breaks a rule.
    // The referral's phone (US, 10 digits) and email were checked above and are kept as they are.
    .map((c) => (c.type === "send_referral" ? { ...redactDeep(c), phone: c.phone, email: c.email } : redactDeep(c)))
    .filter((c) => !Object.entries(c).some(([k, v]) => typeof v === "string" && !["calendar_id", "field_id", "gap_id", "email"].includes(k) && neverHits(v).length));
  // "asked" is not shown: it tells the portal which story question this reply asked, so it isn't asked again.
  const asked = cards.find((c) => c.type === "asked")?.gap_id ?? null;
  return { answer, cards: cards.filter((c) => c.type !== "asked").slice(0, 2), asked };
}

/** Who runs what: the onboarding answers about their people and operations, their own words, cleaned. */
export function driversBlock(profile) {
  const lines = DRIVER_FIELDS.filter(([k]) => String(profile[k] ?? "").trim()).map(([k, label]) => `- ${label}: ${redactText(String(profile[k]).trim().slice(0, 600))}`);
  return lines.length
    ? `WHO RUNS WHAT (their own answers; use them to say what drives a number and who to ask):\n${lines.join("\n")}`
    : "WHO RUNS WHAT: nothing recorded yet.";
}

function gapsBlock(gaps) {
  if (!gaps.length) return "OPEN STORY QUESTIONS: none right now.";
  const lines = gaps.map((g) => {
    const how = !g.field
      ? "answered by a call or a question to the team, not a card"
      : g.field.type === "option"
        ? `answer one of: ${g.field.options.join(" | ")}`
        : g.field.type === "note"
          ? "their answer in their words goes to their advisor as a note"
          : g.field.type === "long"
            ? "answer in their own words (a few sentences is fine)"
            : `answer as ${g.field.type}`;
    return `- [${g.id}] ${g.question} (why: ${g.why}; ${how})`;
  });
  return `OPEN STORY QUESTIONS (ask at most one, only when it fits what they asked; when they answer, offer an answer_gap card with
their words; "not sure" is fine. Whenever you ask one, also add {"type":"asked","gap_id":"<id>"} to the cards so it
isn't asked again; it doesn't count toward the 2 cards):\n${lines.join("\n")}`;
}

/** A partner number, or "" when it isn't shaped like one. It goes into a line people text, so nothing else gets in. */
const partnerNumberOf = (v) => (typeof v === "string" && /^[\w-]{1,20}$/.test(v) ? v : "");

export async function handleGuide(request, env, { checkPassword, fetchImpl = fetch, fetchContact = fetchGhlContact }) {
  const pass = portalPassFor(request);
  const asGuest = pass && GUIDE_ROLES.has(pass.role);
  if (!asGuest && !checkPassword(request, env)) return json({ success: false, error: "Unauthorized" }, 401);
  if (!env.ANTHROPIC_API_KEY) return json({ success: false, error: "ANTHROPIC_API_KEY not configured" }, 503);
  let body;
  try {
    body = await request.json();
  } catch {
    return json({ success: false, error: "Invalid JSON body" }, 400);
  }
  const clean = cleanGuideBody(body);
  if (clean.error) return json({ success: false, error: clean.error }, 400);

  // A guest pass decides the audience and the contact; staff choose them only to preview.
  const audience = asGuest ? pass.role : clean.audience;
  const contactId = asGuest ? String(pass.cid || "") : clean.contactId;
  if (!AUDIENCES.includes(audience) || audience === "team") return json({ success: false, error: "audience must be client, lead or affiliate" }, 400);
  if (asGuest && !contactId) return json({ success: false, error: "Pass has no contact" }, 401);

  // Guests have a daily cap; staff previews don't.
  if (asGuest && (await overDailyCap(env, audience, contactId))) {
    return json({ success: false, error: "That's all the questions for today. Your CFO team can pick it up from here.", limited: true }, 429);
  }

  let profile = {};
  let signals = [];
  let partnerNumber = "";
  if (contactId) {
    const { contact } = await fetchContact(contactId, env);
    if (!contact) return json({ success: false, error: "Contact not found" }, 404);
    if (audience === "affiliate") {
      // The Back Office signs the partner's number into the pass; the contact's own field is the fallback.
      partnerNumber = (asGuest && partnerNumberOf(pass.pn)) || String(readCustomField(contact, "partner_number", { partner_number: "ZgOqzun1vdOPyeJUUPdl" }) || "").replace(/[^\w-]/g, "").slice(0, 20);
    } else {
      for (const k of new Set([...GAP_FIELD_KEYS, ...DRIVER_FIELDS.map(([key]) => key)])) profile[k] = readCustomField(contact, k, FIELD_IDS);
      signals = tagsToSignals(Array.isArray(contact.tags) ? contact.tags : []).signals;
    }
  }
  const gaps = audience === "affiliate" ? [] : openGaps({ audience, profile, signals, hints: clean.hints, services: clean.services, answered: clean.answered });

  const textNumber = env.CFO_TEXT_NUMBER || "";
  const mainNumber = env.CFO_MAIN_NUMBER || "";
  const given = new Set(phonesIn([clean.context, ...Object.values(profile).map((v) => String(v ?? "")), ...clean.messages.filter((m) => m.role === "user").map((m) => m.content)].join("\n")));
  const theirs = new Set([...given].filter((n) => !phonesIn(mainNumber).includes(n))); // asking about the main number doesn't make it one to text
  const known = new Set([...given, ...phonesIn(`${textNumber}\n${mainNumber}`)]);
  const madeUp = (t) => phonesIn(t).some((n) => !known.has(n));

  const system = [
    { type: "text", text: systemFor(audience) },
    { type: "text", text: `<context>\n${clean.context || "(nothing else about them yet)"}\n</context>`, cache_control: { type: "ephemeral" } },
    { type: "text", text: phoneBlock(audience, textNumber, mainNumber, partnerNumber) },
    { type: "text", text: driversBlock(profile) },
    { type: "text", text: gapsBlock(gaps) },
  ];
  let res;
  try {
    res = await fetchImpl("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: { "content-type": "application/json", "x-api-key": env.ANTHROPIC_API_KEY, "anthropic-version": env.ANTHROPIC_VERSION || "2023-06-01" },
      body: JSON.stringify({ model: env.CLAUDE_MODEL || "claude-sonnet-4-6", max_tokens: 1200, system, messages: clean.messages }),
    });
  } catch (err) {
    return json({ success: false, error: `Claude fetch failed: ${err?.message || err}` }, 502);
  }
  if (!res.ok) return json({ success: false, error: `Claude API ${res.status}` }, 502);
  const data = await res.json().catch(() => null);
  const raw = (data?.content || []).filter((c) => c.type === "text").map((c) => c.text).join("\n").trim();
  let { answer, cards, asked } = splitCards(raw, audience, gaps, { textNumber, partnerNumber });
  cards = cards.filter((c) => c.type === "send_referral" || !Object.entries(c).some(([k, v]) => typeof v === "string" && !k.endsWith("_id") && madeUp(v)));
  answer = fixTextLine(humanText(redactText(answer)), theirs, audience === "affiliate" ? textNumber : "");
  if (!answer) return json({ success: false, error: "Empty answer" }, 502);
  const hits = [...neverHits(answer), ...(madeUp(answer) ? ["phone"] : [])];
  if (hits.length) {
    // Never sent as written: a safe hand-off instead, and the reason is logged (not the text).
    console.log(JSON.stringify({ event: "guide_blocked", audience, reasons: hits }));
    answer = SAFE[audience];
    cards = [SAFE_CARD[audience]];
    asked = null; // the question in the blocked answer never reached them
  }
  return json({
    success: true,
    audience,
    answer,
    cards,
    open_gaps: gaps.map((g) => ({ id: g.id, question: g.question, options: g.field?.type === "option" ? g.field.options : null })),
    asked,
    blocked: hits,
  });
}
