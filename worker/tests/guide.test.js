// Solomon for clients, leads and affiliates (src/guide). Spec:
// client-portal-rebuild/specs/SOLOMON_AUDIENCES_AND_GAPS.md.

import { describe, it } from "node:test";
import assert from "node:assert/strict";

import worker from "../src/index.js";
import { gatePortalPass, isStaffPass, portalPassFor, signPortalPass } from "../src/portal_pass.js";
import { handleGuide, neverHits, splitCards } from "../src/guide/guide.js";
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
    assert.equal(cards[1].keyword, "MYCFO 1042");
    assert.match(cards[1].text, /Text MYCFO 1042 to \+15550100000/);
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
    assert.match(systemFor("affiliate"), /MYCFO/);
    assert.match(systemFor("lead"), /business_health/);
    assert.throws(() => systemFor("team"));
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
