// Solomon for clients, leads and affiliates (src/guide). Spec:
// client-portal-rebuild/specs/SOLOMON_AUDIENCES_AND_GAPS.md.

import { describe, it } from "node:test";
import assert from "node:assert/strict";

import worker from "../src/index.js";
import { gatePortalPass, isStaffPass, portalPassFor, signPortalPass } from "../src/portal_pass.js";
import { handleGuide, humanText, neverHits, splitCards } from "../src/guide/guide.js";
import { checkGapAnswer, gapById, openGaps, FIELD_IDS } from "../src/guide/gap_map.js";
import { systemFor } from "../src/guide/audiences.js";

const KEY = "portal-key";
const ABO = "abo-key";
const env = { PORTAL_PASS_KEY: KEY, ABO_PASS_KEY: ABO, CONSOLE_PASSWORD: "pw", ANTHROPIC_API_KEY: "k" };
const passFor = (role, ep = "/asksolomon/guide", { key = KEY, cid = "contact_1", sid } = {}) => {
  const now = Math.floor(Date.now() / 1000);
  return signPortalPass({ v: 1, aud: "solomon", role, cid, ...(sid !== undefined ? { sid } : {}), ep, m: "POST", iat: now, exp: now + 60 }, key);
};
const req = (path, token, body = {}) =>
  new Request(`https://example.com${path}`, { method: "POST", headers: { "content-type": "application/json", ...(token ? { "x-portal-pass": token } : {}) }, body: JSON.stringify(body) });

describe("gap map", () => {
  it("raises capital gaps from signals, keeps timeline last, and skips filled fields", () => {
    const g = openGaps({ audience: "client", signals: ["growth_capital_question"], profile: {} , limit: 5 });
    assert.deepEqual(g.map((x) => x.id), ["other_assets", "cosigner", "liens", "timeline", "key_people"]);
    const filled = openGaps({ audience: "client", signals: ["growth_capital_question"], profile: { property_address: "12 Main St", are_there_liens: "No" }, limit: 5 });
    assert.deepEqual(filled.map((x) => x.id), ["cosigner", "timeline", "key_people"]);
  });
  it("people and operations: key people first, the 30-days-out question after it, answers go to the advisor", () => {
    assert.ok(openGaps({ audience: "client", limit: 9 }).some((g) => g.id === "key_people"));
    assert.ok(!openGaps({ audience: "client", limit: 9 }).some((g) => g.id === "key_person_risk"));
    assert.ok(openGaps({ audience: "client", answered: ["key_people"], limit: 9 }).some((g) => g.id === "key_person_risk"));
    assert.ok(openGaps({ audience: "client", profile: { vital_operations: "Red" }, limit: 9 }).some((g) => g.id === "ops_bottleneck"));
    assert.deepEqual(checkGapAnswer("key_people", "Dev runs crews and fuel; Ana does the books"), { key: "key_people", field_id: FIELD_IDS.key_people, value: "Dev runs crews and fuel; Ana does the books" });
    // Onboarding already answered it: Solomon doesn't ask, and the 30-days-out question opens.
    const after = openGaps({ audience: "client", profile: { key_people: "Dev: crews. Ana: books." }, limit: 9 }).map((g) => g.id);
    assert.ok(!after.includes("key_people"));
    assert.ok(after.includes("key_person_risk"));
    assert.ok(!openGaps({ audience: "client", profile: { operations_bottleneck: "Permits", vital_operations: "Red" }, limit: 9 }).some((g) => g.id === "ops_bottleneck"));
    assert.ok(!openGaps({ audience: "lead", limit: 9 }).some((g) => g.id === "key_people"));
  });
  it("keeps the co-signer question for a sole owner", () => {
    assert.ok(openGaps({ audience: "client", signals: ["personal_credit_blocks_funding"], profile: { number_of_owners: "1" }, limit: 9 }).some((g) => g.id === "cosigner"));
  });
  it("asks about credit rehab only when it fits and they don't have it", () => {
    assert.ok(openGaps({ audience: "client", profile: { estimated_credit_score: "520-620" }, limit: 9 }).some((g) => g.id === "credit_rehab_interest"));
    assert.ok(!openGaps({ audience: "client", profile: { estimated_credit_score: "520-620" }, services: ["credit_repair"], limit: 9 }).some((g) => g.id === "credit_rehab_interest"));
    assert.ok(!openGaps({ audience: "client", profile: { estimated_credit_score: "680+" }, limit: 9 }).some((g) => g.id === "credit_rehab_interest"));
  });
  it("leaves out answered gaps, client-only gaps for leads, and returns two by default", () => {
    assert.ok(!openGaps({ audience: "client", answered: ["timeline"] }).some((g) => g.id === "timeline"));
    assert.ok(!openGaps({ audience: "lead", profile: { married: "Yes" }, limit: 9 }).some((g) => g.id === "spouse"));
    assert.equal(openGaps({ audience: "client", signals: ["growth_capital_question"] }).length, 2);
  });
  it("checks answers against HighLevel's own options and ids", () => {
    assert.deepEqual(checkGapAnswer("timeline", "no deadline"), { key: "what_is_the_timeline_were_aiming_for", field_id: FIELD_IDS.what_is_the_timeline_were_aiming_for, value: "No deadline" });
    assert.match(checkGapAnswer("timeline", "next week").error, /Pick one/);
    assert.match(checkGapAnswer("credit_rehab_interest", "yes").error, /talking to the team/);
    assert.match(checkGapAnswer("spouse", "not an email").error, /email/);
    assert.ok(gapById("other_assets"));
  });
});

