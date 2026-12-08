// BGA Copilot — the industry brief (src/bga_copilot/case_industry.js).
import { describe, it } from "node:test";
import assert from "node:assert/strict";

import { MARKETING_SECTIONS, MARKETING_SYSTEM, MARKETING_FIT_SYSTEM, sameIndustry, withUnit, INDUSTRY_SYSTEM, FIT_SYSTEM, SECTIONS, MAX_SEARCHES, cleanIndustryBody, cleanStoredBrief, fitRequest, handleReadIndustry, industryRequest, industryTools, parseBriefReply, parseFitReply } from "../src/bga_copilot/case_industry.js";
import { seenPages } from "../src/bga_copilot/case_online.js";
import { FIXED_FACTS } from "../src/bga_copilot/case_workspace.js";
import { isAllowlisted } from "../src/portal_pass.js";

const env = { CONSOLE_PASSWORD: "pw", ANTHROPIC_API_KEY: "k", GHL_API_KEY: "g", GHL_LOCATION_ID: "loc" };
const checkPassword = (r) => r.headers.get("x-console-password") === "pw";
const req = (body) => new Request("https://x/asksolomon/case/read-industry", { method: "POST", headers: { "x-console-password": "pw", "content-type": "application/json" }, body: JSON.stringify(body) });
const fetched = (id, url, data) => [
  { type: "server_tool_use", id, name: "web_fetch", input: { url } },
  { type: "web_fetch_tool_result", tool_use_id: id, content: { type: "web_fetch_result", url, content: { type: "document", source: { type: "text", media_type: "text/plain", data } } } },
];
const IRS = "https://www.irs.gov/credits/residential-clean-energy";
const SEIA = "https://www.seia.org/research/solar-market-insight";
const SBA = "https://www.sba.gov/funding/loans";
const KS = "https://www.ksbtp.ks.gov/licensing";
const FB = "https://www.facebook.com/solarnews";
const LISTED = "https://www.blog.test/solar";
const BLOCKS = [
  ...fetched("f1", IRS, "The residential clean energy credit ends for expenditures made after December 31, 2025. Updated: Aug 2025."),
  ...fetched("f2", SEIA, "Installed residential prices ranged from $2.50 to $3.20 per watt in Q2 2026. Demand fell 18% year over year."),
  ...fetched("f3", SBA, "SBA 7(a) loans up to $5 million for working capital and equipment."),
  ...fetched("f4", KS, "Kansas has no state electrical contractor license; cities issue permits."),
  ...fetched("f5", FB, "Solar is booming!"),
  { type: "web_search_tool_result", tool_use_id: "s1", content: [{ type: "web_search_result", url: LISTED, title: "Solar blog", encrypted_content: "z" }] },
];
const C = cleanIndustryBody({ contactId: "c1", industry: "Solar installation", naics: "238210", states: ["Kansas", "Missouri"], goal: "Equipment loan.", numbers: [{ name: "Revenue", value: "$535K", period: "2025" }] });
const pt = (section, point, url, quote, extra = {}) => ({ section, point, publisher: "Pub", url, quote, as_of: "2026", ...extra });
const REPLY = {
  label: "Residential solar installation",
  points: [
    pt("rules_tax", "The 25D homeowner credit ended for 2026 installs.", IRS, "ends for expenditures made after December 31, 2025", { publisher: "IRS" }),
    pt("whats_new", "Homeowners lost the federal credit.", IRS, "ends for expenditures made after December 31, 2025", { affects: "customers" }),
    pt("demand", "Residential demand fell.", SEIA, "Demand fell 18% year over year"),
    pt("lending", "SBA 7(a) covers working capital and equipment.", SBA, "SBA 7(a) loans up to $5 million"),
    pt("demand", "Solar is booming.", FB, "Solar is booming!"),
    pt("demand", "A blog says demand is up.", LISTED, "demand is up"),
    pt("demand", "Made-up quote.", SEIA, "Demand doubled"),
    pt("lending", "Owners should apply for SBA loans now.", SBA, "SBA 7(a) loans up to $5 million"),
    pt("nope", "x", SEIA, "Demand fell 18% year over year"),
  ],
  benchmarks: [
    { metric: "Installed residential price", low: 2.5, high: 3.2, unit: "$ per watt", publisher: "SEIA", url: SEIA, quote: "ranged from $2.50 to $3.20 per watt", as_of: "Q2 2026" },
    { metric: "Margin", low: 10, high: 20, unit: "%", publisher: "SEIA", url: SEIA, quote: "ranged from $2.50 to $3.20 per watt" },
    { metric: "Backwards", low: 3.2, high: 2.5, unit: "$", publisher: "SEIA", url: SEIA, quote: "ranged from $2.50 to $3.20 per watt" },
  ],
  licensing: [
    { state: "Kansas", board: "None at state level", required: "local", note: "Cities issue permits.", url: KS },
    { state: "Missouri", board: "?", required: "state", note: "Guess.", url: "" },
    { state: "Texas", board: "TDLR", required: "state", url: "" },
  ],
  look_into: ["Battery storage add-ons", "Commercial solar"],
};
const brief = () => parseBriefReply(JSON.stringify(REPLY), seenPages(BLOCKS), C);

