// Part 1 wording guard ($297 report the client receives automatically).
//
// Protects:
//   1. The report never says taxes are "unfiled" unless the owner's answers say so.
//      "unfiled or unpaid" / "Unfiled/unpaid" become "unpaid"; other unfiled claims are dropped.
//   2. An owner's figure is never called real, verified or confirmed in client copy.
//   3. The strategist brief (internal) is untouched.
//   4. The guard runs on every $297 generation path, and the Part 1 guide carries the rules.
// Examples come from a Dec 9, 2026 dry run of the $297 report.

import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

import { guardPart1Wording } from "../src/part1_wording.js";

const here = dirname(fileURLToPath(import.meta.url));
const indexSrc = readFileSync(resolve(here, "../src/index.js"), "utf8");

const behindAnswers = [
  { question: "Debt / Tax / Legal Status", answer: "I'm behind on federal taxes for 2024 and 2025 and want to set up a payment plan." },
];

function dryRunAgent() {
  return {
    headline: "You have a $310K IRS balance and 2-3 months of runway.",
    opener: "That's real. What's also real: you're carrying $310K in unfiled or unpaid federal taxes for 2024 and 2025, your personal and business money run through the same account.",
    gaps: [
      {
        title: "Unfiled/unpaid federal taxes for 2024 and 2025 block every lender path",
        impact: "At $310K, this is the single gate. Unfiled returns also mean no installment agreement can be established, and without an IA the balance continues to accrue penalties and interest. This needs a licensed EA or tax attorney engaged before the BGA call.",
        priority: "CRITICAL",
      },
      {
        title: "Personal and business money in the same account makes the books unlendable",
        impact: "No lender will underwrite a loan they cannot read. The $870K in 2026 construction and solar revenue is real, but it cannot be verified by a lender from commingled records.",
        priority: "CRITICAL",
      },
    ],
    opportunities: [{ title: "Printer-backed loan", desc: "Your $526K printer is confirmed as paid off.", impact: "Opens a financing path" }],
    oneMove: { title: "Call a tax professional this week", desc: "Find out exactly what's filed, what's not, and what a payment plan would cost per month." },
    theGap: { known: "You have $870K in 2026 revenue in progress.", unknown: "Whether returns were filed." },
    strategistBrief: "INTERNAL. Filing status unconfirmed: could be unfiled or unpaid. 80% margin is real only if verified.",
  };
}