describe("never list", () => {
  it("lets a client's own numbers through", () => {
    for (const t of [
      "Your biggest costs are fuel at $12,000.",
      "Your equipment loan is at 12% interest, $4,200 a month.",
      "Your invoicing workflow is slow.",
      "The loan agreement has a personal guarantee from Brandon.",
      "You can see $12,000 sitting in uncategorized expenses.",
      "Claude, your CRM isn't tracking repeat customers yet.",
      "Your bank fee was $35.",
      "Your software subscription is $120 a month.",
      "The price of fuel rose to $4.10 a gallon.",
    ]) assert.deepEqual(neverHits(t), [], t);
  });
  it("catches our prices, offered rates, promises, systems and jargon", () => {
    assert.deepEqual(neverHits("Our pricing is $397 a month."), ["price"]);
    assert.deepEqual(neverHits("Our fee is $500."), ["price"]);
    assert.deepEqual(neverHits("The BGA costs $297."), ["price"]);
    assert.deepEqual(neverHits("It costs $99 to join."), ["price"]);
    assert.deepEqual(neverHits("Rates start around 8%."), ["rate"]);
    assert.deepEqual(neverHits("Our rate is 8% APR."), ["rate"]);
    assert.deepEqual(neverHits("We offer a 12-month term."), ["rate"]);
    assert.deepEqual(neverHits("We can fund up to $500,000."), ["rate"]);
    assert.deepEqual(neverHits("Our team found 3% of revenue going to fees."), []);
    assert.deepEqual(neverHits("You could qualify for $250,000 at 9%."), ["rate"]);
    assert.deepEqual(neverHits("You will be approved."), ["promise"]);
    assert.deepEqual(neverHits("We guarantee you'll get funded."), ["promise"]);
    assert.deepEqual(neverHits("Guaranteed approval in 48 hours."), ["promise"]);
    assert.deepEqual(neverHits("I saved that in HighLevel."), ["systems"]);
    assert.deepEqual(neverHits("Your OKRs look good."), ["jargon"]);
  });
});