function stub(responses, contact = { id: "c1", tags: ["bga_staff_case"], companyName: "Pivot Solar" }) {
  const calls = [];
  const orig = globalThis.fetch;
  globalThis.fetch = async (url, init) => {
    calls.push({ url: String(url), body: init?.body ? JSON.parse(init.body) : null });
    if (String(url).includes("/contacts/")) return new Response(JSON.stringify({ contact }), { status: 200 });
    return new Response(JSON.stringify(responses.shift()), { status: 200 });
  };
  return { calls, restore: () => (globalThis.fetch = orig) };
}

describe("industry brief: setup", () => {
  it("is allowed for the portal, POST only, with its own caps", () => {
    assert.equal(isAllowlisted("/asksolomon/case/read-industry", "POST"), true);
    assert.equal(isAllowlisted("/asksolomon/case/read-industry", "GET"), false);
    const [s, f] = industryTools();
    assert.equal(s.max_uses, MAX_SEARCHES);
    assert.ok(f.max_uses > 0);
  });

  it("needs a confirmed industry; keeps a NAICS code only when it is one; drops identifiers", () => {
    assert.match(cleanIndustryBody({ contactId: "c1" }).error, /industry/);
    assert.equal(C.naics, "238210");
    assert.equal(cleanIndustryBody({ contactId: "c1", industry: "Solar", naics: "abc" }).naics, "");
    assert.deepEqual(cleanIndustryBody({ contactId: "c1", industry: "Solar", states: ["Kansas", "123-45-6789", "Kansas"] }).states, ["Kansas"]);
  });

  it("asks Foundation for the industry, with the NAICS code from a return", () => {
    assert.ok(FIXED_FACTS.some((f) => f.key === "industry"));
  });

  it("the prompt names every heading and the evidence rules", () => {
    for (const s of SECTIONS) assert.ok(INDUSTRY_SYSTEM.includes(s), s);
    assert.match(INDUSTRY_SYSTEM, /Named sources only/);
    assert.match(INDUSTRY_SYSTEM, /Described, not advised/);
    assert.match(INDUSTRY_SYSTEM, /look_into/);
    assert.match(industryRequest(C), /NAICS 238210/);
    assert.match(industryRequest(C), /Kansas, Missouri/);
  });
});