describe("Part 1 wording: tax filing status", () => {
  it("turns 'unfiled or unpaid' and 'Unfiled/unpaid' into 'unpaid'", () => {
    const a = guardPart1Wording(dryRunAgent(), behindAnswers);
    assert.match(a.opener, /carrying \$310K in unpaid federal taxes/);
    assert.equal(a.gaps[0].title, "Unpaid federal taxes for 2024 and 2025 block every lender path");
  });

  it("drops any other sentence that claims returns are unfiled, and keeps the rest", () => {
    const a = guardPart1Wording(dryRunAgent(), behindAnswers);
    assert.doesNotMatch(a.gaps[0].impact, /unfiled/i);
    assert.match(a.gaps[0].impact, /^At \$310K, this is the single gate\./);
    assert.match(a.gaps[0].impact, /licensed EA or tax attorney/);
  });

  it("never splits a sentence on a decimal amount", () => {
    const a = guardPart1Wording({ context: "You reported $1.2M in revenue, but unfiled returns block financing. Verify filing status." }, behindAnswers);
    assert.equal(a.context, "Verify filing status.");
    const b = guardPart1Wording({ context: "Revenue of $1.2M is real. Margins near 62.5% hold." }, behindAnswers);
    assert.equal(b.context, "Revenue of $1.2M is what you reported. Margins near 62.5% hold.");
  });

  it("leaves neutral filing questions alone", () => {
    const a = guardPart1Wording(dryRunAgent(), behindAnswers);
    assert.equal(a.oneMove.desc, "Find out exactly what's filed, what's not, and what a payment plan would cost per month.");
    assert.equal(a.theGap.unknown, "Whether returns were filed.");
  });

  it("keeps questions and requests to verify filing status", () => {
    const a = guardPart1Wording({
      nextStepBody: "Verify whether any tax returns are unfiled before recommending a payment plan.",
      context: "Are any 2024 returns unfiled? That changes the plan.",
    }, behindAnswers);
    assert.equal(a.nextStepBody, "Verify whether any tax returns are unfiled before recommending a payment plan.");
    assert.equal(a.context, "Are any 2024 returns unfiled? That changes the plan.");
  });

  it("only an owner's own admission about tax returns turns the guard off", () => {
    const claim = { context: "Your unfiled tax returns block financing. Contact a tax professional." };
    const denial = [{ question: "Tax Compliance Status", answer: "There are no unfiled returns; all returns are filed, but we owe $310K." }];
    const trademark = [{ question: "Legal", answer: "Our trademark application is not filed." }];
    const admitted = [{ question: "Tax Compliance Status", answer: "I haven't filed 2024 or 2025 yet." }];
    assert.equal(guardPart1Wording({ ...claim }, denial).context, "Contact a tax professional.");
    assert.equal(guardPart1Wording({ ...claim }, trademark).context, "Contact a tax professional.");
    assert.equal(guardPart1Wording({ ...claim }, admitted).context, claim.context);
  });

  it("a doubt word only counts when it qualifies the filing status", () => {
    const a = guardPart1Wording({
      context: "Your unfiled tax returns block any financing. Contact a tax professional.",
      nextStepBody: "Your unfiled returns block financing, so check your options. Start with the IRS balance.",
      opener: "Some 2024 returns may be unfiled. Start with the IRS balance.",
    }, behindAnswers);
    assert.equal(a.context, "Contact a tax professional.");
    assert.equal(a.nextStepBody, "Start with the IRS balance.");
    assert.equal(a.opener, "Some 2024 returns may be unfiled. Start with the IRS balance.");
  });

  it("keeps 'unfiled or unpaid' inside a request to verify", () => {
    const a = guardPart1Wording({ nextStepBody: "Verify whether your tax returns are unfiled or unpaid before recommending a payment plan." }, behindAnswers);
    assert.equal(a.nextStepBody, "Verify whether your tax returns are unfiled or unpaid before recommending a payment plan.");
  });

  it("treats a passive admission as the owner saying returns were not filed", () => {
    const admitted = [{ question: "Tax Compliance Status", answer: "My 2024 tax return has not been filed." }];
    const a = guardPart1Wording({ context: "Your 2024 tax return has not been filed." }, admitted);
    assert.equal(a.context, "Your 2024 tax return has not been filed.");
  });

  it("keeps the grammar when a lone claim becomes 'unpaid'", () => {
    const a = guardPart1Wording({ oneMove: { title: "Your 2024 tax return has not been filed" } }, behindAnswers);
    assert.equal(a.oneMove.title, "Your 2024 tax return is unpaid");
  });

  it("leaves filings that are not tax returns alone", () => {
    const a = guardPart1Wording({ context: "Your trademark application has not been filed. Resolve the trademark before expanding." }, behindAnswers);
    assert.equal(a.context, "Your trademark application has not been filed. Resolve the trademark before expanding.");
  });

  it("keeps a denial that returns are unfiled", () => {
    const filedAnswers = [{ question: "Tax Compliance Status", answer: "All returns are filed; I still owe the 2025 balance." }];
    const a = guardPart1Wording({ context: "There are no unfiled returns.", opener: "There are no unfiled returns. The 2025 balance is still owed." }, filedAnswers);
    assert.equal(a.context, "There are no unfiled returns.");
    assert.equal(a.opener, "There are no unfiled returns. The 2025 balance is still owed.");
  });

  it("never leaves a field blank: a lone claim becomes 'unpaid'", () => {
    const a = guardPart1Wording({ oneMove: { title: "Unfiled 2024 taxes come first" } }, behindAnswers);
    assert.equal(a.oneMove.title, "Unpaid 2024 taxes come first");
  });

  it("guards the structured findings the report renders instead of gaps", () => {
    const a = guardPart1Wording({
      structured_findings: [{
        evidence: ["owner said behind on taxes"],
        interpretation: "Unfiled returns block every lender path.",
        recommendation: "The $870K revenue is real, so start with the IRS.",
      }],
    }, behindAnswers);
    const f = a.structured_findings[0];
    assert.doesNotMatch(f.interpretation, /unfiled/i);
    assert.equal(f.recommendation, "The $870K revenue is what you reported, so start with the IRS.");
    assert.deepEqual(f.evidence, ["owner said behind on taxes"]);
  });

  it("keeps 'unfiled' when the owner said the returns were not filed", () => {
    const answers = [{ question: "Debt / Tax / Legal Status", answer: "I haven't filed 2024 or 2025 yet." }];
    const a = guardPart1Wording(dryRunAgent(), answers);
    assert.match(a.opener, /unfiled or unpaid/);
    assert.match(a.gaps[0].impact, /Unfiled returns also mean/);
  });
});

