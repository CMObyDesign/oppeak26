# CFO By Design · Solomon Skills

```
PARTIAL RUNTIME WIRING

Five CFO skills are WIRED into the $47 Full Diagnostic at "diagnose" depth
via the `## Diagnose (what Solomon applies at $47 depth)` section of each
SKILL.md. The generator at scripts/build-skill-bundle.mjs produces
worker/src/generated/skill_bundle.js, which worker/src/index.js imports and
splices into TIER_GUIDE.paid_47. The paid_47_skill_bundle_sync.test.js
test fails if the bundle drifts from the source `## Diagnose` sections.

Wired at diagnose depth for $47 (edits to the `## Diagnose` section of
these files DO change production behavior after the generator runs):
- cash-flow-forecaster
- debt-restructure-analyzer
- tax-resolution-intake
- industry-benchmarker
- financial-statement-analyzer  (only when uploaded documents are present)

NOT wired (edits do not change production behavior):
- meeting-notes-extractor, proposal-drafter: never at $47; strategist-only
  or BGA-only by policy.
- review-response-reputation, taste-skill: outside the CFO core.
- The rest of each wired SKILL.md (persona, workflow, full triggers,
  artifacts) is Phase-2 target depth, NOT yet wired at $297 or BGA.

Production financial reasoning also comes from:
- ASSESSMENT_RUBRIC
- TIER_GUIDE (now including the 5 skills' diagnose sections for paid_47)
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

The $47 column of this matrix is **live** for the five CFO skills listed in
the banner above: their `## Diagnose` sections ship inside TIER_GUIDE.paid_47.
Every other cell (free, BGA, and the deeper modes for the five wired skills
at $297) is **policy design only** until a production loader and enforcement
layer are implemented for those tiers.

See [`/prompts/PAID_47_RUNTIME_SPEC.md`](../prompts/PAID_47_RUNTIME_SPEC.md)
for the $47 Full Diagnostic reference spec, and the per-tier specs in
`/prompts/` for the others.

See [`worker/src/bga_copilot/`](../worker/src/bga_copilot/) for the equivalent shipped tooling — deterministic modules with their own test files that cover the BGA-specific workflow (document extraction, verified-financial writes, roadmap generation, service matching, prep brief, challenge, call-decisions extraction, pre-send QA, and approve-and-send).
