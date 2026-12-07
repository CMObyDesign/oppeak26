# CFO By Design · Solomon Skills

```
RUNTIME WIRING

CFO skills are now WIRED into Solomon at every paid tier and in the BGA
copilot. Editing a SKILL.md changes production behavior after the matching
generator runs.

$47 Full Diagnostic — 5 skills at "diagnose" depth
  Each SKILL.md's `## Diagnose (what Solomon applies at $47 depth)` section
  is extracted by scripts/build-skill-bundle.mjs into
  worker/src/generated/skill_bundle.js. worker/src/paid47_skills.js renders
  the DIAGNOSTIC DISCIPLINE section that worker/src/index.js splices into
  TIER_GUIDE.paid_47. The paid_47_skill_bundle_sync.test.js test fails if
  the bundle drifts from the source `## Diagnose` sections.
  Wired: cash-flow-forecaster, debt-restructure-analyzer,
         tax-resolution-intake, industry-benchmarker,
         financial-statement-analyzer (only when uploaded documents exist).
  Never at $47: proposal-drafter (strategist only), meeting-notes-extractor
         (needs a transcript).

$297 BGA Part 1 — all 7 CFO skills at full-body depth
  Each SKILL.md's full body (minus frontmatter and status banner) is bundled
  by worker/scripts/bundle-skills.mjs into worker/src/bga_copilot/skills_bundle.js.
  worker/src/paid297_skills.js renders the CFO BY DESIGN STRATEGIST
  DISCIPLINES section that worker/src/index.js splices into
  TIER_GUIDE.paid_297. The bga_skills.test.js test fails if the bundle
  drifts; paid_297_skills_wiring.test.js pins the splice and path map.
  Conditional gates stated inline: financial-statement-analyzer applies only
  when uploaded documents exist; meeting-notes-extractor is used pre-call
  only to mine opener-grade language from the narrative; proposal-drafter
  never emits a proposal in Part 1 (the advisor's approval gate: Miguel or the CFO By Design advisor).

BGA copilot steps (read_doc / base / roadmap / call_notes) — subsets of
  the 7 skills per worker/src/bga_copilot/skills.js (PR #206).

NOT wired:
- review-response-reputation, taste-skill: outside the CFO core.

Production financial reasoning also comes from:
- ASSESSMENT_RUBRIC
- TIER_GUIDE (now including the skill sections for paid_47 and paid_297)
- buildPrompt()
- deterministic facts / derived metrics
- structured output schema / renderer
- worker/src/bga_copilot/* for BGA orchestration
```

## Intended Future Architecture

Skills are reusable CFO capabilities, not product tiers.

The same financial capability may be available at different levels of depth depending on the product tier.

Tier policy controls:

- whether the capability may be invoked,
- which inputs it may use,
- the depth of analysis allowed,
- whether verification is required,
- and what output it may produce.

## Intended Access Matrix

```
Capability                     Free              $47               BGA
cash-flow-forecaster            signal_only       diagnose          verified_planning
debt-restructure-analyzer       signal_only       diagnose          sequence/recommend
financial-statement-analyzer    disabled          docs_if_present   verified_analysis
industry-benchmarker            limited           diagnose          strategic_analysis
tax-resolution-intake           signal_only       diagnose          sequence/service_fit
meeting-notes-extractor         disabled          disabled          enabled
proposal-drafter                disabled          disabled          strategist_only
review-response-reputation      outside_core      outside_core      outside_core
taste-skill                     experimental      experimental      experimental
```

## Important

The $47 and BGA columns of this matrix are **live**: the five $47 skills
ship their `## Diagnose` sections inside TIER_GUIDE.paid_47, and all seven
CFO skills ship their full body inside TIER_GUIDE.paid_297 (BGA Part 1) and
the relevant BGA copilot step prompts. The free column is **policy design
only** until a production loader and enforcement layer land for that tier.

See [`/prompts/PAID_47_RUNTIME_SPEC.md`](../prompts/PAID_47_RUNTIME_SPEC.md)
and [`/prompts/PAID_297_RUNTIME_SPEC.md`](../prompts/PAID_297_RUNTIME_SPEC.md)
for the tier reference specs, and the other per-tier specs in `/prompts/`.

See [`worker/src/bga_copilot/`](../worker/src/bga_copilot/) for the equivalent shipped tooling — deterministic modules with their own test files that cover the BGA-specific workflow (document extraction, verified-financial writes, roadmap generation, service matching, prep brief, challenge, call-decisions extraction, pre-send QA, and approve-and-send).