describe("industry brief: what is kept", () => {
  it("keeps only points an opened, named page quotes; drops social, listings, made-up quotes and advice", () => {
    const b = brief();
    assert.deepEqual(b.points.map((p) => p.point), [
      "The 25D homeowner credit ended for 2026 installs.",
      "Homeowners lost the federal credit.",
      "Residential demand fell.",
      "SBA 7(a) covers working capital and equipment.",
    ]);
    assert.deepEqual(b.points.map((p) => p.id), ["I1", "I2", "I3", "I4"]);
    assert.equal(b.points[0].grade, "official"); // irs.gov
    assert.equal(b.points[2].grade, "opened");
    assert.equal(b.points[1].affects, "customers");
    assert.equal(b.points[0].affects, ""); // only what's new says who it affects
    assert.equal(b.dropped, 7); // 5 points and 2 benchmarks
  });

  it("keeps a benchmark only as a range whose two figures are in its quote", () => {
    const b = brief();
    assert.deepEqual(b.benchmarks.map((x) => [x.id, x.metric, x.low, x.high]), [["B1", "Installed residential price", 2.5, 3.2]]);
  });

  it("licensing: only the states asked for; an answer with no opened page is unclear; a missing state says so", () => {
    const b = brief();
    assert.deepEqual(b.licensing.map((l) => [l.state, l.required]), [["Kansas", "local"], ["Missouri", "unclear"]]);
    assert.equal(b.licensing[0].grade, "official");
  });

  it("a benchmark figure must be the whole number in the quote (12 is not 12.5)", () => {
    const page = [...fetched("f9", "https://www.bls.gov/x", "Margins ran 12.5% to 18.9% in 2025.")];
    const c2 = cleanIndustryBody({ contactId: "c1", industry: "Solar" });
    const b = (low, high) => parseBriefReply(JSON.stringify({ points: [pt("demand", "x", IRS, "ends for expenditures made after December 31, 2025")], benchmarks: [{ metric: "Margin", low, high, unit: "%", publisher: "BLS", url: "https://www.bls.gov/x", quote: "Margins ran 12.5% to 18.9%" }] }), seenPages([...BLOCKS, ...page]), c2).benchmarks;
    assert.equal(b(12, 18).length, 0);
    assert.equal(b(2.5, 8.9).length, 0);
    assert.equal(b(12.5, 18.9).length, 1);
    assert.equal(b(12.49, 18.9).length, 0); // a rounded value is not the source's value
    const big = [...fetched("f8", "https://www.bls.gov/y", "Revenue ranged from $1,500 to $12,000 a month.")];
    const k = (low, high) => parseBriefReply(JSON.stringify({ benchmarks: [{ metric: "Revenue", low, high, unit: "$", publisher: "BLS", url: "https://www.bls.gov/y", quote: "from $1,500 to $12,000 a month" }] }), seenPages([...BLOCKS, ...big]), c2).benchmarks;
    assert.equal(k(1500, 12000).length, 1);
    assert.equal(k(1, 12).length, 0);
    const neg = [...fetched("f7", "https://www.bls.gov/z", "Margins ranged from -10% to -5%. Growth ran 10-20% a year.")];
    const g = (low, high, quote) => parseBriefReply(JSON.stringify({ benchmarks: [{ metric: "M", low, high, unit: "%", publisher: "BLS", url: "https://www.bls.gov/z", quote }] }), seenPages([...BLOCKS, ...neg]), c2).benchmarks.length;
    assert.equal(g(-10, -5, "from -10% to -5%"), 1);
    assert.equal(g(5, 10, "from -10% to -5%"), 0); // a loss never becomes a positive benchmark
    assert.equal(g(10, 20, "Growth ran 10-20% a year"), 1); // a dash between digits is a range
  });

  it("licensing lines carry ids a client point can rest on", () => {
    const b = brief();
    assert.deepEqual(b.licensing.map((l) => l.id), ["L1", "L2"]);
    assert.match(fitRequest(C, b), /- L1 \[licensing\] Kansas: local/);
    const out = parseFitReply(JSON.stringify({ points: [{ kind: "context", text: "Kansas needs only city permits.", rests_on: ["L1"] }] }), C, b);
    assert.deepEqual(out.points.map((p) => p.rests_on), [["L1"]]);
  });

  it("a licensing answer never rests on a social page or a Google listing", () => {
    const b = parseBriefReply(JSON.stringify({ ...REPLY, licensing: [{ state: "Kansas", board: "x", required: "none", note: "No license.", url: FB }] }), seenPages(BLOCKS), C);
    assert.deepEqual(b.licensing.map((l) => [l.state, l.required, l.url]), [["Kansas", "unclear", ""], ["Missouri", "unclear", ""]]);
  });

  it("a reused brief keeps its pages to open by hand", () => {
    const blocked = [{ type: "server_tool_use", id: "f6", name: "web_fetch", input: { url: "https://www.kslicense.gov/search" } }, { type: "web_fetch_tool_result", tool_use_id: "f6", content: { type: "web_fetch_tool_error", error_code: "url_not_accessible" } }];
    const b = parseBriefReply(JSON.stringify(REPLY), seenPages([...BLOCKS, ...blocked]), C);
    assert.equal(b.check_by_hand.length, 1);
    const again = cleanStoredBrief(JSON.parse(JSON.stringify(b)), ["Kansas"]);
    assert.deepEqual(again.check_by_hand, [{ url: "https://www.kslicense.gov/search", why: "The page refused an automated read" }]);
    assert.deepEqual(cleanStoredBrief({ ...JSON.parse(JSON.stringify(b)), check_by_hand: [{ url: "javascript:alert(1)" }] }).check_by_hand, []);
  });

  it("a reused brief answers licensing only for this client's states", () => {
    const stored = JSON.parse(JSON.stringify(brief()));
    const b = cleanStoredBrief(stored, ["Missouri", "Texas"]);
    assert.deepEqual(b.licensing.map((l) => [l.id, l.state, l.required]), [["L1", "Missouri", "unclear"], ["L2", "Texas", "unclear"]]);
    assert.match(b.licensing[1].note, /Not covered by the saved brief/);
    assert.equal(cleanStoredBrief(stored, ["Kansas"]).licensing[0].required, "local");
  });

  it("dates the brief and keeps the topics to look into", () => {
    const b = brief();
    assert.match(b.built_on, /^\d{4}-\d{2}-\d{2}$/);
    assert.deepEqual(b.look_into, ["Battery storage add-ons", "Commercial solar"]);
    assert.equal(b.naics, "238210");
  });

  it("a stored brief comes back re-checked, and junk is refused", () => {
    const b = cleanStoredBrief(JSON.parse(JSON.stringify(brief())));
    assert.equal(b.points.length, 4);
    assert.equal(b.benchmarks.length, 1);
    assert.equal(cleanStoredBrief({ points: [{ id: "x", section: "demand", point: "p", url: "javascript:alert(1)" }] }), null);
    assert.equal(cleanStoredBrief("nope"), null);
  });
});

