// BGA Copilot — "The business online" (src/bga_copilot/case_online.js).
import { describe, it } from "node:test";
import assert from "node:assert/strict";

import { gradeOf, handleReadOnline, parseOnlineReply, scrub, cleanOnlineBody, ownerName, onlineRequest, seenPages, finalText, readBlocks, lookupFacts, onlineTools, normUrl, MAX_SEARCHES } from "../src/bga_copilot/case_online.js";
import { isAllowlisted } from "../src/portal_pass.js";

const env = { CONSOLE_PASSWORD: "pw", ANTHROPIC_API_KEY: "k", GHL_API_KEY: "g", GHL_LOCATION_ID: "loc" };
const checkPassword = (r) => r.headers.get("x-console-password") === "pw";
const req = (body) => new Request("https://x/asksolomon/case/read-online", { method: "POST", headers: { "x-console-password": "pw", "content-type": "application/json" }, body: JSON.stringify(body) });

const SEARCH = { type: "web_search_tool_result", tool_use_id: "s1", content: [
  { type: "web_search_result", url: "https://www.pivotsolar.com/", title: "Pivot Solar", encrypted_content: "x" },
  { type: "web_search_result", url: "https://www.facebook.com/pivotsolar", title: "Pivot Solar | Facebook", encrypted_content: "y" },
] };
const FETCH = { type: "web_fetch_tool_result", tool_use_id: "f1", content: { type: "web_fetch_result", url: "https://pivotsolar.com", content: { type: "document", source: { type: "text", media_type: "text/plain", data: "Pivot Solar installs residential   solar across Central Texas since 2016." }, title: "Pivot Solar home" } } };
const BLOCKS = [{ type: "text", text: "Looking {it} up." }, { type: "server_tool_use", id: "s1", name: "web_search", input: { query: "pivot solar" } }, SEARCH, { type: "server_tool_use", id: "f1", name: "web_fetch", input: { url: "https://pivotsolar.com" } }, FETCH];

function reply(obj) { return JSON.stringify(obj); }

function stub(responses, contact = { id: "c1", tags: ["bga_staff_case"], companyName: "Pivot Solar", city: "Austin", state: "TX", firstName: "Tye", lastName: "Jefferson" }) {
  const calls = [];
  const orig = globalThis.fetch;
  globalThis.fetch = async (url, init) => {
    calls.push({ url: String(url), init });
    if (String(url).includes("/contacts/")) return new Response(JSON.stringify({ contact }), { status: 200 });
    const next = responses.shift();
    return new Response(JSON.stringify(next), { status: 200 });
  };
  return { calls, restore: () => (globalThis.fetch = orig) };
}

