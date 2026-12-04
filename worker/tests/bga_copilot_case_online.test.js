// BGA Copilot — "The business online" (src/bga_copilot/case_online.js).
import { describe, it } from "node:test";
import assert from "node:assert/strict";

import { handleReadOnline, parseOnlineReply, scrub, cleanOnlineBody, ownerName, onlineRequest, seenPages, finalText, readBlocks, lookupFacts, onlineTools, normUrl, MAX_SEARCHES } from "../src/bga_copilot/case_online.js";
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