describe("cards", () => {
  const open = openGaps({ audience: "client", signals: ["growth_capital_question"], limit: 5 });
  it("keeps only the audience's card types, at most two, checked", () => {
    const raw = `Here you go.<cards>[{"type":"answer_gap","gap_id":"timeline","answer":"ASAP"},{"type":"send_referral","name":"x","email":"a@b.co"},{"type":"book_call","calendar":"advisor","why":"w"}]</cards>`;
    const { answer, cards } = splitCards(raw, "client", open);
    assert.equal(answer, "Here you go.");
    assert.deepEqual(cards.map((c) => c.type), ["answer_gap", "book_call"]);
    assert.equal(cards[0].value, "ASAP");
    assert.equal(cards[0].field_id, FIELD_IDS.what_is_the_timeline_were_aiming_for);
  });
  it("drops a gap that isn't open, a wrong option, and a calendar the audience can't use", () => {
    const raw = `x<cards>[{"type":"answer_gap","gap_id":"spouse","answer":"a@b.co"},{"type":"answer_gap","gap_id":"timeline","answer":"soon"},{"type":"book_call","calendar":"business_health"}]</cards>`;
    assert.deepEqual(splitCards(raw, "client", open).cards, []);
  });
  it("drops a card whose text breaks a rule, and redacts the rest", () => {
    const raw = `x<cards>[{"type":"book_call","calendar":"advisor","why":"rates start around 7%"},{"type":"upload","document":"Return with SSN 123-45-6789","why":"to check income"}]</cards>`;
    const { cards } = splitCards(raw, "client", open);
    assert.deepEqual(cards.map((c) => c.type), ["upload"]);
    assert.equal(cards[0].document, "Return with SSN [SSN removed]");
  });
  it("reports which story question was asked, without showing it as a card", () => {
    const raw = `Is there a deadline?<cards>[{"type":"asked","gap_id":"timeline"},{"type":"book_call","calendar":"advisor","why":"w"},{"type":"upload","document":"d"}]</cards>`;
    const r = splitCards(raw, "client", open);
    assert.equal(r.asked, "timeline");
    assert.deepEqual(r.cards.map((c) => c.type), ["book_call", "upload"]);
    assert.equal(splitCards(`x<cards>[{"type":"asked","gap_id":"spouse"}]</cards>`, "client", open).asked, null);
  });
  it("removes license and passport numbers from answers and cards", async () => {
    const { redactText } = await import("../src/bga_copilot/redact.js");
    assert.equal(redactText("Your driver's license number is D1234567."), "Your driver's license number is [ID number removed].");
    assert.equal(redactText("Passport #X12345678 on file"), "Passport #[ID number removed] on file");
    assert.equal(redactText("Your business license is active."), "Your business license is active.");
    assert.equal(redactText("Business license 2024 renewal is due."), "Business license 2024 renewal is due.");
    assert.equal(redactText("Driver's license: 05/01/2027 (expiration)"), "Driver's license: 05/01/2027 (expiration)");
    assert.equal(redactText("License 2027-05-01"), "License 2027-05-01");
    assert.equal(redactText("SSN:    487654321"), "SSN:    [SSN removed]");
    assert.equal(redactText("DOB:      04/12/1980"), "DOB:      [date of birth removed]");
    assert.equal(redactText("Passport number:     X12345678"), "Passport number:     [ID number removed]");
    const t0 = Date.now();
    for (const l of ["passport", "SSN", "DOB"]) redactText(l + " ".repeat(3000) + "pending");
    assert.ok(Date.now() - t0 < 200, "no slow backtracking");
    const { cards } = splitCards(`x<cards>[{"type":"upload","document":"License D1234567 photo"}]</cards>`, "client", open);
    assert.equal(cards[0].document, "License [ID number removed] photo");
  });
  it("cleans an SSN out of an answer and a question to the team", () => {
    const raw = `x<cards>[{"type":"answer_gap","gap_id":"other_assets","answer":"House, deed has SSN 123-45-6789"},{"type":"ask_team","question":"My SSN is 123-45-6789, can you check?"}]</cards>`;
    const { cards } = splitCards(raw, "client", open);
    assert.equal(cards[0].value, "House, deed has SSN [SSN removed]");
    assert.equal(cards[1].question, "My SSN is [SSN removed], can you check?");
  });
  it("affiliates: a referral needs a name and a real email; the text line carries the partner number", () => {
    const raw = `x<cards>[{"type":"send_referral","name":"Ana","email":"ana@shop.co","phone":"(555) 010-2000"},{"type":"text_line"}]</cards>`;
    const { cards } = splitCards(raw, "affiliate", [], { textNumber: "+15550100000", partnerNumber: "1042" });
    assert.deepEqual(cards[0], { type: "send_referral", name: "Ana", email: "ana@shop.co", phone: "5550102000", goal: "" });
    assert.equal(cards[1].keyword, "CFO 1042");
    assert.equal(cards[1].text, "Text CFO 1042 to +15550100000 to get started with CFO by Design.");
    const intl = splitCards(`x<cards>[{"type":"send_referral","name":"Omar","email":"o@x.ae","phone":"+971501234567"}]</cards>`, "affiliate", []);
    assert.equal(intl.cards[0].phone, ""); // not a US number: email only
    const us = splitCards(`x<cards>[{"type":"send_referral","name":"Ana","email":"a@b.co","phone":"+1 (555) 210-3000"}]</cards>`, "affiliate", []);
    assert.equal(us.cards[0].phone, "5552103000");
    const none = splitCards(`x<cards>[{"type":"text_line"}]</cards>`, "affiliate", []);
    assert.equal(none.cards[0].ready, false);
  });
});