describe("case workspace: the business online", () => {
  it("is allowed for the portal, POST only", () => {
    assert.equal(isAllowlisted("/asksolomon/case/read-online", "POST"), true);
    assert.equal(isAllowlisted("/asksolomon/case/read-online", "GET"), false);
  });

  it("caps searches and fetches, direct calls, located near the business", () => {
    const [s, f] = onlineTools({ city: "Austin", state: "TX" });
    assert.equal(s.type, "web_search_20260209");
    assert.equal(s.max_uses, MAX_SEARCHES);
    assert.deepEqual(s.allowed_callers, ["direct"]);
    assert.deepEqual(s.user_location, { type: "approximate", country: "US", city: "Austin", region: "TX" });
    assert.equal(f.type, "web_fetch_20260209");
    assert.ok(f.max_uses > 0 && f.max_content_tokens > 0);
    assert.equal(onlineTools({}).at(0).user_location, undefined);
  });

  it("property and filing readings keep their street address; others don't", () => {
    const page = { type: "web_fetch_tool_result", tool_use_id: "f3", content: { type: "web_fetch_result", url: "https://appraiser.county.test/parcel/1", content: { type: "document", source: { type: "text", media_type: "text/plain", data: "Owner of record: Pivot Solar LLC. Situs: 1200 N Lamar Blvd, Austin TX. Assessed value $410,000." } } } };
    const out = parseOnlineReply(reply({ readings: [
      { kind: "assets", url: "https://appraiser.county.test/parcel/1", match: "sure", facts: [{ fact: "Pivot Solar LLC owns 1200 N Lamar Blvd, assessed at $410,000.", quote: "Owner of record: Pivot Solar LLC" }] },
      { kind: "website", url: "https://pivotsolar.com", facts: [{ fact: "Office at 1200 N Lamar Blvd.", quote: "Central Texas since 2016" }] },
    ] }), seenPages([...BLOCKS, page]));
    assert.equal(out.readings[0].kind, "assets");
    assert.equal(scrub("Parcel 0123456789, instrument 2019-004512, Loan: 250,000, owner email a@b.co, SSN 123-45-6789", true), "Parcel 0123456789, instrument 2019-004512, Loan: 250,000, owner email [email removed], SSN [ID removed]");
    assert.equal(scrub("EIN 841446199 and EIN 84-1446199"), "EIN 841446199 and EIN 84-1446199");
    assert.ok(out.readings[0].facts[0].fact.includes("1200 N Lamar Blvd"));
    assert.ok(!out.readings[1].facts[0].fact.includes("Lamar"));
  });

  it("looks up by the business address from HighLevel", () => {
    const f = lookupFacts({ companyName: "Pivot Solar", address1: "1200 N Lamar Blvd", postalCode: "78703" }, { business_name: "", website: "", city: "", state: "", owner: "", address: "", industry: "" });
    assert.equal(f.address, "1200 N Lamar Blvd 78703");
    assert.ok(onlineRequest(f).includes("Business address: 1200 N Lamar Blvd 78703"));
  });

  it("hints never carry an SSN, date of birth or other identifier", () => {
    const c = cleanOnlineBody({ contactId: "c1", hints: { owner: "Brandon M. Trotter, 100% owner, DOB 11/11/1978, SSN 495-94-1244.", business_name: "Pivot Solar LLC, EIN 84-1446199", industry: "SSN 495-94-1244", city: "Austin" } });
    assert.equal(c.hints.owner, "Brandon M. Trotter");
    assert.equal(c.hints.business_name, "Pivot Solar LLC, EIN 84-1446199"); // a business EIN is public
    assert.equal(c.hints.industry, "");
    assert.equal(c.hints.city, "Austin");
    assert.equal(ownerName("SSN 495-94-1244"), "");
  });

  it("portal hints win over the HighLevel contact", () => {
    const f = lookupFacts({ companyName: "Old Name", website: "old.com", firstName: "Tye", lastName: "Jefferson" }, { business_name: "Pivot Solar LLC", website: "", city: "", state: "", owner: "", address: "", industry: "" });
    assert.equal(f.business_name, "Pivot Solar LLC");
    assert.equal(f.website, "old.com");
    assert.equal(f.owner, "Tye Jefferson");
  });

  it("keeps only pages the tools returned; checks quotes on opened pages", () => {
    const pages = seenPages(BLOCKS);
    assert.equal(pages.size, 2);
    assert.equal(normUrl("https://www.PivotSolar.com/#top"), normUrl("https://pivotsolar.com"));
    const out = parseOnlineReply(reply({
      readings: [
        { kind: "website", title: "Pivot Solar site", url: "https://www.pivotsolar.com/", match: "sure", facts: [
          { fact: "Installs residential solar in Central Texas.", quote: "installs residential solar across Central Texas" },
          { fact: "Made-up claim.", quote: "largest installer in Texas" },
        ] },
        { kind: "social", title: "Facebook", url: "https://facebook.com/pivotsolar", match: "likely", facts: [{ fact: "Has a Facebook page.", quote: "Pivot Solar | Facebook" }, { fact: "No words given.", quote: "" }] },
        { kind: "filing", title: "Invented filing", url: "https://sos.state.tx.us/fake", facts: [{ fact: "LLC formed 2016.", quote: "x" }] },
      ],
      not_found: ["google", "nonsense"],
      summary: "Active site, light social.",
    }), pages);
    assert.equal(out.readings.length, 2);
    assert.deepEqual(out.readings[0].facts.map((f) => f.checked), [true]);
    assert.equal(out.readings[0].facts.length, 1);
    assert.equal(out.readings[1].facts[0].checked, false);
    // Not found is every kind with no reading, whatever the model said (it only said google).
    assert.deepEqual(out.not_found, ["google", "reviews", "filing", "assets"]);
  });

  it("keeps takeaways only when they rest on a kept reading", () => {
    const out = parseOnlineReply(reply({
      readings: [{ kind: "website", title: "Pivot Solar site", url: "https://www.pivotsolar.com/", match: "sure", facts: [{ fact: "Installs residential solar in Central Texas.", quote: "installs residential solar across Central Texas" }] }],
      summary: "Active site.",
      takeaways: [
        { point: "Active website with clear offers: a strength for marketing.", impact: "strength", for: "marketing", url: "https://pivotsolar.com" },
        { point: "Rests on an invented page.", impact: "risk", for: "capital", url: "https://sos.state.tx.us/fake" },
        { point: "Unknown impact becomes a question.", impact: "panic", for: "weird", url: "https://www.pivotsolar.com/" },
      ],
    }), seenPages(BLOCKS));
    assert.deepEqual(out.takeaways.map((t) => [t.impact, t.for]), [["strength", "marketing"], ["question", "other"]]);
    assert.equal(out.takeaways[0].url, out.readings[0].url); // the reading's own url
  });

  it("a fetched PDF can't be checked, so it yields nothing", () => {
    const pdf = { type: "web_fetch_tool_result", tool_use_id: "f2", content: { type: "web_fetch_result", url: "https://sos.state.tx.us/filing.pdf", content: { type: "document", source: { type: "base64", media_type: "application/pdf", data: "JVBER" } } } };
    const out = parseOnlineReply(reply({ readings: [{ kind: "filing", url: "https://sos.state.tx.us/filing.pdf", facts: [{ fact: "Active LLC.", quote: "Status: Active" }] }] }), seenPages([...BLOCKS, pdf]));
    assert.equal(out.readings.length, 0);
    assert.equal(parseOnlineReply(reply({ readings: [], summary: "Unsupported claim." }), seenPages(BLOCKS)).summary, "");
  });

  it("removes emails, phone numbers and street addresses, keeping the city", () => {
    const t = scrub("Call (512) 555-0134 or 512.555.0199, email tye@pivotsolar.com, office at 1200 N. Lamar Blvd, Suite 4, Austin, TX.");
    assert.ok(!/555|@|1200|Lamar/.test(t), t);
    assert.ok(t.includes("Austin, TX"));
    assert.equal(scrub("Founded in 2016 with 12 staff."), "Founded in 2016 with 12 staff.");
  });

  it("redacts identifiers in readings", () => {
    const pages = seenPages(BLOCKS);
    const out = parseOnlineReply(reply({ readings: [{ kind: "social", url: "https://www.facebook.com/pivotsolar", facts: [{ fact: "SSN 123-45-6789 shown, EIN 12-3456789 too.", quote: "Pivot Solar | Facebook" }] }] }), pages);
    assert.ok(!out.readings[0].facts[0].fact.includes("123-45-6789"));
    assert.ok(out.readings[0].facts[0].fact.includes("EIN 12-3456789"));
  });

  it("final answer is the text after the last tool block", () => {
    assert.equal(finalText([...BLOCKS, { type: "text", text: '{"readings":[]}' }]), '{"readings":[]}');
  });

  it("rebuilds blocks from a stream, including tool input and search count", async () => {
    const ev = (o) => `event: x\ndata: ${JSON.stringify(o)}\n\n`;
    const sse = [
      ev({ type: "content_block_start", index: 0, content_block: { type: "server_tool_use", id: "s1", name: "web_search", input: {} } }),
      ev({ type: "content_block_delta", index: 0, delta: { type: "input_json_delta", partial_json: '{"query":"pivot' } }),
      ev({ type: "content_block_delta", index: 0, delta: { type: "input_json_delta", partial_json: ' solar"}' } }),
      ev({ type: "content_block_stop", index: 0 }),
      ev({ type: "content_block_start", index: 1, content_block: SEARCH }),
      ev({ type: "content_block_stop", index: 1 }),
      ev({ type: "content_block_start", index: 2, content_block: { type: "text", text: "" } }),
      ev({ type: "content_block_delta", index: 2, delta: { type: "text_delta", text: '{"readings":' } }),
      ev({ type: "content_block_delta", index: 2, delta: { type: "text_delta", text: "[]}" } }),
      ev({ type: "message_delta", delta: { stop_reason: "end_turn" }, usage: { server_tool_use: { web_search_requests: 1 } } }),
    ].join("");
    const r = await readBlocks(new Response(sse));
    assert.equal(r.blocks.length, 3);
    assert.deepEqual(r.blocks[0].input, { query: "pivot solar" });
    assert.equal(r.blocks[1].content[0].encrypted_content, "x");
    assert.equal(r.searches, 1);
    assert.equal(r.stopReason, "end_turn");
    assert.equal(finalText(r.blocks), '{"readings":[]}');
  });

  it("handler: resumes a paused turn by sending the content back, then answers", async () => {
    const answer = reply({ readings: [{ kind: "website", url: "https://pivotsolar.com", match: "sure", facts: [{ fact: "Since 2016.", quote: "Central Texas since 2016" }] }], not_found: [], summary: "OK." });
    const s = stub([
      { content: BLOCKS, stop_reason: "pause_turn", usage: { server_tool_use: { web_search_requests: 2 } } },
      { content: [{ type: "text", text: answer }], stop_reason: "end_turn", usage: { server_tool_use: { web_search_requests: 1 } } },
    ]);
    try {
      const res = await handleReadOnline(req({ contactId: "c1" }), env, { checkPassword, fetchImpl: globalThis.fetch });
      const data = await res.json();
      assert.equal(res.status, 200, JSON.stringify(data));
      assert.equal(data.readings.length, 1);
      assert.equal(data.searches, 3);
      assert.equal(data.looked_up.business_name, "Pivot Solar");
      const claude = s.calls.filter((c) => c.url.includes("anthropic"));
      assert.equal(claude.length, 2);
      const second = JSON.parse(claude[1].init.body);
      assert.equal(second.messages[1].role, "assistant");
      assert.equal(second.messages[1].content.length, BLOCKS.length);
      assert.equal(second.tools[0].max_uses, MAX_SEARCHES);
    } finally {
      s.restore();
    }
  });

  it("handler: refuses without a business name or website, and outside BGA cases", async () => {
    let s = stub([], { id: "c1", tags: ["bga_staff_case"] });
    try {
      const res = await handleReadOnline(req({ contactId: "c1" }), env, { checkPassword, fetchImpl: globalThis.fetch });
      assert.equal(res.status, 400);
    } finally { s.restore(); }
    s = stub([], { id: "c1", tags: [], companyName: "X" });
    try {
      const res = await handleReadOnline(req({ contactId: "c1" }), env, { checkPassword, fetchImpl: globalThis.fetch });
      assert.equal(res.status, 400);
      assert.equal(s.calls.filter((c) => c.url.includes("anthropic")).length, 0);
    } finally { s.restore(); }
  });

  it("handler: 401 without the password", async () => {
    const r = new Request("https://x/asksolomon/case/read-online", { method: "POST", body: "{}" });
    const res = await handleReadOnline(r, env, { checkPassword, fetchImpl: async () => { throw new Error("no"); } });
    assert.equal(res.status, 401);
  });
});