describe("industry brief: what this means for this client", () => {
  it("sends the goal, the verified numbers and the brief items by id", () => {
    const t = fitRequest(C, brief());
    assert.match(t, /Equipment loan\./);
    assert.match(t, /Revenue: \$535K \(2025\)/);
    assert.match(t, /- I3 \[demand\] Residential demand fell\./);
    assert.match(t, /- B1 \[benchmark\] Installed residential price: 2\.5 to 3\.2/);
    assert.match(FIT_SYSTEM, /rests_on/);
  });

  it("a range with its unit only at the end still checks both bounds (10 to 20%)", () => {
    const pages = seenPages([...BLOCKS, ...fetched("f5b", "https://www.bls.gov/m", "Margins range from 10 to 20% for installers.")]);
    const b = parseBriefReply(JSON.stringify({ ...REPLY, benchmarks: [{ metric: "Margin", low: 10, high: 20, unit: "%", publisher: "BLS", url: "https://www.bls.gov/m", quote: "Margins range from 10 to 20%" }] }), pages, C);
    assert.equal(b.benchmarks.length, 1);
    const out = parseFitReply(JSON.stringify({ points: [{ kind: "context", text: "The industry margin range is 10% to 20%.", rests_on: ["B1"] }] }), C, b);
    assert.equal(out.points.length, 1);
    assert.equal(withUnit(2.5, "$ per watt"), "$2.5 per watt");
    assert.equal(withUnit(4, "weeks"), "4 weeks");
  });

  it("a point's figures must be in its own quote", () => {
    const b = parseBriefReply(JSON.stringify({ ...REPLY, points: [pt("demand", "Demand fell 40%.", SEIA, "Demand fell 18% year over year"), pt("demand", "Demand fell 18%.", SEIA, "Demand fell 18% year over year")] }), seenPages(BLOCKS), C);
    assert.deepEqual(b.points.map((x) => x.point), ["Demand fell 18%."]);
  });

  it("an unsourced licensing answer keeps none of its own words", () => {
    const b = parseBriefReply(JSON.stringify({ ...REPLY, licensing: [{ state: "Kansas", board: "None", required: "none", note: "No license is required in Kansas.", url: "" }] }), seenPages(BLOCKS), C);
    const ks = b.licensing.find((l) => l.state === "Kansas");
    assert.equal(ks.required, "unclear");
    assert.equal(ks.board, "");
    assert.doesNotMatch(ks.note, /No license is required/);
    assert.doesNotMatch(fitRequest(C, b), /No license is required/);
  });

  it("keeps a rule stated as an obligation; drops advice to the client", () => {
    const out = parseFitReply(JSON.stringify({ points: [
      { kind: "risk", text: "Contractors must hold a license in Kansas cities.", rests_on: ["L1"] },
      { kind: "risk", text: "They must get a license now.", rests_on: ["L1"] },
    ] }), C, brief());
    assert.deepEqual(out.points.map((p) => p.text), ["Contractors must hold a license in Kansas cities."]);
  });

  it("keeps points that rest on real items, with figures from the brief or the numbers; drops advice", () => {
    const out = parseFitReply(JSON.stringify({ points: [
      { kind: "risk", text: "Their customers lost the federal credit after December 31, 2025.", rests_on: ["I2", "I9"] },
      { kind: "context", text: "Revenue of $535K came while demand fell 18%.", rests_on: ["I3"] },
      { kind: "risk", text: "Demand fell 40%.", rests_on: ["I3"] },
      { kind: "opportunity", text: "They should apply for an SBA loan.", rests_on: ["I4"] },
      { kind: "risk", text: "Rests on nothing.", rests_on: ["I99"] },
      { kind: "weird", text: "Price range sits at $2.50 to $3.20 a watt.", rests_on: ["B1"] },
    ], client_questions: ["What do you charge per watt?"] }), C, brief());
    assert.deepEqual(out.points.map((p) => p.text), [
      "Their customers lost the federal credit after December 31, 2025.",
      "Revenue of $535K came while demand fell 18%.",
      "Price range sits at $2.50 to $3.20 a watt.",
    ]);
    assert.deepEqual(out.points[0].rests_on, ["I2"]);
    assert.equal(out.points[2].kind, "context");
    assert.deepEqual(out.client_questions, ["What do you charge per watt?"]);
  });
});