describe("who runs what", () => {
  it("lists only answered fields, cleaned, with their onboarding labels", async () => {
    const { driversBlock } = await import("../src/guide/guide.js");
    const b = driversBlock({ key_people: "Dev runs crews", vital_owner_money: "Ana", books_contact: "Ana, SSN 123-45-6789", goal_obstacle: "" });
    assert.match(b, /Key people and what each runs: Dev runs crews/);
    assert.match(b, /Owns the Money vital sign: Ana/);
    assert.match(b, /Handles the books: Ana, SSN \[SSN removed\]/);
    assert.doesNotMatch(b, /stopped them/);
    assert.equal(driversBlock({}), "WHO RUNS WHAT: nothing recorded yet.");
  });
});

describe("prompts", () => {
  it("each audience gets the core rules and its own cards", () => {
    assert.match(systemFor("client"), /underwriting/);
    assert.match(systemFor("affiliate"), /texts CFO /);
    assert.doesNotMatch(systemFor("affiliate"), /MYCFO/);
    assert.match(systemFor("lead"), /business_health/);
    assert.throws(() => systemFor("team"));
  });
});

describe("Solomon's voice", () => {
  it("every audience gets the same voice", () => {
    for (const a of ["client", "lead", "affiliate"]) {
      const p = systemFor(a);
      assert.match(p, /HOW YOU SOUND/);
      assert.match(p, /No headings, no emoji, no em dashes/);
      assert.match(p, /Wise means/);
    }
  });
  it("he never says he saved or noted something; the card or form does that", () => {
    for (const a of ["client", "lead", "affiliate"]) assert.match(systemFor(a), /Never say you noted, saved, sent or updated/);
  });
  it("partners hear how a text is credited: the team sees their number, the referral puts it in their Back Office", () => {
    const p = systemFor("affiliate");
    assert.match(p, /the team can see/);
    assert.match(p, /shows up in their Back Office/);
    assert.doesNotMatch(p, /never say a text credits them automatically/);
  });
  it("the instructions don't use the em dashes they forbid", () => {
    for (const a of ["client", "lead", "affiliate"]) assert.doesNotMatch(systemFor(a), /\u2014/);
  });
  it("headings become plain lines; bold, lists and hashtags stay", () => {
    assert.equal(humanText("## Who to look for\n\n- **Owners** short on cash\n1. Ask"), "Who to look for\n\n- **Owners** short on cash\n1. Ask");
    assert.equal(humanText("Your #1 cost is fuel."), "Your #1 cost is fuel.");
  });
  it("em dashes become ordinary punctuation", () => {
    assert.equal(humanText("Cash is tight \u2014 start there."), "Cash is tight, start there.");
    assert.equal(humanText("Cash\u2014not profit\u2014pays rent."), "Cash, not profit, pays rent.");
    assert.equal(humanText("Start here. \u2014 Your team"), "Start here. Your team");
    assert.equal(humanText("\u2014 First\n\u2014 Second"), "- First\n- Second");
    assert.equal(humanText("It takes 3\u20144 weeks."), "It takes 3 to 4 weeks.");
    assert.equal(humanText("January \u2013 March"), "January \u2013 March");
  });
  it("emoji go, and the words around them stay tidy", () => {
    assert.equal(humanText("\u{1F449} Send it today \u{1F44D}."), "Send it today.");
    assert.equal(humanText("Good \u{1F44D}\u{1F3FD} work"), "Good work");
    assert.equal(humanText("QuickBooks\u00AE, 10 trucks"), "QuickBooks\u00AE, 10 trucks");
  });
  it("never claims experience: the rule names the phrases, and the one he used is reworded", () => {
    for (const a of ["client", "lead", "affiliate"]) {
      assert.match(systemFor(a), /"what I've seen work"/);
      assert.match(systemFor(a), /"in my experience"/);
    }
    assert.equal(humanText("Here's what I've seen work: ask about cash."), "Here's what tends to work: ask about cash.");
    assert.equal(humanText("What I\u2019ve seen work best is a question."), "What tends to work best is a question.");
    assert.equal(humanText("From what I have seen work, start small."), "From what tends to work, start small.");
    // Reading their file is not a claim of experience.
    assert.equal(humanText("I've seen your October statement."), "I've seen your October statement.");
    assert.equal(humanText("That's what I've seen working through your file."), "That's what I've seen working through your file.");
  });
  it("the answer that leaves is cleaned, and still checked against the never list", async () => {
    const ask = async (text) => {
      const r = await handleGuide(req("/asksolomon/guide", "", { audience: "lead", messages: [{ role: "user", content: "hi" }] }), env, {
        checkPassword: () => true,
        fetchImpl: async () => new Response(JSON.stringify({ content: [{ type: "text", text }] }), { status: 200 }),
      });
      return r.json();
    };
    assert.equal((await ask("## Cash\n\nIt is tight \u2014 start there \u{1F44D}")).answer, "Cash\n\nIt is tight, start there");
    assert.deepEqual((await ask("Our rate \u{1F44D} is 8% APR")).blocked, ["rate"]);
    assert.equal((await ask("\u{1F44D}")).error, "Empty answer");
  });
});

