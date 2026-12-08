// Solomon's CFO skills in the BGA: bundled from /skills, each step gets exactly its skills, framed so the step's rules win.
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { buildBundle, bundlePath, CFO_SKILLS, skillBody } from "../scripts/bundle-skills.mjs";
import { SKILLS } from "../src/bga_copilot/skills_bundle.js";
import { BGA_STEP_SKILLS, skillsFor } from "../src/bga_copilot/skills.js";
import { READ_DOC_SYSTEM, BUILD_BASE_SYSTEM } from "../src/bga_copilot/case_workspace.js";
import { ROADMAP_SYSTEM } from "../src/bga_copilot/case_roadmap.js";
import { buildCallDecisionsSystemPrompt } from "../src/bga_copilot/call_decisions.js";

const has = (prompt, name) => prompt.includes(`### Skill: ${name}\n`);

describe("CFO skills in the BGA", () => {
  it("the bundle matches /skills (run `npm run skills:bundle` after editing a skill)", () => {
    assert.equal(readFileSync(bundlePath, "utf8"), buildBundle());
  });
  it("bundles the seven CFO skills only: never review-response or the taste (front-end design) skill", () => {
    assert.deepEqual(Object.keys(SKILLS), CFO_SKILLS);
    assert.equal(CFO_SKILLS.length, 7);
    for (const n of ["review-response-reputation", "taste-skill"]) assert.ok(!(n in SKILLS));
  });
  it("drops the 'not wired' banner, the frontmatter and the context-file pointer", () => {
    for (const body of Object.values(SKILLS)) {
      assert.doesNotMatch(body, /NOT WIRED|^---|cfobd-client-context/m);
      assert.match(body, /^# /);
    }
    assert.equal(skillBody("---\nname: x\n---\n\n> **STATUS: NOT WIRED**\n>\n\n# X\n\n**Check for context first:** read it.\nBody"), "# X\n\nBody");
  });
  it("each step gets exactly its skills", () => {
    const prompts = { read_doc: READ_DOC_SYSTEM(), base: BUILD_BASE_SYSTEM, roadmap: ROADMAP_SYSTEM, call_notes: buildCallDecisionsSystemPrompt() };
    for (const [step, prompt] of Object.entries(prompts)) {
      for (const n of CFO_SKILLS) assert.equal(has(prompt, n), BGA_STEP_SKILLS[step].includes(n), `${step} / ${n}`);
    }
    // The proposal drafter waits for a proposal step (the advisor's approval gate, no prices).
    for (const p of Object.values(prompts)) assert.ok(!has(p, "proposal-drafter"));
  });
  it("frames the skills so the step's own rules and format win", () => {
    const t = skillsFor("roadmap");
    assert.match(t, /Reply ONLY in the format asked for above/);
    assert.match(t, /no benchmark database/);
    assert.match(t, /Never invent a figure, a source or a range/);
    assert.match(t, /Never state a price or fee for CFO by Design services/);
    assert.match(t, /never name a skill/);
    assert.equal(skillsFor("nope"), "");
  });
});

describe("bundled skills: approvals go through the advisor", () => {
  it("no skill names Liz as the one who reviews or approves", () => {
    for (const [name, body] of Object.entries(SKILLS)) assert.doesNotMatch(body, /\bLiz\b/, name);
  });

  it("the proposal drafter keeps its hard gate, now the advisor's", () => {
    assert.match(SKILLS["proposal-drafter"], /advisor's approval gate/);
    assert.match(SKILLS["proposal-drafter"], /Advisor to review and approve before send\./);
  });
});