describe("industry brief: the handler", () => {
  const msg = (text, extra = {}) => ({ content: [{ type: "text", text }], stop_reason: "end_turn", usage: { input_tokens: 1000, output_tokens: 200 }, ...extra });
  const BODY = { contactId: "c1", industry: "Solar installation", states: ["Kansas"], goal: "Equipment loan.", numbers: [] };

  it("researches when no brief is sent, then reads it for the client; reports searches and cost", async () => {
    const s = stub([
      { content: [...BLOCKS, { type: "text", text: JSON.stringify(REPLY) }], stop_reason: "end_turn", usage: { input_tokens: 30000, output_tokens: 3000, server_tool_use: { web_search_requests: 6 } } },
      msg(JSON.stringify({ points: [{ kind: "risk", text: "Customers lost the credit.", rests_on: ["I2"] }], client_questions: [] })),
    ]);
    try {
      const j = await (await handleReadIndustry(req(BODY), env, { checkPassword })).json();
      assert.equal(j.success, true);
      assert.equal(j.researched, true);
      assert.equal(j.searches, 6);
      assert.ok(j.cost_usd > 0.1);
      assert.equal(j.brief.points.length, 4);
      assert.equal(j.fit.points.length, 1);
      const claude = s.calls.filter((c) => c.url.includes("anthropic"));
      assert.equal(claude.length, 2);
      assert.ok(claude[0].body.tools?.length);
      assert.equal(claude[1].body.tools, undefined); // the client part never searches
    } finally { s.restore(); }
  });

  it("reuses a stored brief: no search, one small call", async () => {
    const stored = JSON.parse(JSON.stringify(brief()));
    const s = stub([msg(JSON.stringify({ points: [], client_questions: ["Q?"] }))]);
    try {
      const j = await (await handleReadIndustry(req({ ...BODY, brief: stored }), env, { checkPassword })).json();
      assert.equal(j.success, true);
      assert.equal(j.researched, false);
      assert.equal(j.searches, 0);
      assert.equal(s.calls.filter((c) => c.url.includes("anthropic")).length, 1);
    } finally { s.restore(); }
  });

  it("ignores a saved brief for another industry and researches instead", async () => {
    const stored = JSON.parse(JSON.stringify(brief())); // solar, NAICS 238210
    const s = stub([
      { content: [...BLOCKS, { type: "text", text: JSON.stringify(REPLY) }], stop_reason: "end_turn", usage: { input_tokens: 1, output_tokens: 1, server_tool_use: { web_search_requests: 3 } } },
      msg(JSON.stringify({ points: [], client_questions: [] })),
    ]);
    try {
      const j = await (await handleReadIndustry(req({ ...BODY, industry: "Plumbing", naics: "238220", brief: stored }), env, { checkPassword })).json();
      assert.equal(j.researched, true);
      assert.equal(s.calls.filter((c) => c.url.includes("anthropic")).length, 2);
      assert.match(s.calls.filter((c) => c.url.includes("anthropic"))[1].body.messages[0].content, /INDUSTRY \(confirmed\): Plumbing \(NAICS 238220\)/);
    } finally { s.restore(); }
  });

  it("refuses a brief no named source backs, a case that isn't a BGA, and a missing password", async () => {
    let s = stub([{ content: [{ type: "text", text: JSON.stringify({ points: [pt("demand", "x", FB, "Solar is booming!")] }) }], stop_reason: "end_turn", usage: {} }]);
    try {
      const r = await handleReadIndustry(req(BODY), env, { checkPassword });
      assert.equal(r.status, 502);
      assert.match((await r.json()).error, /No named source/);
    } finally { s.restore(); }
    s = stub([], { id: "c1", tags: [] });
    try {
      assert.equal((await handleReadIndustry(req(BODY), env, { checkPassword })).status, 400);
    } finally { s.restore(); }
    const bad = new Request("https://x/asksolomon/case/read-industry", { method: "POST", body: "{}" });
    assert.equal((await handleReadIndustry(bad, env, { checkPassword })).status, 401);
  });
});