describe("guest passes", () => {
  it("a client pass opens the guide and nothing else, and is never console access", async () => {
    const ok = req("/asksolomon/guide", await passFor("client"));
    assert.equal(await gatePortalPass(ok, env), null);
    assert.equal(isStaffPass(portalPassFor(ok)), false);
    const other = await gatePortalPass(req("/asksolomon/case/load", await passFor("client", "/asksolomon/case/load")), env);
    assert.equal(other.status, 403);
  });
  it("needs a contact, and affiliates need the Back Office key", async () => {
    assert.equal((await gatePortalPass(req("/asksolomon/guide", await passFor("client", undefined, { cid: "" })), env)).status, 401);
    assert.equal((await gatePortalPass(req("/asksolomon/guide", await passFor("affiliate")), env)).status, 401);
    assert.equal(await gatePortalPass(req("/asksolomon/guide", await passFor("affiliate", undefined, { key: ABO })), env), null);
    assert.equal((await gatePortalPass(req("/asksolomon/guide", await passFor("client", undefined, { key: ABO })), env)).status, 401);
  });
  it("the Back Office key can't sign a staff pass", async () => {
    const r = await gatePortalPass(req("/asksolomon/ask", await passFor("admin", "/asksolomon/ask", { key: ABO, sid: 1 })), env);
    assert.equal(r.status, 401);
  });
  it("a client pass can't reach a staff route through the worker", async () => {
    const res = await worker.fetch(req("/asksolomon/ask", await passFor("client", "/asksolomon/ask"), { messages: [{ role: "user", content: "hi" }] }), env, {});
    assert.equal(res.status, 403);
  });
});

