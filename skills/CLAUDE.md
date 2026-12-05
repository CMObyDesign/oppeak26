# CFO ByDesign Skills

> **Status: FIVE SKILLS WIRED AT DIAGNOSE DEPTH FOR THE $47 FULL DIAGNOSTIC.**
>
> `worker/src/index.js` imports `worker/src/generated/skill_bundle.js`
> and splices the five wired skills' `## Diagnose` sections into
> `TIER_GUIDE.paid_47`. The bundle is produced by
> `scripts/build-skill-bundle.mjs` from each `skills/<id>/SKILL.md`, and
> the `paid_47_skill_bundle_sync.test.js` test fails if the committed
> bundle drifts from source.
>
> Wired at diagnose depth for $47 (edits to the `## Diagnose` section of
> these files DO change production behavior after the generator runs):
> `cash-flow-forecaster`, `debt-restructure-analyzer`,
> `tax-resolution-intake`, `industry-benchmarker`,
> `financial-statement-analyzer` (docs-only).
>
> Not wired: `meeting-notes-extractor`, `proposal-drafter`,
> `review-response-reputation`, `taste-skill`.
>
> The rest of each wired SKILL.md (persona, workflow, full triggers,
> artifacts) is Phase-2 target depth, not yet wired at $297 or BGA.
>
> The equivalent BGA live tooling is in `worker/src/bga_copilot/*`:
> document extraction, verified-financial writes, roadmap generation,
> service matching, prep brief, challenge, call-decisions extraction,
> pre-send QA, and approve-and-send.

---

Skills the Solomon SWOT Engine loads (at $47) or will load (at $297 / BGA) to produce CFO-grade outputs. Each skill is a workflow contract: when to load, what to ask for, how to act, what to return.

## When to load which skill by path