describe("industry brief: marketing mode", () => {
  const WS = "https://www.wordstream.test/benchmarks";
  const MB = [...BLOCKS, ...fetched("m1", WS, "Home services cost per lead ran $50 to $90 in 2026. Most buyers read reviews before calling.")];
  const CM = cleanIndustryBody({ contactId: "c1", mode: "marketing", industry: "Solar installation", naics: "238210", states: ["Kansas"], goal: "More leads.", review: [{ area: "reviews", status: "needs_work", finding: "4 reviews, newest 4 years old." }, { area: "bogus", status: "nope" }] });
  const MREPLY = {
    label: "Solar installation marketing",
    points: [
      pt("reputation", "Most buyers read reviews before calling.", WS, "Most buyers read reviews before calling"),
      pt("rules_tax", "A foundation heading is not a marketing one.", IRS, "ends for expenditures made after December 31, 2025"),
    ],
    benchmarks: [{ metric: "Cost per lead", low: 50, high: 90, unit: "$", publisher: "WordStream", url: WS, quote: "cost per lead ran $50 to $90" }],
    licensing: [{ state: "Kansas", required: "local", url: KS }],
    look_into: ["Google Local Services Ads"],
  };
  const mb = () => parseBriefReply(JSON.stringify(MREPLY), seenPages(MB), CM);

  it("takes the review rows, drops states, and asks for a marketing brief", () => {
    assert.equal(CM.mode, "marketing");
    assert.deepEqual(CM.states, []);
    assert.deepEqual(CM.review, [{ area: "reviews", status: "needs_work", finding: "4 reviews, newest 4 years old." }]);
    assert.match(industryRequest(CM), /Write the marketing brief for: Solar installation/);
    assert.doesNotMatch(industryRequest(CM), /licensing/);
    assert.equal(cleanIndustryBody({ contactId: "c1", industry: "x" }).mode, "foundation");
  });

  it("keeps only marketing headings, no licensing, and marks the brief as marketing", () => {
    const b = mb();
    assert.equal(b.mode, "marketing");
    assert.deepEqual(b.points.map((x) => x.section), ["reputation"]);
    assert.deepEqual(b.licensing, []);
    assert.deepEqual(b.benchmarks.map((x) => [x.metric, x.low, x.high]), [["Cost per lead", 50, 90]]);
    for (const sec of MARKETING_SECTIONS) assert.ok(MARKETING_SYSTEM.includes(sec), sec);
  });

  it("a stored brief keeps its mode, and a brief of one mode never stands in for the other", () => {
    const stored = cleanStoredBrief(JSON.parse(JSON.stringify(mb())));
    assert.equal(stored.mode, "marketing");
    assert.equal(stored.points.length, 1);
    assert.equal(sameIndustry(stored, CM), true);
    assert.equal(sameIndustry(stored, C), false); // C is a foundation request
    const old = cleanStoredBrief(JSON.parse(JSON.stringify(brief())));
    assert.equal(old.mode, "foundation"); // briefs from before modes are foundation briefs
    assert.equal(sameIndustry(old, CM), false);
  });

  it("the client part compares with the review, and its figures may come from the review", () => {
    const t = fitRequest(CM, mb());
    assert.match(t, /THE CLIENT'S MARKETING REVIEW:\n- reviews: needs_work\. 4 reviews, newest 4 years old\./);
    assert.match(MARKETING_FIT_SYSTEM, /their own marketing review/);
    const out = parseFitReply(JSON.stringify({ points: [
      { kind: "risk", text: "Buyers read reviews first, and this business has 4 reviews, the newest 4 years old.", rests_on: ["I1"] },
      { kind: "context", text: "Leads here cost $50 to $90.", rests_on: ["B1"] },
      { kind: "risk", text: "Leads cost $300.", rests_on: ["B1"] },
    ] }), CM, mb());
    assert.deepEqual(out.points.map((x) => x.text), ["Buyers read reviews first, and this business has 4 reviews, the newest 4 years old.", "Leads here cost $50 to $90."]);
  });

  it("the handler uses the marketing prompts in marketing mode", async () => {
    const s = stub([
      { content: [...MB, { type: "text", text: JSON.stringify(MREPLY) }], stop_reason: "end_turn", usage: { input_tokens: 1, output_tokens: 1, server_tool_use: { web_search_requests: 4 } } },
      { content: [{ type: "text", text: JSON.stringify({ points: [], client_questions: [] }) }], stop_reason: "end_turn", usage: {} },
    ]);
    try {
      const j = await (await handleReadIndustry(req({ contactId: "c1", mode: "marketing", industry: "Solar installation", review: [] }), env, { checkPassword })).json();
      assert.equal(j.success, true);
      assert.equal(j.brief.mode, "marketing");
      const claude = s.calls.filter((c) => c.url.includes("anthropic"));
      assert.equal(claude[0].body.system, MARKETING_SYSTEM);
      assert.equal(claude[1].body.system, MARKETING_FIT_SYSTEM);
    } finally { s.restore(); }
  });
});