describe("guide route", () => {
  it("a client pass reaches the guide through the worker", async () => {
    const realFetch = globalThis.fetch;
    globalThis.fetch = async (url) =>
      String(url).includes("anthropic")
        ? new Response(JSON.stringify({ content: [{ type: "text", text: "Your next step is the IRS plan." }] }), { status: 200 })
        : new Response(JSON.stringify({ contact: { id: "contact_1", tags: [], customFields: [] } }), { status: 200 });
    try {
      const res = await worker.fetch(req("/asksolomon/guide", await passFor("client"), { messages: [{ role: "user", content: "What's next?" }] }), { ...env, GHL_API_KEY: "g" }, {});
      const j = await res.json();
      assert.equal(res.status, 200, JSON.stringify(j));
      assert.equal(j.audience, "client");
    } finally {
      globalThis.fetch = realFetch;
    }
  });
  it("stops a guest past the daily cap, but not a staff preview", async () => {
    let n = 0;
    const db = { prepare: () => ({ bind: () => ({ first: async () => ({ count: ++n }) }) }) };
    const capEnv = { ...env, SOLOMON_DB: db, GUIDE_DAILY_LIMIT_LEAD: "1" };
    const run = async () => {
      const r = req("/asksolomon/guide", await passFor("lead"), { messages: [{ role: "user", content: "x" }] });
      assert.equal(await gatePortalPass(r, capEnv), null);
      return handleGuide(r, capEnv, { checkPassword: () => false, fetchImpl: async () => new Response(JSON.stringify({ content: [{ type: "text", text: "ok" }] })), fetchContact: async () => ({ contact: { tags: [], customFields: [] } }) });
    };
    assert.equal((await run()).status, 200);
    assert.equal((await run()).status, 429);
  });
  const contact = { id: "contact_1", tags: ["debt_restructure_opp"], customFields: [{ id: FIELD_IDS.married, value: "Yes" }] };
  const fetchContact = async () => ({ contact });
  const claude = (text, seen) => async (_url, init) => {
    seen.push(JSON.parse(init.body));
    return new Response(JSON.stringify({ content: [{ type: "text", text }] }), { status: 200 });
  };
  const call = async (token, body, text, seen = []) => {
    const r = req("/asksolomon/guide", token, body);
    if (token) assert.equal(await gatePortalPass(r, env), null);
    const res = await handleGuide(r, env, { checkPassword: () => false, fetchImpl: claude(text, seen), fetchContact });
    return { status: res.status, j: await res.json(), seen };
  };
  it("takes the audience and contact from the pass, never the body", async () => {
    const { j, seen } = await call(await passFor("client"), { audience: "affiliate", contactId: "someone_else", messages: [{ role: "user", content: "What's next?" }] }, "Your next step is the IRS plan.");
    assert.equal(j.audience, "client");
    assert.ok(seen[0].system[0].text.includes("talking with a client"));
    assert.ok(j.open_gaps.some((g) => g.id === "spouse"));
  });
  it("the text line uses the partner number the Back Office signed, then the contact's own", async () => {
    const line = async ({ pn, role = "affiliate", key = ABO, field } = {}) => {
      const now = Math.floor(Date.now() / 1000);
      const token = await signPortalPass({ v: 1, aud: "solomon", role, cid: "contact_1", ...(pn !== undefined ? { pn } : {}), ep: "/asksolomon/guide", m: "POST", iat: now, exp: now + 60 }, key);
      const r = req("/asksolomon/guide", token, { pn: "6666", messages: [{ role: "user", content: "How do they text?" }] });
      assert.equal(await gatePortalPass(r, env), null);
      const res = await handleGuide(r, { ...env, CFO_TEXT_NUMBER: "(555) 010-0000" }, {
        checkPassword: () => false,
        fetchImpl: claude('Here is the line.<cards>[{"type":"text_line"}]</cards>', []),
        fetchContact: async () => ({ contact: { id: "contact_1", tags: [], customFields: field ? [{ id: "ZgOqzun1vdOPyeJUUPdl", value: field }] : [] } }),
      });
      return (await res.json()).cards[0]?.keyword;
    };
    assert.equal(await line({ pn: "2077" }), "CFO 2077"); // HighLevel field empty
    assert.equal(await line({ pn: "2077", field: "1042" }), "CFO 2077"); // the Back Office wins
    assert.equal(await line({ field: "1042" }), "CFO 1042"); // an older pass without the number
    for (const pn of ["78 29 STOP", "x".repeat(21), 2077, ""]) assert.equal(await line({ pn, field: "1042" }), "CFO 1042"); // not a partner number
    assert.equal(await line(), "CFO");
  });
  describe("phone numbers", () => {
    const OURS = "(555) 210-0000";
    const MAIN = "(888) 555-2100";
    const ask = async (role, text, { body = {}, field, seen = [] } = {}) => {
      const now = Math.floor(Date.now() / 1000);
      const token = await signPortalPass({ v: 1, aud: "solomon", role, cid: "contact_1", ...(role === "affiliate" ? { pn: "2077" } : {}), ep: "/asksolomon/guide", m: "POST", iat: now, exp: now + 60 }, role === "affiliate" ? ABO : KEY);
      const r = req("/asksolomon/guide", token, { messages: [{ role: "user", content: "Can she text you?" }], ...body });
      assert.equal(await gatePortalPass(r, env), null);
      const res = await handleGuide(r, { ...env, CFO_TEXT_NUMBER: OURS, CFO_MAIN_NUMBER: MAIN }, {
        checkPassword: () => false,
        fetchImpl: claude(text, seen),
        fetchContact: async () => ({ contact: { id: "contact_1", tags: [], customFields: field ? [field] : [] } }),
      });
      return res.json();
    };
    it("a partner's Solomon is given the exact line; everyone gets the main number for calls", async () => {
      const seen = [];
      await ask("affiliate", "ok", { seen });
      await ask("client", "ok", { seen });
      const [aff, client] = seen.map((b) => b.system.map((x) => x.text).join("\n"));
      assert.ok(aff.includes(`"Text CFO 2077 to ${OURS} to get started with CFO by Design."`));
      assert.doesNotMatch(client, /Text CFO/);
      assert.match(client, /Never write a phone number/);
      for (const t of [aff, client]) assert.ok(t.includes(`main number is ${MAIN}`));
      assert.match(aff, /only when they ask how someone can text/);
    });
    it("the main number is for calls: it stays there, and never lands in the text line", async () => {
      const keep = `Text CFO 2077 to ${OURS}, or call ${MAIN}.`;
      assert.equal((await ask("affiliate", keep)).answer, keep);
      const either = `She can text CFO 2077 to ${OURS} or reach the team at ${MAIN}.`;
      assert.equal((await ask("affiliate", either)).answer, either);
      assert.equal((await ask("affiliate", `If she won't text CFO by Design, she can call ${MAIN}.`)).answer, `If she won't text CFO by Design, she can call ${MAIN}.`);
      assert.equal((await ask("affiliate", `Text CFO 2077 to ${MAIN}.`)).answer, `Text CFO 2077 to ${OURS}.`);
      // "To reach", "to speak" and "a call" say why to text, not to call instead.
      for (const why of ["to reach the team at", "to speak with someone at", "to schedule a call at", "to our phone number,"]) {
        assert.equal((await ask("affiliate", `Text CFO ${why} ${MAIN}.`)).answer, `Text CFO ${why} ${OURS}.`);
      }
      const quiet = `If she won't text CFO by Design, she may like to call ${MAIN}.`;
      assert.equal((await ask("affiliate", quiet)).answer, quiet);
      // Asking about the main number doesn't make it a number to text.
      const asked = { messages: [{ role: "user", content: `Can someone text CFO to ${MAIN}?` }] };
      assert.equal((await ask("affiliate", `Text CFO 2077 to ${MAIN}.`, { body: asked })).answer, `Text CFO 2077 to ${OURS}.`);
      assert.deepEqual((await ask("client", `Call the team at ${MAIN}.`)).blocked, []);
      assert.deepEqual((await ask("affiliate", "Or call CFO by Design at 786-555-4370.")).blocked, ["phone"]);
    });
    it("a made-up number for the text line becomes ours", async () => {
      for (const bad of ["786-555-4370", "**786-555-4370**", "(786) 555-4370", "+1 786.555.4370", "1-786-555-4370", "7865554370"]) {
        const j = await ask("affiliate", `She texts **CFO** to ${bad} and the team takes it from there.`);
        assert.ok(j.answer.includes(OURS), `${bad}: ${j.answer}`);
        assert.doesNotMatch(j.answer, /4370/);
        assert.deepEqual(j.blocked, []);
      }
    });
    it("any other number he wasn't given never leaves", async () => {
      const j = await ask("client", "Call the IRS at 800-555-1040.");
      assert.deepEqual(j.blocked, ["phone"]);
      assert.doesNotMatch(j.answer, /1040/);
      assert.deepEqual((await ask("affiliate", "Call our office at 786-555-4370.")).blocked, ["phone"]);
      assert.deepEqual((await ask("client", 'Book it.<cards>[{"type":"book_call","calendar":"advisor","why":"or call 786-555-4370"}]</cards>')).cards, []);
    });
    it("ours, and numbers from the person or their file, are fine; a number he wrote earlier is not", async () => {
      assert.deepEqual((await ask("affiliate", "Text CFO 2077 to 555-210-0000.")).blocked, []);
      const mine = { messages: [{ role: "user", content: "Is 786-555-4370 right for Ana?" }] };
      assert.match((await ask("affiliate", "Yes, use (786) 555-4370 for Ana.", { body: mine })).answer, /555-4370/);
      assert.deepEqual((await ask("client", "Your banker is at 786.555.4370.", { body: { context: "Banker: Lee, 786-555-4370" } })).blocked, []);
      assert.deepEqual((await ask("client", "Ana does the books: 786-555-4370.", { field: { id: FIELD_IDS.books_contact, value: "Ana 7865554370" } })).blocked, []);
      const old = { messages: [{ role: "user", content: "hi" }, { role: "assistant", content: "Call 786-555-4370." }, { role: "user", content: "what number?" }] };
      assert.deepEqual((await ask("client", "It's 786-555-4370.", { body: old })).blocked, ["phone"]);
    });
    it("money, dates and ids are not phone numbers", async () => {
      for (const t of ["You brought in $7,865,554,370.", "Due 2027-01-15, invoice 100-200-3000.", "Revenue was $7865554370."]) assert.deepEqual((await ask("client", t)).blocked, [], t);
    });
  });
  it("swaps an answer that breaks a rule for a safe hand-off", async () => {
    const { j } = await call(await passFor("lead"), { messages: [{ role: "user", content: "What rate?" }] }, "Rates start around 8% for you.");
    assert.deepEqual(j.blocked, ["rate"]);
    assert.match(j.answer, /underwriting/);
    assert.equal(j.cards[0].type, "book_call");
  });
  it("refuses without a pass or the console password, and refuses the team audience", async () => {
    assert.equal((await call(null, { audience: "client", messages: [{ role: "user", content: "x" }] }, "x")).status, 401);
    const r = req("/asksolomon/guide", null, { audience: "team", messages: [{ role: "user", content: "x" }] });
    const res = await handleGuide(r, env, { checkPassword: () => true, fetchImpl: claude("x", []), fetchContact });
    assert.equal(res.status, 400);
  });
});