describe("the business online: evidence rules", () => {
  const fetched = (id, url, data) => [
    { type: "server_tool_use", id, name: "web_fetch", input: { url } },
    { type: "web_fetch_tool_result", tool_use_id: id, content: { type: "web_fetch_result", url, content: { type: "document", source: { type: "text", media_type: "text/plain", data } } } },
  ];
  const SUNBIZ = fetched("f9", "https://search.sunbiz.org/Inquiry/detail/1", "Pivot Solar LLC. Foreign Limited Liability. Status ACTIVE. Filed 10/05/2026. Registered agent 3316 NW 6th St, Cape Coral, FL 33993.");
  const GOOGLE = fetched("f8", "https://www.google.com/maps/place/Pivot+Solar", "Pivot Solar. Permanently closed. 5.0 (4 reviews).");
  const FB = fetched("f7", "https://www.facebook.com/pivotsolar", "Pivot Solar. 98 followers. Installs in both Kansas and Missouri.");
  const REFUSED = [
    { type: "server_tool_use", id: "f6", name: "web_fetch", input: { url: "https://www.sos.ks.gov/business/search" } },
    { type: "web_fetch_tool_result", tool_use_id: "f6", content: { type: "web_fetch_tool_error", error_code: "url_not_accessible" } },
  ];
  const LISTED = { type: "web_search_tool_result", tool_use_id: "s2", content: [{ type: "web_search_result", url: "https://www.yelp.test/biz/pivot-solar", title: "Pivot Solar - Yelp", encrypted_content: "z" }] };
  const pages = () => seenPages([...BLOCKS, LISTED, ...SUNBIZ, ...GOOGLE, ...FB, ...REFUSED]);

  it("grades each reading by how it was checked, and dates it", () => {
    const out = parseOnlineReply(reply({ readings: [
      { kind: "filing", url: "https://search.sunbiz.org/Inquiry/detail/1", grade: "opened", as_of: "10/05/2026", facts: [{ fact: "Active foreign LLC.", quote: "Status ACTIVE" }] },
      { kind: "website", url: "https://pivotsolar.com", grade: "official", facts: [{ fact: "Installs solar.", quote: "installs residential solar" }] },
      { kind: "social", url: "https://www.facebook.com/pivotsolar", grade: "mirror", facts: [{ fact: "98 followers.", quote: "98 followers" }] },
      { kind: "other", url: "https://www.pivotsolar.com/", facts: [{ fact: "A listing.", quote: "Pivot Solar" }] },
    ] }), pages());
    // Official only for a registry page that was opened; the model can't promote the business's own site.
    assert.deepEqual(out.readings.map((r) => r.grade), ["official", "opened", "mirror", "opened"]);
    assert.equal(out.readings[0].as_of, "10/05/2026");
  });

  it("only government namespaces under .us are official; any private .us site is not", () => {
    const pg = (url) => ({ url, opened: true });
    assert.equal(gradeOf(pg("https://propertyrecords.us/parcel/1"), "mirror"), "mirror");
    assert.equal(gradeOf(pg("https://homes-listing.us/x"), "official"), "opened");
    assert.equal(gradeOf(pg("https://www.sos.state.tx.us/corp"), "opened"), "official");
    assert.equal(gradeOf(pg("https://appraiser.co.johnson.ks.us/1"), "opened"), "official");
    assert.equal(gradeOf(pg("https://www.ksrevenue.gov/x"), "opened"), "official");
    assert.equal(gradeOf(pg("https://search.sunbiz.org/x"), "opened"), "official");
    assert.equal(gradeOf(pg("https://notsunbiz.org/x"), "opened"), "opened");
    // A government namespace can be the whole host name.
    assert.equal(gradeOf(pg("https://co.johnson.ks.us/parcel/1"), "opened"), "official");
    assert.equal(gradeOf(pg("https://www.state.nj.us/x"), "opened"), "official");
    assert.equal(gradeOf(pg("https://notstate.nj.us/x"), "opened"), "opened");
  });

  it("a page seen only in search results is graded a listing", () => {
    const out = parseOnlineReply(reply({ readings: [{ kind: "social", url: "https://www.facebook.com/pivotsolar", facts: [{ fact: "On Facebook.", quote: "Pivot Solar | Facebook" }] }] }), seenPages(BLOCKS));
    assert.equal(out.readings[0].grade, "listing");
  });

  it("right box, right source: Facebook facts never fill the Google profile", () => {
    const out = parseOnlineReply(reply({ readings: [
      { kind: "google", url: "https://www.facebook.com/pivotsolar", facts: [{ fact: "98 followers.", quote: "98 followers" }] },
      { kind: "google", url: "https://www.google.com/maps/place/Pivot+Solar", facts: [{ fact: "Google marks it permanently closed.", quote: "Permanently closed" }] },
      { kind: "google", url: "https://pivotsolar.com", facts: [{ fact: "Installs solar.", quote: "installs residential solar" }] },
    ] }), pages());
    assert.deepEqual(out.readings.map((r) => r.kind), ["social", "google", "other"]);
  });

  it("one fact, one box: the same words on two sites count once", () => {
    const dup = fetched("f5", "https://ecohome.test/pivot", "Reviews: Pivot Solar. Permanently closed. 5.0 (4 reviews).");
    const out = parseOnlineReply(reply({ readings: [
      { kind: "google", url: "https://www.google.com/maps/place/Pivot+Solar", facts: [{ fact: "5.0 from 4 reviews.", quote: "5.0 (4 reviews)" }] },
      { kind: "reviews", url: "https://ecohome.test/pivot", facts: [{ fact: "5.0 from 4 reviews.", quote: "5.0 (4 reviews)" }] },
    ], takeaways: [{ point: "Four five-star reviews, but old.", impact: "opportunity", for: "marketing", url: "https://ecohome.test/pivot" }] }), seenPages([...GOOGLE, ...dup]));
    assert.equal(out.readings.length, 1);
    assert.ok(!out.not_found.includes("reviews")); // found, then counted once: not "not found"
    // Its takeaway follows the fact to the page that kept it.
    assert.deepEqual(out.takeaways.map((t) => t.url), ["https://www.google.com/maps/place/Pivot+Solar"]);
    // A takeaway from a page that may not be this business stays a question after it moves.
    const unsure = parseOnlineReply(reply({ readings: [
      { kind: "google", url: "https://www.google.com/maps/place/Pivot+Solar", match: "sure", facts: [{ fact: "5.0 from 4 reviews.", quote: "5.0 (4 reviews)" }] },
      { kind: "reviews", url: "https://ecohome.test/pivot", match: "unsure", facts: [{ fact: "5.0 from 4 reviews.", quote: "5.0 (4 reviews)" }] },
    ], takeaways: [{ point: "Strong reviews.", impact: "strength", for: "marketing", url: "https://ecohome.test/pivot" }] }), seenPages([...GOOGLE, ...dup]));
    assert.deepEqual(unsure.takeaways.map((t) => t.impact), ["question"]);
    // A page whose repeats landed on two different pages stays itself: its takeaway keeps its own source.
    const third = fetched("f3", "https://yelp.test/pivot", "Pivot Solar. Missed two appointments. 5.0 (4 reviews).");
    const split = fetched("f2", "https://bbb.test/pivot", "Missed two appointments.");
    const spread = parseOnlineReply(reply({ readings: [
      { kind: "google", url: "https://www.google.com/maps/place/Pivot+Solar", match: "sure", facts: [{ fact: "5.0 from 4 reviews.", quote: "5.0 (4 reviews)" }] },
      { kind: "reviews", url: "https://bbb.test/pivot", match: "sure", facts: [{ fact: "Missed appointments.", quote: "Missed two appointments." }] },
      { kind: "reviews", url: "https://yelp.test/pivot", match: "sure", facts: [{ fact: "Missed appointments.", quote: "Missed two appointments." }, { fact: "5.0 from 4 reviews.", quote: "5.0 (4 reviews)" }] },
    ], takeaways: [{ point: "Reviews mention missed appointments.", impact: "risk", for: "operations", url: "https://yelp.test/pivot" }] }), seenPages([...GOOGLE, ...split, ...third]));
    assert.deepEqual(spread.takeaways.map((t) => t.url), ["https://yelp.test/pivot"]);
    // A repeat stays with the page that is surely this business, even when a page that may not be is listed first.
    const other = fetched("f1b", "https://maps.example.test/pivot-energy", "Pivot Energy. Permanently closed.");
    const mixed = parseOnlineReply(reply({ readings: [
      { kind: "reviews", url: "https://maps.example.test/pivot-energy", match: "unsure", facts: [{ fact: "Closed.", quote: "Permanently closed." }] },
      { kind: "google", url: "https://www.google.com/maps/place/Pivot+Solar", match: "sure", facts: [{ fact: "Closed.", quote: "Permanently closed." }] },
    ], takeaways: [{ point: "Google marks it closed.", impact: "risk", for: "marketing", url: "https://www.google.com/maps/place/Pivot+Solar" }] }), seenPages([...GOOGLE, ...other]));
    assert.deepEqual(mixed.takeaways.map((t) => [t.url, t.impact]), [["https://www.google.com/maps/place/Pivot+Solar", "risk"]]);
  });

  it("a repeated fact stays with the strongest page, not the first one listed", () => {
    const dir = { type: "web_search_tool_result", tool_use_id: "s3", content: [{ type: "web_search_result", url: "https://bizdirectory.test/pivot", title: "Status ACTIVE Pivot Solar", encrypted_content: "q" }] };
    const out = parseOnlineReply(reply({ readings: [
      { kind: "filing", url: "https://bizdirectory.test/pivot", facts: [{ fact: "The LLC is active.", quote: "Status ACTIVE" }] },
      { kind: "filing", url: "https://search.sunbiz.org/Inquiry/detail/1", facts: [{ fact: "The LLC is active.", quote: "Status ACTIVE" }] },
    ] }), seenPages([dir, ...SUNBIZ]));
    assert.deepEqual(out.readings.map((r) => [r.url, r.grade]), [["https://search.sunbiz.org/Inquiry/detail/1", "official"]]);
  });

  it("the same short words on two records are two facts: an LLC and its DBA can both say ACTIVE", () => {
    const dba = fetched("f4", "https://search.sunbiz.org/Inquiry/fictitious/2", "Fictitious name Sun Pivot. Owner Pivot Solar LLC. Status ACTIVE.");
    const out = parseOnlineReply(reply({ readings: [
      { kind: "filing", url: "https://search.sunbiz.org/Inquiry/detail/1", facts: [{ fact: "The LLC is active.", quote: "Status ACTIVE" }] },
      { kind: "filing", url: "https://search.sunbiz.org/Inquiry/fictitious/2", facts: [{ fact: "The DBA Sun Pivot is active.", quote: "Status ACTIVE" }] },
    ] }), seenPages([...SUNBIZ, ...dba]));
    assert.equal(out.readings.length, 2);
  });

  it("caps what a takeaway can claim by its page: listings, unsure matches, ownership from a filing", () => {
    const out = parseOnlineReply(reply({
      readings: [
        { kind: "filing", url: "https://search.sunbiz.org/Inquiry/detail/1", match: "sure", facts: [{ fact: "Agent at Cape Coral.", quote: "Registered agent" }] },
        { kind: "social", url: "https://www.facebook.com/pivotsolar", match: "unsure", facts: [{ fact: "98 followers.", quote: "98 followers" }] },
        { kind: "reviews", url: "https://www.yelp.test/biz/pivot-solar", match: "sure", facts: [{ fact: "On Yelp.", quote: "Pivot Solar - Yelp" }] },
        { kind: "google", url: "https://www.google.com/maps/place/Pivot+Solar", match: "sure", facts: [{ fact: "Closed.", quote: "Permanently closed" }] },
      ],
      takeaways: [
        { point: "The Cape Coral address could be an asset.", impact: "opportunity", for: "capital", url: "https://search.sunbiz.org/Inquiry/detail/1" },
        { point: "An active Facebook audience.", impact: "strength", for: "marketing", url: "https://www.facebook.com/pivotsolar" },
        { point: "No reviews anywhere.", impact: "risk", for: "marketing", url: "https://www.yelp.test/biz/pivot-solar" },
        { point: "Google marks the profile permanently closed.", impact: "risk", for: "marketing", url: "https://www.google.com/maps/place/Pivot+Solar" },
        { point: "Google marks the profile permanently closed.", impact: "risk", for: "marketing", url: "https://www.google.com/maps/place/Pivot+Solar" },
      ],
    }), pages());
    assert.deepEqual(out.takeaways.map((t) => t.impact), ["question", "question", "question", "risk"]); // and the repeat dropped
  });

  it("hands pages that refused an automated read to the advisor, with what to look for", () => {
    const out = parseOnlineReply(reply({
      readings: [{ kind: "website", url: "https://pivotsolar.com", facts: [{ fact: "Installs solar.", quote: "installs residential solar" }] }],
      check_by_hand: [
        { url: "https://www.sos.ks.gov/business/search", why: "Asks for a human check", look_for: "Is the Kansas LLC in good standing?" },
        { url: "https://invented.test/never-seen", why: "x", look_for: "y" },
        { url: "https://pivotsolar.com", why: "The quote form loads but can't be run", look_for: "z" },
      ],
    }), pages());
    // A page that gave a reading but still needs a person (a form that loads but can't be run) stays on the list.
    assert.deepEqual(out.check_by_hand, [
      { url: "https://www.sos.ks.gov/business/search", why: "Asks for a human check", look_for: "Is the Kansas LLC in good standing?" },
      { url: "https://pivotsolar.com", why: "The quote form loads but can't be run", look_for: "z" },
    ]);
    // A refused page is handed over even when the model forgot to.
    const quiet = parseOnlineReply(reply({ readings: [{ kind: "website", url: "https://pivotsolar.com", facts: [{ fact: "Installs solar.", quote: "installs residential solar" }] }] }), pages());
    assert.equal(quiet.check_by_hand[0].url, "https://www.sos.ks.gov/business/search");
  });

  it("'not found' says what was checked", () => {
    const out = parseOnlineReply(reply({
      readings: [{ kind: "website", url: "https://pivotsolar.com", facts: [{ fact: "Installs solar.", quote: "installs residential solar" }] }],
      not_found: [{ kind: "reviews", checked: "Google Maps for Pivot Solar Leawood, Yelp, BBB" }, { kind: "website", checked: "ignored: it was found" }, "google"],
    }), pages());
    assert.deepEqual(out.not_found_checked, { reviews: "Google Maps for Pivot Solar Leawood, Yelp, BBB" });
    assert.ok(out.not_found.includes("google"));
  });

  it("reports the tokens and an estimated cost for the run", async () => {
    const { lookupCost } = await import("../src/bga_copilot/case_online.js");
    assert.equal(lookupCost({ input: 100000, output: 4000, cache_write: 0, cache_read: 0 }, 10), 0.46);
    const s = stub([{ content: [...BLOCKS, { type: "text", text: reply({ readings: [{ kind: "website", url: "https://pivotsolar.com", facts: [{ fact: "Installs solar.", quote: "installs residential solar" }] }] }) }], stop_reason: "end_turn", usage: { input_tokens: 50000, output_tokens: 2000, server_tool_use: { web_search_requests: 4 } } }]);
    try {
      const j = await (await handleReadOnline(req({ contactId: "c1" }), env, { checkPassword })).json();
      assert.deepEqual(j.usage, { input: 50000, output: 2000, cache_write: 0, cache_read: 0 });
      assert.equal(j.cost_usd, 0.22);
    } finally {
      s.restore();
    }
  });

  it("the prompt carries the evidence rules", async () => {
    const { ONLINE_SYSTEM, MAX_FETCHES } = await import("../src/bga_copilot/case_online.js");
    for (const rule of ["Open the page before it counts", "None found\" is not \"none exist", "Right box, right source", "Never get past a human check", "Contradictions are findings", "The business's own claims are claims"]) assert.ok(ONLINE_SYSTEM.includes(rule), rule);
    assert.equal(MAX_FETCHES, 11);
  });
});

