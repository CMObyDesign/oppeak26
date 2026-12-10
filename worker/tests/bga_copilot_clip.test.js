// Shortening the case workspace's prose without cutting a word in half (src/bga_copilot/clip.js).
import { describe, it } from "node:test";
import assert from "node:assert/strict";

import { clip } from "../src/bga_copilot/clip.js";
import { cleanBuildBaseBody, parseBuildBaseReply, BUILD_BASE_SYSTEM } from "../src/bga_copilot/case_workspace.js";
import { cleanRoadmapBody } from "../src/bga_copilot/case_roadmap.js";

// The shape of the real one (Dec 10): a long headline that used to end "...three years of u".
const LONG = "A family-run after-school program grew from one room to two sites, took on payroll and rent it could not always cover, and now carries three years of unfiled business returns while it asks a lender for working capital to steady the busy months ahead of summer camp season and enrollment.";

describe("clip", () => {
  it("leaves short text alone, trimmed, with spaces tidied", () => {
    assert.equal(clip("  Short and sweet.  ", 300), "Short and sweet.");
    assert.equal(clip("Two  spaces\nand a line.", 300), "Two spaces and a line.");
    assert.equal(clip(null, 10), "");
    assert.equal(clip(42, 10), "");
  });

  it("never cuts a word: ends at the last whole word with an ellipsis", () => {
    const out = clip(LONG, 200);
    assert.ok(out.length <= 200, `${out.length}`);
    assert.ok(out.endsWith("…"));
    const kept = out.slice(0, -1);
    assert.ok(LONG.startsWith(kept));
    assert.equal(LONG[kept.length], " ", "the cut falls between two words");
    assert.doesNotMatch(out, /[,;:\s-]…$/, "no dangling comma or space before the ellipsis");
  });

  it("prefers a full sentence when that keeps most of the text", () => {
    const two = "The shop grew fast in 2024 and took on two new crews to meet demand from builders. Then taxes went unpaid for a year.";
    assert.equal(clip(two, 100), "The shop grew fast in 2024 and took on two new crews to meet demand from builders.");
    // A first sentence too short to stand for the whole: cut at a word instead.
    const short = "It grew. Then the owner borrowed against the equipment to pay for a second site across town.";
    assert.match(clip(short, 60), /^It grew\. Then the owner borrowed.*…$/);
  });

  it("is exactly at the limit when the text is", () => {
    const t = "x".repeat(50);
    assert.equal(clip(t, 50), t);
  });
});

describe("the story, steps and warnings never end mid-word", () => {
  const clean = cleanBuildBaseBody({
    contactId: "c1",
    documents: [{ filename: "2025 return.pdf", doc_kind: "tax_return", summary: "Return." }],
    notes: [{ text: "Wants working capital.", by: "Liz", at: "Dec 10" }],
  });

  it("build-base clips at a word, and asks for a length", () => {
    const out = parseBuildBaseReply(JSON.stringify({
      story: { headline: LONG + " " + LONG, steps: [{ when: "2024", beat: "goal", what: LONG + " " + LONG, source: "2025 return.pdf" }] },
      facts: [],
      warnings: [{ title: "Personal spending", text: LONG + " Paid from the business checking account every month." }],
    }), clean);
    for (const [text, n] of [[out.story.headline, 300], [out.story.steps[0].what, 400], [out.warnings[0].text, 400]]) {
      assert.ok(text.length <= n, `${text.length} > ${n}`);
      assert.match(text, /(\.|…)$/, text.slice(-30));
      if (text.endsWith("…")) assert.match(text, /\b\w+…$/, "ends on a whole word");
    }
    assert.match(BUILD_BASE_SYSTEM, /headline":"<one sentence under 220 characters/);
    assert.match(BUILD_BASE_SYSTEM, /"what":"<one sentence, under 300 characters>"/);
    assert.match(BUILD_BASE_SYSTEM, /"text":"<one sentence under 300 characters/);
  });

  it("the roadmap reads the story without a cut word", () => {
    const c = cleanRoadmapBody({ contactId: "c1", goal: "Working capital.", story: { headline: LONG + " " + LONG, steps: [{ when: "2024", what: LONG + " " + LONG, source: "x.pdf" }] }, warnings: [{ title: "Spending", text: LONG + " " + LONG }] });
    assert.ok(c.story.headline.length <= 300);
    assert.match(c.story.headline, /\b\w+…$|\.$/);
    assert.match(c.story.steps[0], /(…|\.) \(x\.pdf\)$/);
    assert.match(c.warnings[0], /\b\w+…$|\.$/);
  });
});
