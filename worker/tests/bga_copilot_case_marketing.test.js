// BGA Copilot — the marketing review (src/bga_copilot/case_marketing.js).
import { describe, it } from "node:test";
import assert from "node:assert/strict";

import { AREAS, AREA_SIGNALS, MARKETING_SYSTEM, cleanMarketingBody, handleReadMarketing, marketingRequest, marketingTools, parseMarketingReply, MAX_SEARCHES } from "../src/bga_copilot/case_marketing.js";
import { seenPages } from "../src/bga_copilot/case_online.js";
import { MARKETING_SIGNALS, isCanonicalSignal } from "../src/bga_copilot/signals.js";
import { isAllowlisted } from "../src/portal_pass.js";
import catalog from "../data/service_catalog.json" with { type: "json" };

const env = { CONSOLE_PASSWORD: "pw", ANTHROPIC_API_KEY: "k", GHL_API_KEY: "g", GHL_LOCATION_ID: "loc" };
const checkPassword = (r) => r.headers.get("x-console-password") === "pw";
const req = (body) => new Request("https://x/asksolomon/case/read-marketing", { method: "POST", headers: { "x-console-password": "pw", "content-type": "application/json" }, body: JSON.stringify(body) });
const reply = (o) => JSON.stringify(o);
const fetched = (id, url, data) => [
  { type: "server_tool_use", id, name: "web_fetch", input: { url } },
  { type: "web_fetch_tool_result", tool_use_id: id, content: { type: "web_fetch_result", url, content: { type: "document", source: { type: "text", media_type: "text/plain", data } } } },
];
const SITE = "https://pivotsolar.com/";
const TERMS = "https://pivotsolar.com/terms";
const GOOGLE = "https://www.google.com/maps/place/Pivot+Solar";
const FB = "https://www.facebook.com/pivotsolar";
const LISTED = "https://www.yelp.test/biz/pivot-solar";
const BLOCKS = [
  ...fetched("f1", SITE, "Go solar for as low as $2.00 ppw. Federal tax credits make solar more affordable than ever. Get a free quote. Copyright 2026."),
  ...fetched("f2", TERMS, "These terms cover our diet and sports supplements."),
  ...fetched("f3", GOOGLE, "Pivot Solar. Permanently closed. 5.0 (4 reviews). Newest review 4 years ago."),
  ...fetched("f4", FB, "Pivot Solar. 98 followers. Last post April 23, 2024."),
  { type: "web_search_tool_result", tool_use_id: "s1", content: [{ type: "web_search_result", url: LISTED, title: "Pivot Solar - Yelp", encrypted_content: "z" }] },
  { type: "server_tool_use", id: "f9", name: "web_fetch", input: { url: "https://adlibrary.test/pivot" } },
  { type: "web_fetch_tool_result", tool_use_id: "f9", content: { type: "web_fetch_tool_error", error_code: "url_not_accessible" } },
];
const pages = () => seenPages(BLOCKS);
const row = (area, status, sources, extra = {}) => ({ area, status, finding: `${area} finding.`, why: "It matters.", sources, ...extra });

function stub(responses, contact = { id: "c1", tags: ["bga_staff_case"], companyName: "Pivot Solar", city: "Leawood", state: "KS" }) {
  const calls = [];
  const orig = globalThis.fetch;
  globalThis.fetch = async (url, init) => {
    calls.push({ url: String(url), init });
    if (String(url).includes("/contacts/")) return new Response(JSON.stringify({ contact }), { status: 200 });
    return new Response(JSON.stringify(responses.shift()), { status: 200 });
  };
  return { calls, restore: () => (globalThis.fetch = orig) };
}