describe("the business online: identity and standing", () => {
  const fetched = (id, url, data) => [
    { type: "server_tool_use", id, name: "web_fetch", input: { url } },
    { type: "web_fetch_tool_result", tool_use_id: id, content: { type: "web_fetch_result", url, content: { type: "document", source: { type: "text", media_type: "text/plain", data } } } },
  ];
  const SUNBIZ = "https://search.sunbiz.org/Inquiry/detail/1";
  const CONTACT = "https://pivotsolar.com/contact";
  const GOOGLE = "https://www.google.com/maps/place/Pivot+Solar";
  const DBPR = "https://www.myfloridalicense.com/wl11.asp?name=Pivot+Solar";
  const OTHER = "https://pivot.solar/";
  const LISTED = "https://www.bizdirectory.test/pivot-solar";
  const pages = () =>
    seenPages([
      ...fetched("i1", SUNBIZ, "PIVOT SOLAR LLC. Foreign Limited Liability Company. Status ACTIVE. Filed 10/05/2026. Registered agent Brandon Trotter. Document W26000136621 rejected 10/06/2026."),
      ...fetched("i2", CONTACT, "Contact us: 5003 W. 112th St., Leawood, KS 66211. Call 949-991-3163. Copyright 2026."),
      ...fetched("i3", GOOGLE, "Pivot Solar. Permanently closed. (913) 210-5120. 5003 W 112th St, Leawood. Newest review 4 years ago, 2022."),
      ...fetched("i4", DBPR, "Search results: 0 records found for Pivot Solar."),
      ...fetched("i5", OTHER, "Colorado Home Solar & Battery Storage."),
      { type: "web_search_tool_result", tool_use_id: "s9", content: [{ type: "web_search_result", url: LISTED, title: "Pivot Solar LLC Kansas, formed June 2021", encrypted_content: "q" }] },
    ]);
  const id = (identity) => parseOnlineReply(reply({ readings: [], identity }), pages()).identity;

  it("keeps a registration only from a page that carries its words, graded and with its filings", () => {
    const out = id({
      legal_name: "Pivot Solar LLC",
      registrations: [
        { state: "Florida", name: "PIVOT SOLAR LLC", kind: "foreign", status: "Active", filed: "10/05/2026", agent: "Brandon Trotter", filings: [{ what: "rejected", date: "10/06/2026", note: "Document W26000136621" }], url: SUNBIZ, quote: "Status ACTIVE" },
        { state: "Florida", name: "PIVOT SOLAR LLC", kind: "foreign", status: "Inactive", url: SUNBIZ, quote: "Status INACTIVE" },
        { state: "Kansas", name: "Pivot Solar LLC", kind: "home", status: "Forfeited", url: "https://made.up/ks", quote: "Forfeited" },
      ],
    });
    assert.equal(out.registrations.length, 1);
    assert.equal(out.registrations[0].grade, "official");
    assert.equal(out.registrations[0].kind, "foreign");
    assert.deepEqual(out.registrations[0].filings, [{ what: "rejected", date: "10/06/2026", note: "Document W26000136621" }]);
    assert.equal(out.legal_name, "Pivot Solar LLC");
  });

  it("a legal name no kept record shows is left out", () => {
    const out = id({ legal_name: "Pivot Holdings Inc", registrations: [{ state: "Florida", name: "PIVOT SOLAR LLC", url: SUNBIZ, quote: "Status ACTIVE" }] });
    assert.equal(out.legal_name, "");
  });

  it("every address and phone, with only the opened pages that show it, two spellings as one row", () => {
    const out = id({
      contacts: [
        { type: "phone", value: "(949) 991-3163", where: [{ url: CONTACT, label: "Contact page" }, { url: GOOGLE, label: "Google profile" }] },
        { type: "phone", value: "913.210.5120", where: [{ url: GOOGLE, label: "Google profile" }, { url: LISTED, label: "Directory" }] },
        { type: "address", value: "5003 W 112th St, Leawood, KS 66211", where: [{ url: GOOGLE, label: "Google profile" }] },
        { type: "address", value: "5003 W. 112th St., Leawood", where: [{ url: CONTACT, label: "Contact page" }] },
        { type: "address", value: "11184 Antioch Rd, Suite 152", where: [{ url: CONTACT, label: "Contact page" }, { url: LISTED }] },
        { type: "phone", value: "555-123-4567", where: [{ url: "https://made.up/" }] },
      ],
    });
    assert.deepEqual(
      out.contacts.map((c) => [c.type, c.value, c.where.map((w) => w.label)]),
      [
        ["phone", "(949) 991-3163", ["Contact page"]],
        ["phone", "913.210.5120", ["Google profile"]],
        ["address", "5003 W 112th St, Leawood, KS 66211", ["Google profile", "Contact page"]],
      ],
    );
  });

  it("addresses on one street line in different cities, ZIP codes or suites stay separate rows", async () => {
    const { sameAddress, phoneKey } = await import("../src/bga_copilot/case_online.js");
    assert.equal(sameAddress("123 Main St, Miami, FL 33101", "123 Main St, Orlando, FL 32801"), false);
    assert.equal(sameAddress("123 Main St, FL 33101", "123 Main St, FL 32801"), false);
    assert.equal(sameAddress("11184 Antioch Rd, Suite 152, Overland Park, KS", "11184 Antioch Rd, Suite 160, Overland Park, KS"), false);
    assert.equal(sameAddress("5003 W 112th St, Leawood, KS 66211", "5003 W. 112th St., Leawood"), true);
    assert.equal(sameAddress("5003 W 112th St, KS 66211", "5003 W 112th St, Leawood, KS 66211"), true);
    assert.equal(phoneKey("(913) 210-5120 ext. 123"), "9132105120");
    const two = parseOnlineReply(reply({ readings: [], identity: { contacts: [
      { type: "address", value: "123 Main St, Miami, FL", where: [{ url: "https://a.test/" }] },
      { type: "address", value: "123 Main St, Orlando, FL", where: [{ url: "https://b.test/" }] },
    ] } }), seenPages([...fetched("m1", "https://a.test/", "Visit 123 Main St, Miami, FL."), ...fetched("m2", "https://b.test/", "Visit 123 Main St, Orlando, FL.")])).identity;
    assert.deepEqual(two.contacts.map((c) => [c.value, c.where.map((w) => w.url)]), [["123 Main St, Miami, FL", ["https://a.test/"]], ["123 Main St, Orlando, FL", ["https://b.test/"]]]);
    // A phone with an extension still matches the page that shows it.
    const ext = parseOnlineReply(reply({ readings: [], identity: { contacts: [{ type: "phone", value: "(913) 210-5120 ext. 123", where: [{ url: "https://a.test/" }] }] } }), seenPages(fetched("m3", "https://a.test/", "Call (913) 210-5120 ext. 123 today."))).identity;
    assert.equal(ext.contacts.length, 1);
  });

  it("the timeline runs oldest first, dated events only, and a reading needs a trail", () => {
    const out = id({
      timeline: [
        { date: "10/05/2026", event: "Florida foreign registration filed.", url: SUNBIZ, quote: "Filed 10/05/2026" },
        { date: "2022", event: "Newest Google review.", url: GOOGLE, quote: "Newest review 4 years ago, 2022" },
        { date: "June 2021", event: "Kansas LLC formed (directory).", url: LISTED, quote: "formed June 2021" },
        { date: "recently", event: "Website relaunched.", url: CONTACT, quote: "Copyright 2026" },
        { date: "2026", event: "Website says 2026.", url: CONTACT, quote: "Copyright 1999" },
      ],
      reading: "restart",
      reading_why: "Reviews stop in 2022; a new Florida filing in October 2026.",
    });
    assert.deepEqual(out.timeline.map((t) => [t.date, t.grade]), [["June 2021", "listing"], ["2022", "opened"], ["10/05/2026", "official"]]);
    assert.equal(out.reading, "restart");
    assert.ok(out.reading_why.includes("2022"));
    // One event, or only search listings, is no trail: the reading is unclear and gives no reason.
    const thin = id({ timeline: [{ date: "June 2021", event: "Formed.", url: LISTED, quote: "formed June 2021" }, { date: "2021", event: "Listed.", url: LISTED, quote: "Kansas" }], reading: "restart", reading_why: "Old." });
    assert.equal(thin.reading, "unclear");
    assert.equal(thin.reading_why, "");
    assert.equal(id({ timeline: [{ date: "2022", event: "Review.", url: GOOGLE, quote: "2022" }], reading: "going_concern" }).reading, "unclear");
    assert.equal(id({ timeline: [{ date: "2022", event: "Review.", url: GOOGLE, quote: "2022" }, { date: "10/05/2026", event: "Filed.", url: SUNBIZ, quote: "Filed 10/05/2026" }], reading: "thriving" }).reading, "unclear");
  });

  it("a long timeline keeps when it started, the newest activity, and an opened page for the reading", () => {
    const old = Array.from({ length: 13 }, (_, i) => ({ date: String(2000 + i), event: `Listed ${2000 + i}.`, url: LISTED, quote: "Kansas" }));
    const out = id({ timeline: [...old, { date: "1999", event: "Formed.", url: LISTED, quote: "Kansas" }, { date: "10/05/2026", event: "Florida filing.", url: SUNBIZ, quote: "Filed 10/05/2026" }], reading: "restart", reading_why: "Quiet, then a new filing." });
    assert.equal(out.timeline.length, 12);
    assert.equal(out.timeline[0].date, "1999");
    assert.equal(out.timeline.at(-1).date, "10/05/2026");
    assert.equal(out.reading, "restart");
    // Only listings among the newest: the newest opened page still comes in.
    const many = Array.from({ length: 14 }, (_, i) => ({ date: String(2010 + i), event: `Listed ${2010 + i}.`, url: LISTED, quote: "Kansas" }));
    const kept = id({ timeline: [{ date: "2005", event: "Review on Google.", url: GOOGLE, quote: "2022" }, ...many], reading: "going_concern" });
    assert.equal(kept.timeline.length, 12);
    assert.ok(kept.timeline.some((t) => t.grade !== "listing"));
    assert.equal(kept.reading, "going_concern");
  });

  it("a licence is 'none found' only after an opened search, and 'found' only with the board's words", () => {
    const out = id({
      licenses: [
        { state: "Florida", board: "DBPR Construction Industry Licensing Board", required: "state", found: "no", url: DBPR, quote: "0 records found for Pivot Solar", note: "Searched organization name Pivot Solar" },
        { state: "Florida", board: "DBPR, form only", required: "state", found: "no", url: DBPR, note: "Opened the form" },
        { state: "Kansas", board: "Local city or county", required: "local", found: "no", note: "Not searched" },
        { state: "Florida", board: "DBPR", required: "state", found: "yes", url: DBPR, quote: "License CVC57012 active" },
        { state: "Missouri", board: "", required: "maybe", found: "sure", url: "https://made.up/mo" },
      ],
    });
    assert.deepEqual(out.licenses.map((l) => [l.state, l.required, l.found, l.grade]), [["Florida", "state", "no", "official"], ["Florida", "state", "not_checked", "official"], ["Kansas", "local", "not_checked", ""], ["Florida", "state", "not_checked", "official"], ["Missouri", "unknown", "not_checked", ""]]);
  });

  it("same-name businesses rest on a page the tools returned, and carry no contact details", () => {
    const out = id({ same_name: [{ name: "Pivot Solar (Colorado)", url: OTHER, area: "Colorado", why: "Same name, call 303-555-0100." }, { name: "Pivot Energy", url: "https://made.up/pivot-energy", area: "Denver" }] });
    assert.equal(out.same_name.length, 1);
    assert.equal(out.same_name[0].grade, "opened");
    assert.ok(!out.same_name[0].why.includes("303"));
  });

  it("nothing that passed the checks is no section at all", () => {
    assert.equal(id({ registrations: [{ state: "Kansas", url: "https://made.up/ks", quote: "x" }], reading: "restart" }), null);
    assert.equal(parseOnlineReply(reply({ readings: [] }), pages()).identity, null);
  });

  it("the lookup returns it, and the prompt asks for it first", async () => {
    const { ONLINE_SYSTEM, MAX_FETCHES } = await import("../src/bga_copilot/case_online.js");
    assert.ok(ONLINE_SYSTEM.indexOf("Identity and standing (do this first") < ONLINE_SYSTEM.indexOf("Evidence rules"));
    for (const k of ['"registrations"', '"contacts"', '"same_name"', '"timeline"', '"reading"', '"licenses"']) assert.ok(ONLINE_SYSTEM.includes(k), k);
    assert.equal(MAX_SEARCHES, 13);
    assert.equal(MAX_FETCHES, 11);
    const blocks = fetched("i1", SUNBIZ, "PIVOT SOLAR LLC. Status ACTIVE.");
    const s = stub([{ content: [...BLOCKS, ...blocks, { type: "text", text: reply({ readings: [], identity: { registrations: [{ state: "Florida", name: "PIVOT SOLAR LLC", url: SUNBIZ, quote: "Status ACTIVE" }] } }) }], stop_reason: "end_turn" }]);
    try {
      const res = await handleReadOnline(req({ contactId: "c1" }), env, { checkPassword });
      const j = await res.json();
      assert.equal(j.identity.registrations[0].state, "Florida");
      assert.equal(JSON.parse(s.calls.at(-1).init.body).max_tokens, 12000);
    } finally {
      s.restore();
    }
  });
});