describe("Part 1 wording: owner figures", () => {
  it("never calls an owner's figure real, verified or confirmed", () => {
    const a = guardPart1Wording(dryRunAgent(), behindAnswers);
    assert.match(a.gaps[1].impact, /The \$870K in 2026 construction and solar revenue is what you reported, but it cannot be verified/);
    assert.equal(a.opportunities[0].desc, "Your $526K printer is what you reported as paid off.");
  });

  it("keeps an explicit request to verify an owner figure", () => {
    const a = guardPart1Wording({ nextStepBody: "Verify that your $870K revenue is confirmed, then assess lender eligibility." }, behindAnswers);
    assert.equal(a.nextStepBody, "Verify that your $870K revenue is confirmed, then assess lender eligibility.");
  });

  it("keeps a denial that an owner figure is verified", () => {
    const a = guardPart1Wording({ context: "There is no evidence that your $870K revenue is verified. Nobody can say the $526K value isn't confirmed either." }, behindAnswers);
    assert.equal(a.context, "There is no evidence that your $870K revenue is verified. Nobody can say the $526K value isn't confirmed either.");
  });

  it("leaves descriptions like 'is real estate' alone", () => {
    const a = guardPart1Wording({ context: "Your $526K asset is real estate, which could support secured financing." }, behindAnswers);
    assert.equal(a.context, "Your $526K asset is real estate, which could support secured financing.");
  });

  it("keeps a verification that is a condition, not a claim", () => {
    const a = guardPart1Wording({ nextStepBody: "If your $870K revenue is verified, we can assess lender eligibility. Once the $310K balance is confirmed, we set the plan." }, behindAnswers);
    assert.equal(a.nextStepBody, "If your $870K revenue is verified, we can assess lender eligibility. Once the $310K balance is confirmed, we set the plan.");
  });

  it("leaves 'That's real.' with no figure alone", () => {
    const a = guardPart1Wording(dryRunAgent(), behindAnswers);
    assert.match(a.opener, /^That's real\. /);
  });
});

describe("Part 1 wording: scope and wiring", () => {
  it("never touches the internal strategist brief", () => {
    const a = guardPart1Wording(dryRunAgent(), behindAnswers);
    assert.equal(a.strategistBrief, dryRunAgent().strategistBrief);
  });

  it("tolerates missing fields", () => {
    assert.deepEqual(guardPart1Wording({}, []), {});
    assert.equal(guardPart1Wording(null, []), null);
  });

  it("runs on every $297 generation path", () => {
    const calls = indexSrc.match(/if \(tier === "paid_297"\) guardPart1Wording\(agent, answers\);/g) || [];
    const generations = indexSrc.match(/const reportHtml = buildReportHtml\(agent\);|const reportBody = buildReportHtml\(agent\);/g) || [];
    assert.equal(calls.length, 4);
    assert.equal(generations.length, 4);
  });

  it("puts the same rules in the Part 1 guide", () => {
    const start = indexSrc.indexOf("$297 BUSINESS GROWTH ANALYSIS — PART 1");
    const guide = indexSrc.slice(start, start + 6000);
    assert.match(guide, /CLIENT WORDING \(Part 1 is delivered automatically, with no review\)/);
    assert.match(guide, /never say returns are unfiled or not filed unless/);
    assert.match(guide, /Never call it real, verified or confirmed/);
  });
});