describe("the marketing review", () => {
  it("is allowed for the portal, POST only, with its own caps", () => {
    assert.equal(isAllowlisted("/asksolomon/case/read-marketing", "POST"), true);
    assert.equal(isAllowlisted("/asksolomon/case/read-marketing", "GET"), false);
    const [s, f] = marketingTools({ city: "Leawood" });
    assert.equal(s.max_uses, MAX_SEARCHES);
    assert.ok(f.max_uses > 0);
  });

  it("every area appears once, in order; one not covered says so", () => {
    const out = parseMarketingReply(reply({ rows: [row("claims", "needs_work", [{ url: SITE, quote: "as low as $2.00 ppw" }]), row("claims", "strong", [{ url: SITE, quote: "Get a free quote" }])] }), pages());
    assert.deepEqual(out.rows.map((r) => r.area), AREAS);
    assert.equal(out.rows.find((r) => r.area === "claims").status, "needs_work");
    assert.equal(out.rows.find((r) => r.area === "proof").note, "Not covered in this run.");
  });

  it("a status rests on an opened page that carries the quote; a listing or a wrong quote can't say anything", () => {
    const out = parseMarketingReply(reply({ rows: [
      row("reviews", "needs_work", [{ url: LISTED, quote: "Pivot Solar - Yelp" }]),
      row("offer", "strong", [{ url: SITE, quote: "We install the best panels" }]),
      row("website_basics", "strong", [{ url: SITE, quote: "Get a free quote" }]),
    ] }), pages());
    const by = Object.fromEntries(out.rows.map((r) => [r.area, r]));
    assert.deepEqual([by.reviews.status, by.reviews.note], ["could_not_check", "Seen only in search results."]);
    assert.deepEqual([by.offer.status, by.offer.sources.length], ["could_not_check", 0]);
    assert.deepEqual([by.website_basics.status, by.website_basics.sources[0].grade], ["strong", "opened"]);
  });

  it("right box, right source: the Google row takes only Google, social only social pages", () => {
    const out = parseMarketingReply(reply({ rows: [
      row("google_profile", "needs_work", [{ url: FB, quote: "98 followers" }]),
      row("social", "needs_work", [{ url: GOOGLE, quote: "Permanently closed" }, { url: FB, quote: "Last post April 23, 2024" }]),
    ] }), pages());
    const by = Object.fromEntries(out.rows.map((r) => [r.area, r]));
    assert.equal(by.google_profile.status, "could_not_check");
    assert.deepEqual(by.social.sources.map((s) => s.url), [FB]);
  });

  it("'missing' says where it looked, or it can't be said", () => {
    const out = parseMarketingReply(reply({ rows: [
      row("proof", "missing", [{ url: SITE, quote: "Get a free quote" }], { checked: "Home, About and Quote pages" }),
      row("ads", "missing", [{ url: SITE, quote: "Get a free quote" }]),
    ] }), pages());
    const by = Object.fromEntries(out.rows.map((r) => [r.area, r]));
    assert.equal(by.proof.status, "missing");
    assert.deepEqual([by.ads.status, by.ads.note], ["could_not_check", "Didn't say where it looked."]);
  });

  it("the name, address and phone row keeps each version an opened source shows, and nothing else", () => {
    const P1 = "https://pivotsolar.com/contact";
    const extra = [...fetched("n1", P1, "Call 949-991-3163. 5003 W 112th St, Leawood."), ...fetched("n2", GOOGLE + "/x", "Pivot Solar. (913) 210-5120.")];
    const out = parseMarketingReply(reply({ rows: [row("nap_match", "needs_work", [{ url: P1, quote: "Call 949-991-3163" }, { url: GOOGLE + "/x", quote: "(913) 210-5120" }], {
      finding: "The site shows 949-991-3163 and 5003 W 112th St; Google shows (913) 210-5120; the owner's cell is 816-555-0142, email bob@x.test.",
    })] }), seenPages([...BLOCKS, ...extra]));
    const r = out.rows.find((x) => x.area === "nap_match");
    assert.ok(r.finding.includes("949-991-3163") && r.finding.includes("(913) 210-5120") && r.finding.includes("5003 W 112th St"));
    assert.ok(!r.finding.includes("816-555-0142") && r.finding.includes("[phone removed]") && r.finding.includes("[email removed]"));
    assert.deepEqual(r.sources.map((x) => x.quote), ["Call 949-991-3163", "(913) 210-5120"]);
    assert.equal(r.sources[0].page, undefined);
    // Other rows still drop contact details.
    const o = parseMarketingReply(reply({ rows: [row("website_basics", "needs_work", [{ url: P1, quote: "Call 949-991-3163" }], { finding: "Phone 949-991-3163 is only on Contact." })] }), seenPages([...BLOCKS, ...extra]));
    assert.ok(!o.rows.find((x) => x.area === "website_basics").finding.includes("949"));
  });

  it("raises a signal only from a gap in its own area", () => {
    const out = parseMarketingReply(reply({ rows: [
      row("google_profile", "needs_work", [{ url: GOOGLE, quote: "Permanently closed" }], { signal: "google_profile_closed_or_missing" }),
      row("legal_pages", "needs_work", [{ url: TERMS, quote: "diet and sports supplements" }], { signal: "missing_consent_wording" }),
      row("claims", "needs_work", [{ url: SITE, quote: "Federal tax credits" }], { signal: "name_confusion" }),
      row("offer", "strong", [{ url: SITE, quote: "Get a free quote" }], { signal: "no_lead_capture" }),
      row("reviews", "needs_work", [{ url: LISTED, quote: "x" }], { signal: "no_recent_reviews" }),
    ] }), pages());
    assert.deepEqual(out.signals, ["google_profile_closed_or_missing", "missing_consent_wording"]);
  });

  it("the views and the verdict need three areas really checked", () => {
    const three = [
      row("google_profile", "needs_work", [{ url: GOOGLE, quote: "Permanently closed" }]),
      row("claims", "needs_work", [{ url: SITE, quote: "as low as $2.00 ppw" }]),
      row("legal_pages", "needs_work", [{ url: TERMS, quote: "diet and sports supplements" }]),
    ];
    const views = { customer_view: "A search shows the profile closed.", lender_view: "No licence on record.", capital_to_customers: { answer: "not_yet", why: "Fix the profile first." }, client_questions: ["How fast do you answer a lead?"] };
    const ok = parseMarketingReply(reply({ rows: three, ...views }), pages());
    assert.equal(ok.customer_view, "A search shows the profile closed.");
    assert.deepEqual(ok.capital_to_customers, { answer: "not_yet", why: "Fix the profile first." });
    assert.deepEqual(ok.client_questions, ["How fast do you answer a lead?"]);
    const thin = parseMarketingReply(reply({ rows: three.slice(0, 2), ...views }), pages());
    assert.deepEqual([thin.customer_view, thin.lender_view, thin.capital_to_customers.answer], ["", "", "unclear"]);
  });

  it("pages that refused a read go to the advisor", () => {
    const out = parseMarketingReply(reply({ rows: [], check_by_hand: [{ url: "https://made.up/", why: "x" }] }), pages());
    assert.deepEqual(out.check_by_hand.map((h) => h.url), ["https://adlibrary.test/pivot"]);
  });

  it("takes the pages and contacts the portal already has, links and business details only", () => {
    const c = cleanMarketingBody({ contactId: "c1", hints: { known_pages: [SITE, "javascript:alert(1)"], known_contacts: ["(913) 210-5120", "SSN 123-45-6789", "123456789", "routing 021000021", "account 123456789012", "11184 Antioch Rd, Suite 152"] } });
    assert.deepEqual(c.known_pages, [SITE]);
    assert.deepEqual(c.known_contacts, ["(913) 210-5120", "11184 Antioch Rd, Suite 152"]);
    const text = marketingRequest({ business_name: "Pivot Solar" }, c);
    assert.ok(text.includes(SITE) && text.includes("(913) 210-5120"));
  });

  it("the seven signals are canonical, tied to areas, named in the prompt, and on the Marketing service", () => {
    for (const s of MARKETING_SIGNALS) assert.ok(isCanonicalSignal(s), s);
    assert.deepEqual([...new Set(Object.values(AREA_SIGNALS).flat())].sort(), [...MARKETING_SIGNALS].sort());
    for (const s of MARKETING_SIGNALS) assert.ok(MARKETING_SYSTEM.includes(s), s);
    const m = catalog.find((x) => x.service_id === "marketing");
    for (const s of ["weak_online_presence", ...MARKETING_SIGNALS]) assert.ok(m.signals_relevant.includes(s), s);
  });

  it("handler: returns the checklist with its cost; refuses outside BGA cases", async () => {
    const s = stub([{ content: [...BLOCKS, { type: "text", text: reply({ rows: [row("google_profile", "needs_work", [{ url: GOOGLE, quote: "Permanently closed" }], { signal: "google_profile_closed_or_missing" })] }) }], stop_reason: "end_turn", usage: { input_tokens: 40000, output_tokens: 3000, server_tool_use: { web_search_requests: 5 } } }]);
    try {
      const j = await (await handleReadMarketing(req({ contactId: "c1" }), env, { checkPassword })).json();
      assert.equal(j.success, true);
      assert.deepEqual(j.signals, ["google_profile_closed_or_missing"]);
      assert.equal(j.cost_usd, 0.215);
      const body = JSON.parse(s.calls.at(-1).init.body);
      assert.equal(body.system, MARKETING_SYSTEM);
    } finally {
      s.restore();
    }
    const s2 = stub([], { id: "c1", tags: [], companyName: "X" });
    try {
      assert.equal((await handleReadMarketing(req({ contactId: "c1" }), env, { checkPassword })).status, 400);
    } finally {
      s2.restore();
    }
    assert.equal((await handleReadMarketing(new Request("https://x", { method: "POST", body: "{}" }), env, { checkPassword })).status, 401);
  });
});