Customer-facing paths are `rehab`, `needs-attention`, `growth` (Liz's Dec-4 decision folded the former `urgent` into `needs-attention`; `strong` is covered under `growth`).

| Path | Skills loaded at $47 (diagnose depth) |
|---|---|
| `rehab` | debt-restructure-analyzer, tax-resolution-intake, cash-flow-forecaster, financial-statement-analyzer¹ |
| `needs-attention` | cash-flow-forecaster, debt-restructure-analyzer, financial-statement-analyzer¹ |
| `growth` | cash-flow-forecaster, industry-benchmarker, financial-statement-analyzer¹ |

¹ `financial-statement-analyzer` applies on every path but ONLY when the intake supplied uploaded documents. Otherwise it is skipped (not pretended).

At $47, `proposal-drafter` and `meeting-notes-extractor` are NEVER loaded. They are strategist / BGA capabilities.

## Skill index

| Skill | What it does | Phase |
|---|---|---|
| [financial-statement-analyzer](financial-statement-analyzer/SKILL.md) | Parse / validate / anomaly-flag P&L, BS, cash flow before any forecasting | 1 |
| [cash-flow-forecaster](cash-flow-forecaster/SKILL.md) | 13-week rolling forecasts, scenario stress tests, runway analysis | 1 |
| [debt-restructure-analyzer](debt-restructure-analyzer/SKILL.md) | MCA payoff, SBA refi, workout sequencing — leads with effective APR | 1 |
| [tax-resolution-intake](tax-resolution-intake/SKILL.md) | Structured intake for IRS / state tax liabilities — refers to EA / tax attorney | 1 |
| [industry-benchmarker](industry-benchmarker/SKILL.md) | RMA / IRS SOI / BizMiner peer comparisons — refuses to invent benchmarks | 1 |
| [proposal-drafter](proposal-drafter/SKILL.md) | Miguel-voice proposals — story-first, banned-word list, Liz-approval gate | 1 |
| [meeting-notes-extractor](meeting-notes-extractor/SKILL.md) | Transcripts → actions, decisions, verbatim quote pack, CFO flag scan | 1 |

## Skill graph

```
        meeting-notes-extractor
                  │
                  ▼
      financial-statement-analyzer
        ┌──────────┼──────────┐
        ▼          ▼          ▼
cash-flow-     debt-     tax-resolution-
forecaster  restructure-    intake
              analyzer
        ┌──────────┼──────────┐
        ▼          ▼          ▼
      industry-benchmarker
                  │
                  ▼
          proposal-drafter
```

## Quality standard

All skills follow the [SKILL-AUTHORING-STANDARD](https://github.com/AlirezaRezvani/claude-skills) pattern:

- Practitioner voice (expert persona + clear goal)
- Multi-mode workflows (build / optimize / situation-specific)
- Proactive triggers (4-6 per skill)
- Output artifacts table (4-6 per skill)
- Bottom-line-first communication
- Confidence tagging: 🟢 verified / 🟡 medium / 🔴 assumed
- Related Skills section with WHEN / NOT-WHEN disambiguation

## Hard rules baked into individual skills

- **tax-resolution-intake**: never advises on representation, OIC eligibility math, audit defense, or installment-agreement terms. Refers to licensed EA / CPA / tax attorney for all resolution work.
- **industry-benchmarker**: never invents benchmark numbers. If no defensible RMA / IRS SOI / BizMiner cite exists, says so.
- **proposal-drafter**: bans buzzwords (synergy/leverage/unlock/robust/seamless). Hard gates on Liz review before any client send.
- **debt-restructure-analyzer**: leads with effective APR, not monthly payment. Refuses to recommend a refi that doesn't beat status quo math.

## Phase 2 — deferred infrastructure

These come AFTER the SKILL.md contracts are stable and the Solomon console is live:

- Python scripts (`scripts/`) — stdlib-only, CLI-first, 0-100 scoring, JSON + human output
- Knowledge bases (`references/`) — RMA ratio tables, IRS letter-code catalog, NAICS-to-benchmark maps, debt-instrument glossary
- Templates (`templates/`) — proposal opener templates, intake form templates, hand-off packet templates
- Domain context file (`cfobd-client-context.md`) — created via guided interview per the SKILL-AUTHORING-STANDARD context-first pattern

## Related (outside this folder)

- Worker: `worker/src/index.js` — Solomon backend. Imports the five
  wired skills' diagnose sections via
  `worker/src/generated/skill_bundle.js` and splices them into
  `TIER_GUIDE.paid_47`. $297 and BGA tier wiring is Phase-2 target
  depth, not yet live.
- Generator: `scripts/build-skill-bundle.mjs` — reads each wired
  SKILL.md's `## Diagnose` section and emits the bundle. Rerun it
  after any edit to a wired skill's `## Diagnose` section.
- Prompts: `prompts/*.md` — per-tier reference specs. Production tier
  prompts are built inline in `worker/src/index.js` via
  `ASSESSMENT_RUBRIC`, `TIER_GUIDE`, and `buildPrompt()`.
- Logic: `logic/scoring_logic.js` — orphaned pre-LLM scoring scaffold,
  not wired into the Worker (see `logic/README.md`). Scoring now runs
  inside Solomon per the `ASSESSMENT_RUBRIC`.

---

## Other skills in this folder

This `skills/` folder also contains:

- [`taste-skill/`](taste-skill/SKILL.md) — `design-taste-frontend`.
  [Phase 2 plan: loaded when generating reports and visual deliverables
  so output stays on-brand.] Not currently invoked by the Worker's
  report-render path. Treat as design-system reference for a human
  reviewer today.
- [`review-response-reputation/`](review-response-reputation/SKILL.md)
  — placeholder skill (separate workstream, pre-dates the CFO toolkit).

The 7 CFO skills above are the designed analyst toolkit for the SWOT
Engine. Five of them are wired at diagnose depth for the $47 Full
Diagnostic as of this writing; `proposal-drafter` and
`meeting-notes-extractor` are strategist / BGA only. The `taste-skill`
is the visual/design counterpart and is not wired to the Worker's
report-render path.

For the shipped BGA equivalent tooling (deterministic service matching,
roadmap generation, document extraction, pre-send QA, approve-and-send,
etc.), see `worker/src/bga_copilot/*` — each module there is wired into
the Worker and has its own test file.

---

**CFO Skills count:** 7 (5 wired at $47 diagnose depth, 2 strategist/BGA only)
