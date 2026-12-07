// BGA Copilot — case view HTML page (docs/BGA_COPILOT_SPEC.md §2.1 and §11).
//
// Strategist console. Served at GET /asksolomon/case. The initial case
// bundle load is read-only; the full BGA Copilot toolkit (verified-
// financial writes, roadmap draft + section edits, service match, prep
// brief, challenge, call-decisions, pre-send QA, document extraction,
// and the APPROVE & SEND delivery boundary) all write back to GHL from
// this view through their respective handlers.
//
// What it does today:
//   - Password gate (shared with /asksolomon via sessionStorage key).
//   - Contact ID input.
//   - On "Load Case":
//       * POST /asksolomon/case/load → full bundle
//       * POST /asksolomon/case/audit-gaps → gap report
//     Both run in parallel; the view renders when both resolve.
//
// What it does NOT do yet:
//   - No roadmap draft, no services match, no decision log, no
//     call-notes capture. Those tools land in PR 5+.
//   - No write path from this page. The verified-financials-panel
//     endpoint is wired in the Worker (PR 3) but has no form here yet;
//     that lands in PR 5 so it ships alongside the roadmap draft and
//     has a place in the layout.
//
// Keep it functional and plain. Match the main console's visual
// language (same font stack, same panel/button styling) so operators
// moving between the two don't feel a seam.

export const CASE_VIEW_PAGE = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Ask Solomon · BGA Copilot — CFO By Design</title>
<style>
  * { box-sizing: border-box; }
  body {
    margin: 0; padding: 0;
    background: #fafafa; color: #1a1a1a;
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, sans-serif;
    font-size: 14px; line-height: 1.5;
  }
  .topbar {
    display: flex; align-items: center; justify-content: space-between;
    padding: 12px 24px; background: #ffffff; border-bottom: 1px solid #e5e7eb;
  }
  .brand { font-weight: 700; font-size: 16px; color: #1a1a1a; }
  .brand span { color: #92400e; }
  .subbrand { font-size: 11px; color: #6b7280; letter-spacing: 1.5px; text-transform: uppercase; margin-left: 12px; }
  .topbar-right { display: flex; gap: 12px; align-items: center; }
  /* Shared app navigation — must stay in sync with the identical block in
     worker/src/console_page.js so the two pages feel like a single embedded
     Ask Solomon app with two modes. The .active tab marks the current page
     and is non-clickable; the inactive tab links to the other route.
     CONSOLE_EMBED_TOKEN in sessionStorage carries across same-origin
     navigation (both routes read asksolomon_password). */
  .app-nav { display: flex; gap: 4px; margin-left: 24px; margin-right: auto; }
  .app-nav a, .app-nav span.active {
    display: inline-block;
    padding: 6px 14px; border-radius: 6px; font-size: 13px; font-weight: 500;
    color: #6b7280; text-decoration: none; border: 1px solid transparent;
  }
  .app-nav a:hover { background: #f3f4f6; color: #1a1a1a; }
  .app-nav span.active {
    background: #fef3c7; color: #92400e; border-color: #fde68a;
    cursor: default;
  }
  button, .btn {
    padding: 8px 14px; border-radius: 6px; border: 1px solid #d1d5db;
    background: #ffffff; color: #1a1a1a; font-size: 13px; font-weight: 500;
    cursor: pointer; font-family: inherit;
  }
  button:hover, .btn:hover { background: #f3f4f6; }
  button.primary { background: #1a1a1a; color: #ffffff; border-color: #1a1a1a; }
  button.primary:hover { background: #374151; }
  button:disabled { opacity: 0.4; cursor: not-allowed; }
  .wrap { max-width: 1100px; margin: 0 auto; padding: 24px; }
  .panel {
    background: #ffffff; border: 1px solid #e5e7eb; border-radius: 8px; padding: 20px;
    margin-bottom: 16px;
  }
  .panel h2 {
    font-size: 13px; text-transform: uppercase; letter-spacing: 1.5px; color: #6b7280;
    margin: 0 0 12px; font-weight: 600;
  }
  .form-row { display: flex; gap: 12px; align-items: flex-end; }
  .form-row > *:first-child { flex: 1; }
  label { display: block; font-size: 12px; color: #374151; margin-bottom: 4px; font-weight: 500; }
  input[type="text"], input[type="password"] {
    width: 100%; padding: 8px 10px; border: 1px solid #d1d5db; border-radius: 6px;
    font-size: 13px; font-family: inherit; color: #1a1a1a; background: #ffffff;
  }
  .status-row { display: flex; gap: 24px; flex-wrap: wrap; margin-top: 8px; }
  .status-item {
    display: flex; flex-direction: column; gap: 2px;
    font-size: 12px;
  }
  .status-item .k { color: #6b7280; text-transform: uppercase; letter-spacing: 1px; font-size: 10px; }
  .status-item .v { color: #1a1a1a; font-weight: 600; }
  .pill {
    display: inline-block; padding: 2px 8px; border-radius: 10px; font-size: 11px;
    font-weight: 600; letter-spacing: 0.5px;
  }
  .pill-growth { background: #d1fae5; color: #065f46; }
  .pill-needs { background: #fef3c7; color: #92400e; }
  .pill-rehab { background: #fee2e2; color: #991b1b; }
  .tag-row { display: flex; gap: 6px; flex-wrap: wrap; }
  .tag {
    display: inline-block; padding: 2px 8px; border-radius: 10px; background: #f3f4f6;
    color: #374151; font-size: 11px;
  }
  .tag.opp { background: #fef3c7; color: #92400e; }
  .section-content {
    background: #f9fafb; border: 1px solid #e5e7eb; border-radius: 6px;
    padding: 12px; font-size: 13px; white-space: pre-wrap; max-height: 400px;
    overflow-y: auto; line-height: 1.6;
  }
  .section-content.empty { color: #9ca3af; font-style: italic; }
  .metric-grid {
    display: grid; grid-template-columns: repeat(auto-fill, minmax(260px, 1fr));
    gap: 10px;
  }
  .metric-card {
    border: 1px solid #e5e7eb; border-radius: 6px; padding: 10px 12px; background: #ffffff;
  }
  .metric-card .label { font-size: 11px; color: #6b7280; text-transform: uppercase; letter-spacing: 1px; }
  .metric-card .value { font-size: 14px; font-weight: 600; margin-top: 4px; color: #1a1a1a; }
  .metric-card.missing { background: #fef3c7; border-color: #fcd34d; }
  .metric-card.missing .value { color: #92400e; font-weight: 500; font-style: italic; }
  .case-state-row {
    display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
    gap: 10px;
  }
  .case-state-item {
    border: 1px solid #e5e7eb; border-radius: 6px; padding: 10px 12px;
    display: flex; flex-direction: column; gap: 4px;
  }
  .case-state-item .k { font-size: 10px; color: #6b7280; text-transform: uppercase; letter-spacing: 1px; }
  .case-state-item .v { font-size: 13px; font-weight: 600; color: #1a1a1a; }
  .case-state-item.yes .v { color: #065f46; }
  .case-state-item.no .v { color: #9ca3af; }
  .error-banner {
    background: #fee2e2; border: 1px solid #fecaca; color: #991b1b;
    padding: 10px 14px; border-radius: 6px; font-size: 13px; margin-bottom: 12px;
  }
  .hint { font-size: 12px; color: #6b7280; margin-top: 6px; }
  .hidden { display: none !important; }
  .loader { color: #6b7280; font-size: 13px; }
  .footer-note {
    font-size: 11px; color: #9ca3af; text-align: center; margin-top: 24px;
  }
  .scaffolding-note {
    background: #eff6ff; border: 1px solid #bfdbfe; color: #1e40af;
    padding: 10px 14px; border-radius: 6px; font-size: 12px; margin-bottom: 16px;
    line-height: 1.5;
  }
  .draft-banner {
    background: #fef3c7; border: 1px solid #fcd34d; color: #92400e;
    padding: 10px 14px; border-radius: 6px; font-size: 12px; font-weight: 700;
    letter-spacing: 1px; text-transform: uppercase; margin-bottom: 12px;
    text-align: center;
  }
  .section-block {
    border: 1px solid #e5e7eb; border-radius: 6px; margin-bottom: 10px;
    background: #ffffff;
  }
  .section-header {
    display: flex; justify-content: space-between; align-items: center;
    padding: 10px 14px; border-bottom: 1px solid #f3f4f6; background: #fafafa;
  }
  .section-header .num {
    font-size: 10px; color: #92400e; font-weight: 700; letter-spacing: 1.5px;
    text-transform: uppercase;
  }
  .section-header .title {
    font-size: 14px; font-weight: 600; color: #1a1a1a; margin: 2px 0 0;
  }
  .section-actions button { font-size: 12px; padding: 4px 10px; }
  .section-body {
    padding: 12px 14px; font-size: 13px; white-space: pre-wrap;
    line-height: 1.6; color: #374151;
  }
  .section-body.editing { padding: 0; }
  .section-body textarea {
    width: 100%; padding: 12px 14px; border: 0; resize: vertical;
    font-family: inherit; font-size: 13px; line-height: 1.6;
    min-height: 160px;
  }
  .section-edit-actions {
    padding: 8px 14px; display: flex; gap: 8px; justify-content: flex-end;
    border-top: 1px solid #f3f4f6; background: #fafafa;
  }
  .generate-row {
    display: flex; justify-content: space-between; align-items: center;
    gap: 12px; font-size: 12px; color: #6b7280;
  }

  /* Rich HTML pane — Solomon's intake reports (business_playbook,
     swot_full_report, strategist_brief) are stored as styled HTML in
     GHL. Rendering them as raw text in the strategist console dumps
     a wall of <div style="…"> that nobody can read. The rich pane
     renders them in a sandboxed iframe (what the customer will see
     in Email 04), with a one-click toggle to raw source for debug
     and copy-paste. */
  .rich-pane {
    border: 1px solid #e5e7eb; border-radius: 6px; background: #ffffff;
    overflow: hidden;
  }
  .rich-pane-toolbar {
    display: flex; justify-content: flex-end; gap: 8px;
    padding: 6px 10px; border-bottom: 1px solid #f3f4f6; background: #fafafa;
  }
  .rich-pane-toolbar .rich-toggle {
    font-size: 11px; padding: 3px 10px;
  }
  .rich-pane-iframe {
    width: 100%; border: 0; min-height: 360px;
    background: #ffffff; display: block;
  }
  .rich-pane-source {
    margin: 0; padding: 12px;
    font-family: ui-monospace, "SF Mono", Menlo, monospace;
    font-size: 11px; line-height: 1.5; color: #374151;
    white-space: pre-wrap; word-break: break-word;
    max-height: 70vh; overflow: auto;
  }
  .rich-pane-iframe.hidden, .rich-pane-source.hidden { display: none !important; }

  /* Search landing — PR 125. Replaces the raw "paste a GHL Contact ID"
     loader with a case picker. Keeps the raw-ID loader behind an
     Advanced disclosure for support/debug. */
  .section-subhead {
    font-size: 11px; text-transform: uppercase; letter-spacing: 1.5px;
    color: #6b7280; margin: 16px 0 8px; font-weight: 600;
  }
  .section-subhead:first-child { margin-top: 0; }
  .case-card {
    display: flex; align-items: center; justify-content: space-between;
    padding: 12px 14px; background: #ffffff; border: 1px solid #e5e7eb;
    border-radius: 6px; margin-bottom: 6px; gap: 12px;
  }
  .case-card:hover { background: #fafafa; border-color: #d1d5db; }
  .case-card-main { flex: 1; min-width: 0; }
  .case-card-company {
    font-size: 13px; font-weight: 600; color: #1a1a1a;
    text-overflow: ellipsis; overflow: hidden; white-space: nowrap;
  }
  .case-card-person {
    font-size: 12px; color: #6b7280; margin-top: 2px;
    text-overflow: ellipsis; overflow: hidden; white-space: nowrap;
  }
  .case-card-badges { display: flex; gap: 6px; margin-top: 6px; flex-wrap: wrap; }
  .case-card-open {
    font-size: 12px; padding: 6px 12px; white-space: nowrap;
  }
  .case-card-open.primary { background: #1a1a1a; color: #ffffff; border-color: #1a1a1a; }
  .case-card-open.primary:hover { background: #374151; }

  .status-badge {
    display: inline-block; padding: 3px 8px; border-radius: 10px;
    font-size: 10px; font-weight: 600; letter-spacing: 0.5px;
    text-transform: uppercase;
  }
  .status-badge.needs-financials { background: #fee2e2; color: #991b1b; }
  .status-badge.needs-roadmap    { background: #fef3c7; color: #92400e; }
  .status-badge.ready-for-call   { background: #dbeafe; color: #1e40af; }
  .status-badge.ready-to-finalize{ background: #e9d5ff; color: #6b21a8; }
  .status-badge.sent             { background: #d1fae5; color: #065f46; }

  .advanced-disclosure {
    margin-top: 16px; border-top: 1px solid #f3f4f6; padding-top: 12px;
  }
  .advanced-disclosure > summary {
    cursor: pointer; font-size: 12px; color: #6b7280;
    user-select: none;
  }
  .advanced-disclosure > summary:hover { color: #1a1a1a; }
  .advanced-disclosure[open] > summary { margin-bottom: 10px; }

  /* Clean client header on the opened case — replaces the "contactId:
     <code>...</code>" line Miguel doesn't need to see in his workflow. */
  .client-header-eyebrow {
    font-size: 10px; letter-spacing: 2px; text-transform: uppercase;
    color: #92400e; font-weight: 700;
  }
  .client-header-name {
    font-size: 20px; font-weight: 700; color: #1a1a1a;
    margin: 4px 0 2px;
  }
  .client-header-contact {
    font-size: 13px; color: #374151;
  }
  .client-header-contact a { color: inherit; text-decoration: none; border-bottom: 1px dotted #9ca3af; }
  .client-header-contact a:hover { color: #1a1a1a; border-bottom-color: #1a1a1a; }
  .client-header-badges { display: flex; gap: 6px; margin-top: 10px; flex-wrap: wrap; }
  .client-header-meta {
    font-size: 11px; color: #9ca3af; margin-top: 10px;
    display: flex; gap: 16px; align-items: center;
  }
  .client-header-meta details { margin: 0; }
  .client-header-meta details summary {
    cursor: pointer; font-size: 11px; color: #9ca3af; user-select: none;
  }
  .client-header-meta details[open] summary { margin-bottom: 6px; }
  .client-header-id-box {
    display: inline-flex; gap: 6px; align-items: center;
    font-family: ui-monospace, "SF Mono", Menlo, monospace;
    font-size: 11px; color: #374151;
  }
  .client-header-id-box code {
    background: #f3f4f6; padding: 2px 6px; border-radius: 4px;
  }
  .client-header-id-box button { font-size: 10px; padding: 2px 8px; }
</style>
</head>
<body>

<div class="topbar">
  <div>
    <span class="brand">Ask <span>Solomon</span></span>
  </div>
  <nav class="app-nav">
    <!-- Active tab is a <span>, not an <a> — Codex P2 on #124: an <a href>
         with pointer-events:none is still keyboard-focusable and Enter
         follows the href, which reloads the current route and loses the
         loaded case state. A <span> has no href to activate. -->
    <span class="active" aria-current="page">BGA Copilot</span>
    <a href="/asksolomon/catalog">Catalog</a>
    <a href="/asksolomon">Solomon Lab</a>
  </nav>
  <div class="topbar-right">
    <button onclick="logout()">Log out</button>
  </div>
</div>

<div class="wrap">

  <!-- Password gate -->
  <div id="gate" class="panel hidden">
    <h2>Console password</h2>
    <div class="form-row">
      <div>
        <label for="password-input">Password</label>
        <input id="password-input" type="password" autofocus>
      </div>
      <button class="primary" onclick="setPassword()">Unlock</button>
    </div>
    <div id="gate-error" class="hint"></div>
  </div>

  <!-- Load panel (search landing — PR 125). Replaces the old
       paste-a-contactId loader with a strategist-friendly BGA case
       picker. The raw-ID loader is preserved behind an Advanced
       disclosure for support and debug. -->
  <div id="load-panel" class="panel hidden">
    <h2>Find a client</h2>
    <div class="form-row">
      <div>
        <input id="case-search" type="text"
               placeholder="Search name, company, or email…"
               autocomplete="off" autofocus>
      </div>
    </div>

    <!-- Recent cases — populated client-side from localStorage. Hidden
         when there are no recents yet. -->
    <div id="recent-cases-section" class="hidden">
      <h3 class="section-subhead">Recently opened</h3>
      <div id="recent-cases-list"></div>
    </div>

    <h3 class="section-subhead">Active BGA cases</h3>
    <div id="search-status" class="hint">Loading cases…</div>
    <div id="search-results"></div>
    <div id="search-empty" class="hint hidden"></div>
    <div id="search-error" class="error-banner hidden"></div>

    <details class="advanced-disclosure">
      <summary>Advanced — load by contact ID</summary>
      <div class="form-row">
        <div>
          <label for="contact-id">GHL contact ID</label>
          <input id="contact-id" type="text" placeholder="e.g. a1B2c3D4e5F6g7H8i9J0" autocomplete="off">
        </div>
        <button id="load-button" class="primary" onclick="loadCase()">Load case</button>
      </div>
      <div class="hint">The contact must carry the <code>swot_paid_297</code> tag. Use the search above for day-to-day work; this input is for support and debug.</div>
      <div id="load-error" class="error-banner hidden"></div>
    </details>
  </div>

  <!-- Case content -->
  <div id="case-content" class="hidden">

    <div class="scaffolding-note">
      <strong>Strategist console.</strong> Assembles the case bundle
      (spec §2.1), runs <code>audit_case_gaps</code> on load, and
      exposes the full BGA Copilot toolkit: verified-financial writes
      with optimistic-concurrency protection, roadmap draft generation
      + per-section edits, deterministic service matching with
      provenance, prep brief, 5-lens challenge, call-decisions
      extraction + human confirmation, pre-send red-team QA, and the
      human-controlled APPROVE &amp; SEND delivery boundary (writes
      the three customer-facing fields and applies
      <code>swot_growth_plan_ready</code> last to trigger Email 04).
    </div>

    <div class="panel">
      <h2>Case header</h2>
      <div id="case-header"></div>
    </div>

    <div class="panel">
      <h2>Audit — what's missing</h2>
      <div id="audit-pane"><div class="loader">Loading audit…</div></div>
    </div>

    <div class="panel">
      <h2>Verified financials</h2>
      <div id="verified-financials-pane"></div>

      <!-- Write form (PR 5a). Lets the strategist record one verified
           financial entry at a time. Each save pins the write to the
           hash the client last read; the server returns 409 if another
           save landed in between and the UI prompts for refresh. -->
      <div class="vf-form-wrap" id="vf-form-wrap" style="margin-top:16px; padding-top:16px; border-top:1px solid #e5e7eb;">
        <h3 style="font-size:12px; text-transform:uppercase; letter-spacing:1.2px; color:#374151; margin:0 0 10px; font-weight:600;">Record a verified financial</h3>
        <div class="form-row" style="align-items:flex-start;">
          <div>
            <label for="vf-metric">Metric</label>
            <select id="vf-metric" onchange="renderVfValueInput()"></select>
          </div>
          <div id="vf-value-wrap">
            <label for="vf-value">Value</label>
            <input id="vf-value" type="text" placeholder="(pick a metric)">
          </div>
        </div>
        <div class="form-row">
          <div>
            <label for="vf-period">Period</label>
            <input id="vf-period" type="text" placeholder="e.g. 2026-09-30 or Q3 2026">
          </div>
          <div>
            <label for="vf-source-doc">Source document</label>
            <input id="vf-source-doc" type="text" placeholder="e.g. balance_sheet_2026-09.pdf">
          </div>
        </div>
        <div class="form-row">
          <div style="flex:1;">
            <label for="vf-note">Note (optional)</label>
            <input id="vf-note" type="text" placeholder="e.g. reconciled by bookkeeper">
          </div>
          <div style="flex:0 0 auto; align-self:flex-end;">
            <button id="vf-save-button" class="primary" onclick="saveVerifiedFinancial()">Save entry</button>
          </div>
        </div>
        <div id="vf-form-error" class="error-banner hidden" style="margin-top:10px;"></div>
        <div id="vf-form-success" class="hint hidden" style="margin-top:8px; color:#065f46;"></div>
      </div>

      <!-- Document extraction (PR 14). Upload a PDF or CSV; Claude
           returns candidate values for the canonical metrics. Each
           candidate shows VERIFY / EDIT / REJECT. VERIFY and EDIT
           both route through the existing /case/verified-financials
           endpoint (same hash-concurrency guard, same
           provenance="verified" stamp). REJECT is a UI-only no-op. -->
      <div id="vf-upload-wrap" style="margin-top:16px; padding-top:16px; border-top:1px solid #e5e7eb;">
        <h3 style="font-size:12px; text-transform:uppercase; letter-spacing:1.2px; color:#374151; margin:0 0 10px; font-weight:600;">Extract from an uploaded document</h3>
        <p style="color:#374151; font-size:13px; margin:0 0 10px;">Upload a client P&amp;L, balance sheet, or AR aging as PDF (or an exported CSV). Candidates are reviewed below — nothing is saved until you click VERIFY or EDIT.</p>
        <div class="form-row">
          <input id="vf-upload-file" type="file" accept=".pdf,.csv,application/pdf,text/csv">
          <button class="primary" onclick="extractFinancialsFromDocument()" id="vf-extract-btn">Extract candidates</button>
        </div>
        <div id="vf-upload-error" class="error-banner hidden" style="margin-top:10px;"></div>
        <div id="vf-candidates-pane" style="margin-top:12px;"></div>
      </div>
    </div>

    <div class="panel">
      <h2>Case state</h2>
      <div id="case-state-pane"></div>
    </div>

    <div class="panel">
      <h2>Draft Roadmap</h2>
      <div id="roadmap-pane"></div>
    </div>

    <!-- Slice C: per-case strategist overrides. Append-only log of
         strategist decisions that diverge from the catalog matcher
         for THIS case. Overrides never mutate the catalog and never
         affect approve-and-send; they're the raw signal slice D's
         learning loop aggregates into pending rule suggestions. -->
    <div class="panel">
      <h2>Strategist overrides</h2>
      <div id="overrides-pane"></div>
    </div>

    <div class="panel">
      <h2>Prep Me For The Call</h2>
      <div id="prep-brief-pane"></div>
    </div>

    <div class="panel">
      <h2>Process Call Notes</h2>
      <div id="call-notes-pane"></div>
    </div>

    <div class="panel">
      <h2>Pre-Send QA &amp; Deliver</h2>
      <div id="approve-and-send-pane"></div>
    </div>

    <div class="panel">
      <h2>Strategist Brief (internal)</h2>
      <div id="strategist-brief-pane" class="section-content empty">—</div>
    </div>

    <div class="panel">
      <h2>Part 1 Business Growth Analysis (business_playbook)</h2>
      <div id="business-playbook-pane" class="section-content empty">—</div>
    </div>

    <div class="panel">
      <h2>Prior Full Diagnostic (if present)</h2>
      <div id="full-diagnostic-pane" class="section-content empty">—</div>
    </div>

    <div class="footer-note">
      Everything on this page is strategist-internal. Nothing displayed here is customer-visible.
    </div>

  </div>

</div>

<script>
'use strict';

const PASSWORD_KEY = "asksolomon_password";

function getPassword() { return sessionStorage.getItem(PASSWORD_KEY) || ""; }
function setPassword() {
  const pw = document.getElementById("password-input").value.trim();
  if (!pw) {
    document.getElementById("gate-error").textContent = "Password required.";
    return;
  }
  sessionStorage.setItem(PASSWORD_KEY, pw);
  document.getElementById("gate-error").textContent = "";
  showGateOrLoad();
}
function logout() {
  sessionStorage.removeItem(PASSWORD_KEY);
  showGateOrLoad();
}

function showGateOrLoad() {
  const hasPw = getPassword().length > 0;
  document.getElementById("gate").classList.toggle("hidden", hasPw);
  document.getElementById("load-panel").classList.toggle("hidden", !hasPw);
  if (!hasPw) {
    document.getElementById("case-content").classList.add("hidden");
    const pwInput = document.getElementById("password-input");
    if (pwInput) pwInput.focus();
    return;
  }

  // Only initialise the search landing when we're on it; if a case
  // is already loaded (?contactId= short-circuit, or opened via the
  // picker earlier) leave it alone.
  if (!document.getElementById("case-content").classList.contains("hidden")) return;

  // ?contactId= in the URL → load that case directly, skipping search.
  // Used by support links and by the strategist pasting an ID into the
  // URL bar. Only trips once per page load.
  if (!window.__caseShortCircuitChecked) {
    window.__caseShortCircuitChecked = true;
    try {
      var urlParams = new URLSearchParams(window.location.search);
      var qsContactId = urlParams.get("contactId");
      if (qsContactId) {
        document.getElementById("contact-id").value = qsContactId;
        loadCase();
        return;
      }
    } catch { /* URLSearchParams not supported — fall through to search */ }
  }

  renderRecentCases();
  runSearch("");
}

// --- Recent-cases management (localStorage) ---------------------------
// Keyed by origin + password-key so a strategist using multiple HL
// locations in the same browser (unlikely but possible) sees separate
// recents. localStorage can throw in private mode or when the storage
// quota is exhausted; every read and write is try/catch'd so the main
// UI never breaks because of it.
var RECENT_KEY = "asksolomon_recent_bga_cases";
var RECENT_MAX = 5;

function readRecentCases() {
  try {
    var raw = localStorage.getItem(RECENT_KEY);
    if (!raw) return [];
    var parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch { return []; }
}
function writeRecentCases(arr) {
  try { localStorage.setItem(RECENT_KEY, JSON.stringify(arr.slice(0, RECENT_MAX))); }
  catch { /* ignore */ }
}
function pushRecentCase(entry) {
  if (!entry || !entry.contactId) return;
  var list = readRecentCases().filter(function (r) { return r && r.contactId !== entry.contactId; });
  list.unshift({
    contactId: entry.contactId,
    name: entry.name || "",
    company: entry.company || "",
    email: entry.email || "",
    openedAt: new Date().toISOString(),
  });
  writeRecentCases(list);
}
function renderRecentCases() {
  var section = document.getElementById("recent-cases-section");
  var list = document.getElementById("recent-cases-list");
  if (!section || !list) return;
  var recents = readRecentCases();
  if (!recents.length) {
    section.classList.add("hidden");
    list.innerHTML = "";
    return;
  }
  section.classList.remove("hidden");
  // Open buttons carry data-* attributes read by a delegated click
  // handler (wireCardOpenDelegation below). We MUST NOT embed
  // JSON-stringified values directly into an onclick="…" attribute
  // the way an earlier revision did — JSON.stringify("abc") emits
  // "abc" (with the quotes), which the HTML parser treats as the
  // attribute's closing quote and truncates everything after it,
  // breaking every Open button. See Codex P1 on #125.
  list.innerHTML = recents.map(function (r) {
    var company = esc(r.company || "(no company)");
    var person = esc(r.name || "(no name)") + (r.email ? " · " + esc(r.email) : "");
    return (
      '<div class="case-card">' +
        '<div class="case-card-main">' +
          '<div class="case-card-company">' + company + '</div>' +
          '<div class="case-card-person">' + person + '</div>' +
        '</div>' +
        '<button class="case-card-open" type="button"' +
          ' data-contact-id="' + esc(r.contactId) + '"' +
          ' data-name="' + esc(r.name || "") + '"' +
          ' data-company="' + esc(r.company || "") + '"' +
          ' data-email="' + esc(r.email || "") + '"' +
        '>Open →</button>' +
      '</div>'
    );
  }).join("");
}

// --- Search ----------------------------------------------------------
// Debounced free-text search over swot_paid_297 contacts. The server
// does the GHL fetch + tag filter + badge computation; this file is
// just the renderer.
var __searchDebounceTimer = null;
var __searchSeq = 0;
function onSearchInput() {
  var q = document.getElementById("case-search").value;
  clearTimeout(__searchDebounceTimer);
  __searchDebounceTimer = setTimeout(function () { runSearch(q); }, 250);
}
async function runSearch(q) {
  var mySeq = ++__searchSeq;
  var statusEl = document.getElementById("search-status");
  var resultsEl = document.getElementById("search-results");
  var emptyEl = document.getElementById("search-empty");
  var errEl = document.getElementById("search-error");
  if (!statusEl || !resultsEl) return;
  errEl.classList.add("hidden");
  emptyEl.classList.add("hidden");
  statusEl.classList.remove("hidden");
  statusEl.textContent = "Loading cases…";

  var r;
  try {
    r = await callApi("/asksolomon/case/search", { q: q || "", limit: 25 });
  } catch (err) {
    if (mySeq !== __searchSeq) return;
    statusEl.classList.add("hidden");
    errEl.textContent = "Search failed: " + (err && err.message ? err.message : String(err));
    errEl.classList.remove("hidden");
    return;
  }
  if (mySeq !== __searchSeq) return;
  if (r.status === 401) { logout(); return; }
  statusEl.classList.add("hidden");
  if (!r.data.success) {
    errEl.textContent = "Search failed: " + (r.data.error || "unknown");
    errEl.classList.remove("hidden");
    return;
  }
  var contacts = Array.isArray(r.data.contacts) ? r.data.contacts : [];
  if (!contacts.length) {
    resultsEl.innerHTML = "";
    emptyEl.classList.remove("hidden");
    emptyEl.textContent = q
      ? ("No BGA cases match “" + q + "”.")
      : "No active BGA cases yet. Buy signals apply the swot_paid_297 tag; cases appear once that fires.";
    return;
  }
  resultsEl.innerHTML = contacts.map(renderCaseCard).join("");
}
function renderCaseCard(c) {
  var company = esc(c.company || "(no company)");
  var personBits = [];
  if (c.name) personBits.push(esc(c.name));
  if (c.email) personBits.push(esc(c.email));
  var person = personBits.length ? personBits.join(" · ") : "(no contact details)";
  var badgeHtml = (c.badges || []).map(function (b) {
    return '<span class="status-badge ' + esc(b) + '">' + esc(badgeLabel(b)) + '</span>';
  }).join("");
  // See the note on wireCardOpenDelegation / Codex P1 on #125 — Open
  // buttons carry data-* attributes, never an inline JSON onclick.
  return (
    '<div class="case-card" data-status="' + esc(c.status || "") + '">' +
      '<div class="case-card-main">' +
        '<div class="case-card-company">' + company + '</div>' +
        '<div class="case-card-person">' + person + '</div>' +
        (badgeHtml ? '<div class="case-card-badges">' + badgeHtml + '</div>' : '') +
      '</div>' +
      '<button class="case-card-open" type="button"' +
        ' data-contact-id="' + esc(c.contactId) + '"' +
        ' data-name="' + esc(c.name || "") + '"' +
        ' data-company="' + esc(c.company || "") + '"' +
        ' data-email="' + esc(c.email || "") + '"' +
      '>Open →</button>' +
    '</div>'
  );
}

// Delegated click handler for every Open button rendered inside the
// search-results and recent-cases-list containers. One listener per
// container, wired once; subsequent innerHTML updates don't need
// re-wiring because the listener lives on the container element,
// not on the buttons.
//
// Why delegation and not inline onclick: inline onclick attributes
// require the HTML attribute to carry a JS literal that is also safe
// inside its own double-quoted enclosure. JSON.stringify() emits
// "..." (with the quotes), which the HTML parser treats as the
// attribute's closing quote and truncates everything after it. See
// Codex P1 on #125 — every Open button was unclickable in prod
// until this landed.
function wireCardOpenDelegation() {
  ["search-results", "recent-cases-list"].forEach(function (id) {
    var container = document.getElementById(id);
    if (!container || container.__wiredOpenDelegate) return;
    container.__wiredOpenDelegate = true;
    container.addEventListener("click", function (e) {
      var tgt = e.target;
      if (!tgt || !tgt.closest) return;
      var btn = tgt.closest(".case-card-open[data-contact-id]");
      if (!btn || !container.contains(btn)) return;
      var contactId = btn.getAttribute("data-contact-id") || "";
      if (!contactId) return;
      openCase(contactId, {
        name:    btn.getAttribute("data-name")    || "",
        company: btn.getAttribute("data-company") || "",
        email:   btn.getAttribute("data-email")   || "",
      });
    });
  });
}
function badgeLabel(status) {
  switch (status) {
    case "needs-financials": return "Needs financials";
    case "needs-roadmap":    return "Needs roadmap";
    case "ready-for-call":   return "Ready for call";
    case "ready-to-finalize":return "Ready to finalize";
    case "sent":             return "Sent";
    default: return status || "";
  }
}

// --- openCase: open a case from the picker --------------------------
// Wraps the existing loadCase() flow: writes the chosen contactId into
// the (hidden) raw-id input, records the open in the Recent cases
// list, then delegates to loadCase() for the actual bundle fetch. The
// display info (name/company/email) is handed to renderClientHeader
// via a module-scoped stash so the clean header can read it even if
// the bundle doesn't carry it.
var __pendingDisplayInfo = null;
function openCase(contactId, displayInfo) {
  if (!contactId) return;
  __pendingDisplayInfo = displayInfo || null;
  pushRecentCase({
    contactId: contactId,
    name: displayInfo && displayInfo.name,
    company: displayInfo && displayInfo.company,
    email: displayInfo && displayInfo.email,
  });
  document.getElementById("contact-id").value = contactId;
  loadCase();
}

async function callApi(path, body) {
  const res = await fetch(path, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-console-password": getPassword(),
    },
    body: JSON.stringify(body),
  });
  const text = await res.text();
  let data;
  try { data = JSON.parse(text); } catch { data = { success: false, error: "Non-JSON response: " + text.slice(0, 200) }; }
  return { status: res.status, data };
}

function showLoadError(msg) {
  const el = document.getElementById("load-error");
  el.textContent = msg;
  el.classList.remove("hidden");
}
function clearLoadError() {
  document.getElementById("load-error").classList.add("hidden");
}

async function loadCase() {
  clearLoadError();
  const contactId = document.getElementById("contact-id").value.trim();
  if (!contactId) {
    showLoadError("Contact ID required.");
    return;
  }
  const btn = document.getElementById("load-button");
  btn.disabled = true;
  btn.textContent = "Loading…";
  try {
    const [bundleRes, auditRes] = await Promise.all([
      callApi("/asksolomon/case/load", { contactId }),
      callApi("/asksolomon/case/audit-gaps", { contactId }),
    ]);
    if (bundleRes.status === 401 || auditRes.status === 401) {
      logout();
      showLoadError("Unauthorized — password rejected. Re-enter and try again.");
      return;
    }
    if (!bundleRes.data.success) {
      showLoadError("Case load failed: " + (bundleRes.data.error || "unknown"));
      return;
    }
    renderCase(bundleRes.data, auditRes.data);
  } catch (err) {
    showLoadError("Request failed: " + (err && err.message ? err.message : String(err)));
  } finally {
    btn.disabled = false;
    btn.textContent = "Load case";
  }
}

function esc(s) {
  if (s === null || s === undefined) return "";
  return String(s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function classificationPill(c) {
  const cls = c === "rehab" ? "pill-rehab" : c === "needs-attention" ? "pill-needs" : "pill-growth";
  return '<span class="pill ' + cls + '">' + esc(c) + '</span>';
}

// Shown until Solomon has written Part 1 (business_playbook). A direct
// $297 buyer lands here between payment and intake.
function intakeWaitingBanner(bundle) {
  if (bundle.intake_status !== "waiting_for_intake") return "";
  return '<div class="error-banner" style="background:#fffbeb;border-color:#f59e0b;color:#92400e;margin-bottom:10px;">'
    + '<strong>Waiting for intake.</strong> Solomon has not written Part 1 yet. '
    + 'The path and flags below are provisional until the intake survey is in.'
    + '</div>';
}

function classificationSourceNote(bundle) {
  if (bundle.classification_source !== "derived") return "";
  return ' <span style="font-size:12px;color:#6b7280;">(from tags, no Solomon path yet)</span>';
}

function renderHeader(bundle) {
  const d = bundle.status && typeof bundle.status.day_since_paid_297 === "number"
    ? bundle.status.day_since_paid_297 + " day" + (bundle.status.day_since_paid_297 === 1 ? "" : "s")
    : "—";
  const oppFlags = Array.isArray(bundle.opportunity_flags) && bundle.opportunity_flags.length
    ? bundle.opportunity_flags.map(t => '<span class="tag opp">' + esc(t) + '</span>').join(" ")
    : '<span class="tag">none</span>';

  // Clean client header — PR 125. Reads from the bundle's new
  // contact_name / contact_email fields, falling back to the stashed
  // display info from the picker if the bundle didn't carry them
  // (older bundles, URL short-circuit before case_load caught up).
  const businessName = bundle.business_name || (__pendingDisplayInfo && __pendingDisplayInfo.company) || "(no business name set)";
  const personName = bundle.contact_name || (__pendingDisplayInfo && __pendingDisplayInfo.name) || "";
  const personEmail = bundle.contact_email || (__pendingDisplayInfo && __pendingDisplayInfo.email) || "";
  __pendingDisplayInfo = null;

  const contactLine = [
    personName ? esc(personName) : "",
    personEmail ? '<a href="mailto:' + esc(personEmail) + '">' + esc(personEmail) + '</a>' : "",
  ].filter(Boolean).join(" · ") || '<span style="color:#9ca3af;">(no contact details on file)</span>';

  const idJson = JSON.stringify(bundle.contactId || "");
  const html = \`
    <div class="client-header-eyebrow">\${esc(businessName)}</div>
    \${intakeWaitingBanner(bundle)}
    <div class="client-header-name">\${classificationPill(bundle.classification)}\${classificationSourceNote(bundle)}</div>
    <div class="client-header-contact">\${contactLine}</div>
    <div class="status-row" style="margin-top:12px;">
      <div class="status-item"><span class="k">Day since paid_297</span><span class="v">\${d}</span></div>
      <div class="status-item"><span class="k">Rehab flag</span><span class="v">\${bundle.rehab_flag ? "true" : "false"}</span></div>
    </div>
    <div style="margin-top:12px;">
      <div class="status-item" style="margin-bottom:4px;"><span class="k">Opportunity flags</span></div>
      <div class="tag-row">\${oppFlags}</div>
    </div>
    <div class="client-header-meta">
      <details>
        <summary>Advanced · contact ID</summary>
        <div class="client-header-id-box">
          <code>\${esc(bundle.contactId)}</code>
          <button onclick="copyText(\${idJson})">Copy</button>
        </div>
      </details>
    </div>
  \`;
  document.getElementById("case-header").innerHTML = html;
}
function copyText(s) {
  try { navigator.clipboard.writeText(String(s)); } catch { /* ignore */ }
}

function renderAudit(bundle, auditData) {
  const pane = document.getElementById("audit-pane");
  if (!auditData || !auditData.success) {
    const err = auditData && auditData.error ? auditData.error : "audit failed";
    pane.innerHTML = '<div class="error-banner">Audit failed: ' + esc(err) + '</div>';
    return;
  }
  const items = [];
  items.push('<div class="case-state-row">');
  items.push(stateTile("Intake present", auditData.intake_present));
  items.push(stateTile("Strategist brief present", auditData.strategist_brief_present));
  items.push(stateTile("Full diagnostic present", auditData.full_diagnostic_present));
  items.push('</div>');

  const vf = auditData.verified_financials || { present_metric_ids: [], missing_metric_ids: [], entries_count: 0 };
  items.push('<div style="margin-top:14px;font-size:12px;color:#6b7280;">Canonical metric coverage: '
    + esc(vf.present_metric_ids.length) + ' present / '
    + esc(vf.present_metric_ids.length + vf.missing_metric_ids.length) + ' total ('
    + esc(vf.entries_count) + ' entries written)</div>');
  pane.innerHTML = items.join("");
}

function stateTile(label, truthy) {
  return '<div class="case-state-item ' + (truthy ? "yes" : "no") + '">'
    + '<span class="k">' + esc(label) + '</span>'
    + '<span class="v">' + (truthy ? "yes" : "no") + '</span>'
    + '</div>';
}

// Module state for the write form: the current contactId, the latest
// entries_hash the server handed us, and the canonical metrics spec
// so we can shape-adapt the value input on each metric change.
let currentContactId = "";
let currentEntriesHash = "";
let canonicalMetricsSpec = {};

function renderVerifiedFinancials(bundle) {
  const pane = document.getElementById("verified-financials-pane");
  const vf = bundle.verified_financials || { entries: [], present_metric_ids: [], missing_metric_ids: [] };
  const canonical = bundle.canonical_metrics || {};
  const byMetric = {};
  for (const e of vf.entries || []) {
    if (e && e.metric_id) byMetric[e.metric_id] = e;
  }
  const cards = [];
  for (const id of Object.keys(canonical)) {
    const spec = canonical[id];
    const entry = byMetric[id];
    if (entry) {
      cards.push('<div class="metric-card">'
        + '<div class="label">' + esc(spec.label || id) + '</div>'
        + '<div class="value">' + esc(formatValue(entry.value, spec)) + '</div>'
        + '</div>');
    } else {
      cards.push('<div class="metric-card missing">'
        + '<div class="label">' + esc(spec.label || id) + '</div>'
        + '<div class="value">missing</div>'
        + '</div>');
    }
  }
  pane.innerHTML = '<div class="metric-grid">' + cards.join("") + '</div>';

  // Keep the write form synced with the current bundle.
  canonicalMetricsSpec = canonical;
  currentEntriesHash = vf.entries_hash || "";
  populateVfMetricDropdown(canonical);
  renderVfValueInput();
}

function populateVfMetricDropdown(canonical) {
  const sel = document.getElementById("vf-metric");
  if (!sel) return;
  const prev = sel.value;
  sel.innerHTML = "";
  const first = document.createElement("option");
  first.value = "";
  first.textContent = "— pick a metric —";
  sel.appendChild(first);
  for (const id of Object.keys(canonical)) {
    const opt = document.createElement("option");
    opt.value = id;
    opt.textContent = (canonical[id].label || id);
    sel.appendChild(opt);
  }
  if (prev && canonical[prev]) sel.value = prev;
}

function renderVfValueInput() {
  const wrap = document.getElementById("vf-value-wrap");
  if (!wrap) return;
  const metricId = document.getElementById("vf-metric").value;
  const spec = metricId ? canonicalMetricsSpec[metricId] : null;

  if (!spec) {
    wrap.innerHTML =
      '<label for="vf-value">Value</label>' +
      '<input id="vf-value" type="text" placeholder="(pick a metric)" disabled>';
    return;
  }

  if (spec.shape === "ar_aging") {
    wrap.innerHTML =
      '<label>AR aging (' + esc(spec.unit || "USD") + ')</label>' +
      '<div style="display:flex; gap:8px;">' +
        '<input id="vf-value-d30"      type="number" min="0" step="0.01" placeholder="30 days">' +
        '<input id="vf-value-d60"      type="number" min="0" step="0.01" placeholder="60 days">' +
        '<input id="vf-value-d90plus"  type="number" min="0" step="0.01" placeholder="90+ days">' +
      '</div>';
    return;
  }

  if (spec.shape === "tax_enum") {
    wrap.innerHTML =
      '<label for="vf-value">Status</label>' +
      '<select id="vf-value">' +
        '<option value="">— pick —</option>' +
        '<option value="current">current</option>' +
        '<option value="behind">behind</option>' +
        '<option value="in_default">in_default</option>' +
      '</select>';
    return;
  }

  if (spec.shape === "text") {
    wrap.innerHTML =
      '<label for="vf-value">' + esc(spec.label || "Value") + '</label>' +
      '<input id="vf-value" type="text" placeholder="free-form text">';
    return;
  }

  // Default: number
  const unitHint = spec.unit ? " (" + esc(spec.unit) + ")" : "";
  wrap.innerHTML =
    '<label for="vf-value">Value' + unitHint + '</label>' +
    '<input id="vf-value" type="number" step="0.01" placeholder="e.g. 184221">';
}

function readVfValueFromForm(metricId) {
  const spec = canonicalMetricsSpec[metricId];
  if (!spec) return { ok: false, error: "pick a metric" };

  if (spec.shape === "ar_aging") {
    const d30 = parseFloat(document.getElementById("vf-value-d30").value);
    const d60 = parseFloat(document.getElementById("vf-value-d60").value);
    const d90 = parseFloat(document.getElementById("vf-value-d90plus").value);
    if (![d30, d60, d90].every(Number.isFinite)) {
      return { ok: false, error: "AR aging requires three numeric values" };
    }
    return { ok: true, value: { d30, d60, d90_plus: d90 } };
  }
  if (spec.shape === "tax_enum") {
    const v = document.getElementById("vf-value").value;
    if (!v) return { ok: false, error: "pick a status" };
    return { ok: true, value: v };
  }
  if (spec.shape === "text") {
    const v = document.getElementById("vf-value").value.trim();
    if (!v) return { ok: false, error: "value required" };
    return { ok: true, value: v };
  }
  // number
  const v = parseFloat(document.getElementById("vf-value").value);
  if (!Number.isFinite(v)) return { ok: false, error: "numeric value required" };
  return { ok: true, value: v };
}

function showVfError(msg, offerRefresh) {
  const el = document.getElementById("vf-form-error");
  el.innerHTML = "";
  const span = document.createElement("span");
  span.textContent = msg;
  el.appendChild(span);
  if (offerRefresh) {
    el.appendChild(document.createTextNode(" "));
    const btn = document.createElement("button");
    btn.textContent = "Refresh now";
    btn.className = "btn";
    btn.style.marginLeft = "8px";
    btn.onclick = () => { clearVfMessages(); loadCase(); };
    el.appendChild(btn);
  }
  el.classList.remove("hidden");
  document.getElementById("vf-form-success").classList.add("hidden");
}
function showVfSuccess(msg) {
  const el = document.getElementById("vf-form-success");
  el.textContent = msg;
  el.classList.remove("hidden");
  document.getElementById("vf-form-error").classList.add("hidden");
}
function clearVfMessages() {
  document.getElementById("vf-form-error").classList.add("hidden");
  document.getElementById("vf-form-success").classList.add("hidden");
}

async function saveVerifiedFinancial() {
  clearVfMessages();
  if (!currentContactId) {
    showVfError("Load a case first.", false);
    return;
  }
  const metricId = document.getElementById("vf-metric").value;
  if (!metricId) { showVfError("Pick a metric.", false); return; }
  const period = document.getElementById("vf-period").value.trim();
  const sourceDoc = document.getElementById("vf-source-doc").value.trim();
  const note = document.getElementById("vf-note").value.trim();
  if (!period) { showVfError("Period required (e.g. 2026-09-30).", false); return; }
  if (!sourceDoc) { showVfError("Source document required.", false); return; }

  const v = readVfValueFromForm(metricId);
  if (!v.ok) { showVfError(v.error, false); return; }

  const entry = { metric_id: metricId, value: v.value, period, source_doc: sourceDoc };
  if (note) entry.note = note;

  const btn = document.getElementById("vf-save-button");
  btn.disabled = true;
  const prevLabel = btn.textContent;
  btn.textContent = "Saving…";
  // Codex P1 on #98: pin to request-time case.
  const requestedContactId = currentContactId;
  try {
    const { status, data } = await callApi("/asksolomon/case/verified-financials", {
      contactId: requestedContactId,
      entry,
      expected_entries_hash: currentEntriesHash,
    });
    if (status === 401) {
      logout();
      showVfError("Unauthorized — password rejected.", false);
      return;
    }
    if (requestedContactId !== currentContactId) return;
    if (status === 409 || data.conflict === true) {
      // Someone else wrote first — bring the UI back in sync.
      currentEntriesHash = data.current_entries_hash || currentEntriesHash;
      showVfError("Another save landed first — refresh and try again.", true);
      return;
    }
    if (!data.success) {
      showVfError("Save failed: " + (data.error || "unknown"), false);
      return;
    }
    currentEntriesHash = data.entries_hash || "";
    // Rebuild the metric cards from the server's authoritative array
    // without a round-trip to re-load everything else.
    renderVerifiedFinancials({
      verified_financials: {
        entries: data.entries,
        entries_hash: currentEntriesHash,
      },
      canonical_metrics: canonicalMetricsSpec,
    });
    showVfSuccess('Saved "' + (canonicalMetricsSpec[metricId]?.label || metricId) + '".');
    // Clear value / note / period / source_doc for the next entry; keep
    // the metric picker so the strategist can edit the same slot again.
    document.getElementById("vf-period").value = "";
    document.getElementById("vf-source-doc").value = "";
    document.getElementById("vf-note").value = "";
    renderVfValueInput();
  } catch (err) {
    // (Codex P2 on #99) Guard the catch too — a case-switch mid-flight
    // mustn't surface A's network error on B's panel.
    if (requestedContactId !== currentContactId) return;
    showVfError("Request failed: " + (err && err.message ? err.message : String(err)), false);
  } finally {
    btn.disabled = false;
    btn.textContent = prevLabel;
  }
}

function formatValue(v, spec) {
  if (v === null || v === undefined) return "—";
  if (spec && spec.shape === "ar_aging" && typeof v === "object") {
    return "30: " + (v.d30 ?? "—") + "  ·  60: " + (v.d60 ?? "—") + "  ·  90+: " + (v.d90_plus ?? "—");
  }
  if (typeof v === "number") return v.toLocaleString();
  return String(v);
}

function renderCaseState(bundle) {
  const pane = document.getElementById("case-state-pane");
  const s = bundle.case_state || {};
  const parts = [];
  parts.push(stateTile("Financial request list drafted", s.financial_request_list_drafted));
  parts.push(stateTile("Growth plan draft present", s.growth_plan_draft_present));
  parts.push(stateTile("Prep brief present", s.prep_brief_present));
  parts.push(stateTile("Red-team report present", s.red_team_report_present));
  parts.push('<div class="case-state-item"><span class="k">Decisions recorded</span><span class="v">'
    + esc(s.decisions_count ?? 0) + '</span></div>');
  parts.push('<div class="case-state-item"><span class="k">Services selected</span><span class="v">'
    + (Array.isArray(s.services_selected) && s.services_selected.length
      ? s.services_selected.map(id => '<span class="tag">' + esc(id) + '</span>').join(" ")
      : "none") + '</span></div>');
  pane.innerHTML = '<div class="case-state-row">' + parts.join("") + '</div>';
}

// renderContentPane — show one of Solomon's stored report fields.
//
// For HTML content (business_playbook, swot_full_report, and the HTML
// variant of strategist_brief) the strategist needs to SEE the
// rendered report, not read a wall of inline-styled divs. We render
// it in a sandboxed iframe (sandbox="allow-same-origin" keeps scripts
// blocked but lets the parent read scrollHeight to auto-grow), with
// a one-click "View source" toggle for debug and copy-paste.
//
// The sniff: anything containing an HTML-ish tag. False negatives
// (text that happens to look like <foo>) show as source, which is
// strictly worse but not broken. False positives (plain text that
// contains "<...>") render as HTML, which iframes handle fine.
//
// The content is Solomon-generated and stored in GHL, not posted by
// a customer — so there's no XSS worry here. The sandbox is defence
// in depth. The base-target meta forces links inside the report to
// open in a new tab (otherwise they would navigate the iframe
// itself, which from a sandboxed frame is blocked anyway).
function renderWaitingPane(id) {
  const pane = document.getElementById(id);
  if (!pane) return;
  pane.className = "section-content empty";
  pane.textContent = "Waiting for intake. Solomon writes Part 1 here once the intake survey is in.";
  pane.removeAttribute("data-rich");
}

function renderContentPane(id, content) {
  const pane = document.getElementById(id);
  if (!pane) return;
  if (!content || !String(content).trim()) {
    pane.className = "section-content empty";
    pane.textContent = "— not present —";
    pane.removeAttribute("data-rich");
    return;
  }
  const text = String(content);
  if (!looksLikeHTML(text)) {
    pane.className = "section-content";
    pane.textContent = text;
    pane.removeAttribute("data-rich");
    return;
  }
  pane.className = "rich-pane";
  pane.setAttribute("data-rich", "1");
  const CSS = 'body{margin:0;padding:16px;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",system-ui,sans-serif;color:#1a1a1a;background:#ffffff;font-size:14px;line-height:1.6}img{max-width:100%;height:auto}';
  const srcdoc = '<!doctype html><html><head><meta charset="utf-8"><base target="_blank"><style>'
    + CSS + '</style></head><body>' + text + '</body></html>';
  pane.innerHTML = ''
    + '<div class="rich-pane-toolbar">'
      + '<button type="button" class="rich-toggle" data-mode="rendered">View source</button>'
    + '</div>'
    + '<iframe class="rich-pane-iframe" sandbox="allow-same-origin" srcdoc="' + esc(srcdoc) + '"></iframe>'
    + '<pre class="rich-pane-source hidden"></pre>';
  // Stash the raw source as a non-attribute property so the toggle
  // can swap to it on demand without re-reading the (escaped) srcdoc.
  pane._richSource = text;
  wireRichPaneToggle(pane);
  autoGrowRichPaneIframe(pane);
}

function looksLikeHTML(text) {
  // A single HTML-ish tag anywhere is enough to flip to rich render.
  // We don't try to be clever about markdown vs HTML — Solomon's
  // report fields consistently open with <div ...> or <h1 ...>.
  return /<[a-z][^<>]*>/i.test(text);
}

function wireRichPaneToggle(pane) {
  const btn = pane.querySelector(".rich-toggle");
  const iframe = pane.querySelector(".rich-pane-iframe");
  const pre = pane.querySelector(".rich-pane-source");
  if (!btn || !iframe || !pre) return;
  btn.addEventListener("click", function () {
    const mode = btn.getAttribute("data-mode");
    if (mode === "rendered") {
      // Populate the source pre lazily — the raw HTML can be large,
      // and the strategist rarely needs to see it.
      if (!pre.textContent) pre.textContent = pane._richSource || "";
      iframe.classList.add("hidden");
      pre.classList.remove("hidden");
      btn.textContent = "View rendered";
      btn.setAttribute("data-mode", "source");
    } else {
      iframe.classList.remove("hidden");
      pre.classList.add("hidden");
      btn.textContent = "View source";
      btn.setAttribute("data-mode", "rendered");
    }
  });
}

function autoGrowRichPaneIframe(pane) {
  const iframe = pane.querySelector(".rich-pane-iframe");
  if (!iframe) return;
  iframe.addEventListener("load", function () {
    try {
      const doc = iframe.contentDocument;
      if (doc && doc.body) {
        // +20px cushion for footer whitespace so the last line isn't
        // flush against the iframe's bottom edge.
        iframe.style.height = (doc.body.scrollHeight + 20) + "px";
      }
    } catch { /* cross-origin or sandbox-blocked — leave at CSS min-height */ }
  });
}

function renderCase(bundle, auditData) {
  document.getElementById("case-content").classList.remove("hidden");
  currentContactId = bundle.contactId || "";
  // (Codex P1 fixup on #106) Per-case state resets. Any strategist
  // workflow that holds unsent state in a module variable keyed to
  // the previously-loaded contact MUST clear it before we render the
  // new case — otherwise clicking Verify/Confirm on a leftover row
  // would submit the old contact's extracted data against the new
  // contactId. The document-extraction candidate list is the
  // concrete offender today; call-decisions and approve-and-send
  // reset via their own render functions below.
  resetDocumentExtractionState();
  renderHeader(bundle);
  renderAudit(bundle, auditData);
  renderVerifiedFinancials(bundle);
  renderCaseState(bundle);
  renderRoadmap(bundle);
  renderOverrides();
  renderPrepBrief(bundle);
  renderCallNotes();
  renderApproveAndSend(bundle);
  const intake = bundle.intake || {};
  renderContentPane("strategist-brief-pane", intake.strategist_brief);
  if (bundle.intake_status === "waiting_for_intake") {
    renderWaitingPane("business-playbook-pane");
  } else {
    renderContentPane("business-playbook-pane", intake.business_playbook);
  }
  renderContentPane("full-diagnostic-pane", intake.full_diagnostic);
}

// -------- Process Call Notes panel (PR 9) --------

// Module state: the latest extracted record from the server, held
// in memory until the strategist clicks Confirm. Spec §4.7: nothing
// is committed until the strategist confirms.
let callDecisionsRecord = null;
let callDecisionsCatalogIds = [];

function renderCallNotes() {
  const pane = document.getElementById("call-notes-pane");
  pane.innerHTML = ''
    + '<div style="font-size:12px;color:#6b7280;margin-bottom:8px;">Paste the call notes verbatim. The parser produces an 11-section structured record; the strategist reviews it, edits the services_selected list, and clicks Confirm to save. Nothing is written until Confirm.</div>'
    + '<textarea id="call-notes-textarea" rows="8" style="width:100%;padding:10px;border:1px solid #d1d5db;border-radius:6px;font-family:inherit;font-size:13px;" placeholder="— paste call notes here —"></textarea>'
    + '<div class="generate-row" style="margin-top:10px;">'
      + '<div></div>'
      + '<button class="primary" onclick="extractCallDecisions()" id="extract-call-decisions-btn">Parse call notes</button>'
    + '</div>'
    + '<div id="call-decisions-error" class="error-banner hidden" style="margin-top:10px;"></div>'
    + '<div id="call-decisions-preview" class="hidden" style="margin-top:12px;"></div>';
  callDecisionsRecord = null;
  callDecisionsCatalogIds = [];
}

async function extractCallDecisions() {
  if (!currentContactId) return;
  const btn = document.getElementById("extract-call-decisions-btn");
  if (!btn) return;
  const notes = document.getElementById("call-notes-textarea").value.trim();
  if (!notes) { showCallDecisionsError("Paste call notes first."); return; }
  showCallDecisionsError(null);

  const requestedContactId = currentContactId;
  const prev = btn.textContent;
  btn.disabled = true;
  btn.textContent = "Parsing… (20–40s)";
  try {
    const { status, data } = await callApi("/asksolomon/case/extract-call-decisions", {
      contactId: requestedContactId,
      notes,
    });
    if (status === 401) { logout(); return; }
    if (requestedContactId !== currentContactId) return;
    if (!data.success) {
      showCallDecisionsError("Parse failed: " + (data.error || "unknown"));
      return;
    }
    callDecisionsRecord = data.record;
    callDecisionsCatalogIds = Array.isArray(data.catalog_service_ids) ? data.catalog_service_ids : [];
    renderCallDecisionsPreview();
  } catch (err) {
    if (requestedContactId !== currentContactId) return;
    showCallDecisionsError("Request failed: " + (err && err.message ? err.message : String(err)));
  } finally {
    btn.disabled = false;
    btn.textContent = prev;
  }
}

function renderCallDecisionsPreview() {
  const preview = document.getElementById("call-decisions-preview");
  if (!preview || !callDecisionsRecord) return;
  const r = callDecisionsRecord;
  const sections = [
    { slug: "priorities_confirmed", title: "Priorities confirmed" },
    { slug: "priorities_changed", title: "Priorities changed" },
    { slug: "client_corrections", title: "Client corrections" },
    { slug: "ninety_day_commitments", title: "90-day commitments" },
    { slug: "six_month_direction", title: "6-month direction" },
    { slug: "twelve_month_goals", title: "12-month goals / reassessment" },
    { slug: "next_steps", title: "Next steps" },
    { slug: "services_discussed", title: "Services discussed" },
    { slug: "services_selected", title: "Services selected" },
    { slug: "services_declined_or_deferred", title: "Services declined / deferred" },
    { slug: "follow_up_needed", title: "Follow-up needed" },
  ];
  const parts = [];
  parts.push('<div style="font-size:11px; text-transform:uppercase; letter-spacing:1.5px; color:#6b7280; font-weight:600; margin-bottom:8px;">Parsed record (nothing committed yet)</div>');
  for (const s of sections) {
    const items = Array.isArray(r[s.slug]) ? r[s.slug] : [];
    parts.push('<div class="section-block">');
    parts.push('<div class="section-header"><div class="title">' + esc(s.title) + '</div></div>');
    if (items.length === 0) {
      parts.push('<div class="section-body"><em style="color:#9ca3af;">(empty)</em></div>');
    } else {
      parts.push('<ul class="section-body" style="margin:0; padding-left:20px;">');
      for (const item of items) parts.push('<li>' + esc(item) + '</li>');
      parts.push('</ul>');
    }
    parts.push('</div>');
  }
  // Services selected — editable (checkbox grid of catalog_service_ids + the extracted ones).
  const extractedSelected = new Set(Array.isArray(r.services_selected) ? r.services_selected : []);
  parts.push('<div class="section-block" style="margin-top:10px;">');
  parts.push('<div class="section-header"><div class="title">Services selected (edit before Confirm)</div></div>');
  parts.push('<div class="section-body">');
  if (callDecisionsCatalogIds.length === 0) {
    parts.push('<em style="color:#9ca3af;">(catalog empty)</em>');
  } else {
    parts.push('<div class="tag-row">');
    for (const id of callDecisionsCatalogIds) {
      const checked = extractedSelected.has(id) ? "checked" : "";
      parts.push('<label style="display:flex;align-items:center;gap:6px;font-size:12px;">');
      parts.push('<input type="checkbox" class="service-select-cb" value="' + esc(id) + '" ' + checked + '> ' + esc(id));
      parts.push('</label>');
    }
    parts.push('</div>');
  }
  parts.push('</div>');
  parts.push('</div>');
  parts.push('<div class="generate-row" style="margin-top:12px;">');
  parts.push('<div>Confirm writes <code>swot_bga_decisions</code> + <code>swot_bga_services_selected</code>. No tags fire.</div>');
  parts.push('<button class="primary" onclick="confirmCallDecisions()" id="confirm-call-decisions-btn">Confirm and save</button>');
  parts.push('</div>');
  preview.innerHTML = parts.join("");
  preview.classList.remove("hidden");
}

async function confirmCallDecisions() {
  if (!currentContactId || !callDecisionsRecord) return;
  const btn = document.getElementById("confirm-call-decisions-btn");
  if (!btn) return;
  showCallDecisionsError(null);
  const requestedContactId = currentContactId;
  // Pull the strategist's current selection from the checkbox grid
  // (overrides the extracted value).
  const selected = [];
  for (const cb of document.querySelectorAll(".service-select-cb")) {
    if (cb.checked) selected.push(cb.value);
  }
  const prev = btn.textContent;
  btn.disabled = true;
  btn.textContent = "Saving…";
  try {
    const { status, data } = await callApi("/asksolomon/case/confirm-call-decisions", {
      contactId: requestedContactId,
      decisions: callDecisionsRecord,
      services_selected: selected,
    });
    if (status === 401) { logout(); return; }
    if (requestedContactId !== currentContactId) return;
    if (!data.success) {
      showCallDecisionsError("Save failed: " + (data.error || "unknown"));
      return;
    }
    callDecisionsRecord = data.decisions;
    renderCallDecisionsPreview();
    // (Codex P2 on #100) services_selected is now an array of
    // { service_id, status, reason }; count only true "selected"
    // entries for the UI confirmation line.
    const entries = Array.isArray(data.services_selected) ? data.services_selected : [];
    const n = entries.filter((e) => e && e.status === "selected").length;
    const nx = entries.length - n;
    showCallDecisionsError(
      "Saved. " + n + " selected"
      + (nx > 0 ? ", " + nx + " declined/deferred." : "."),
    );
  } catch (err) {
    if (requestedContactId !== currentContactId) return;
    showCallDecisionsError("Request failed: " + (err && err.message ? err.message : String(err)));
  } finally {
    btn.disabled = false;
    btn.textContent = prev;
  }
}

function showCallDecisionsError(msg) {
  const el = document.getElementById("call-decisions-error");
  if (!el) return;
  if (!msg) { el.classList.add("hidden"); el.textContent = ""; return; }
  el.textContent = msg;
  el.classList.remove("hidden");
}

// -------- Roadmap panel (PR 5b) --------

const DRAFT_BANNER = "⚠️ DRAFT · INTERNAL PREP ONLY · NOT FOR CUSTOMER DELIVERY ⚠️";

function renderRoadmap(bundle) {
  const pane = document.getElementById("roadmap-pane");
  const rd = bundle.roadmap_draft || { present: false, content: "" };
  if (!rd.present || !rd.content) {
    pane.innerHTML = ''
      + '<div class="generate-row">'
        + '<div>No draft yet. Generating pulls Part 1, strategist brief, intake, verified financials, and the services catalog, and runs the 8-section prompt.</div>'
        + '<button class="primary" onclick="generateRoadmap()" id="generate-roadmap-btn">Generate draft</button>'
      + '</div>'
      + '<div id="generate-roadmap-error" class="error-banner hidden" style="margin-top:10px;"></div>';
    return;
  }
  renderDraftContent(pane, rd.content);
}

function renderDraftContent(pane, content) {
  const parsed = parseDraftOnClient(content);
  const chunks = [];
  chunks.push('<div class="draft-banner">' + esc(DRAFT_BANNER) + '</div>');
  if (!parsed.sections.length) {
    // Fallback: Claude produced a draft that didn't parse into sections.
    // Show the raw content and let the strategist regenerate.
    chunks.push('<div class="section-content">' + esc(content) + '</div>');
  } else {
    for (const s of parsed.sections) {
      const num = s.n;
      chunks.push(
        '<div class="section-block" data-section-n="' + esc(num) + '">'
        + '<div class="section-header">'
          + '<div>'
            + '<div class="num">Section ' + esc(num) + '</div>'
            + '<div class="title">' + esc(s.title) + '</div>'
          + '</div>'
          + '<div class="section-actions">'
            + '<button onclick="startEditSection(' + esc(num) + ')">Edit</button>'
          + '</div>'
        + '</div>'
        + '<div class="section-body" id="section-body-' + esc(num) + '">'
          + (s.body ? esc(s.body) : '<em style="color:#9ca3af;">(empty)</em>')
        + '</div>'
      + '</div>'
      );
    }
  }
  chunks.push('<div class="generate-row" style="margin-top:12px;">');
  chunks.push('<div>Re-generating replaces the entire draft. Match-services replaces only Section 7. Challenge is read-only — a critique only; apply via per-section edit if you agree. Per-section edits do not touch other sections.</div>');
  chunks.push('<div style="display:flex; gap:8px; flex-wrap:wrap;">');
  chunks.push('<button onclick="challengeRoadmap()" id="challenge-roadmap-btn">Challenge this plan</button>');
  chunks.push('<button onclick="matchServices()" id="match-services-btn">Match services → Section 7</button>');
  chunks.push('<button onclick="generateRoadmap()" id="generate-roadmap-btn">Re-generate draft</button>');
  chunks.push('</div>');
  chunks.push('</div>');
  chunks.push('<div id="generate-roadmap-error" class="error-banner hidden" style="margin-top:10px;"></div>');
  // Critique pane — hidden until Challenge returns.
  chunks.push('<div id="challenge-critique-pane" class="hidden" style="margin-top:16px; padding:12px 14px; background:#f9fafb; border:1px solid #e5e7eb; border-radius:6px;">');
  chunks.push('<div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px;">');
  chunks.push('<div style="font-size:12px; text-transform:uppercase; letter-spacing:1.5px; color:#6b7280; font-weight:600;">Critique (read-only, nothing persisted)</div>');
  chunks.push('<button onclick="hideChallengeCritique()">Close</button>');
  chunks.push('</div>');
  chunks.push('<div id="challenge-critique-body" class="section-content"></div>');
  chunks.push('</div>');
  pane.innerHTML = chunks.join("");
}

async function challengeRoadmap() {
  if (!currentContactId) return;
  const btn = document.getElementById("challenge-roadmap-btn");
  if (!btn) return;
  showGenerateRoadmapError(null);
  hideChallengeCritique();
  // Codex P1 on #98 pattern: pin to request-time case.
  const requestedContactId = currentContactId;
  const prev = btn.textContent;
  btn.disabled = true;
  btn.textContent = "Running critique… (20–40s)";
  try {
    const { status, data } = await callApi("/asksolomon/case/challenge-roadmap", {
      contactId: requestedContactId,
    });
    if (status === 401) { logout(); return; }
    if (requestedContactId !== currentContactId) return;
    if (!data.success) {
      showGenerateRoadmapError("Challenge failed: " + (data.error || "unknown"));
      return;
    }
    showChallengeCritique(data.critique, data.verdict);
  } catch (err) {
    if (requestedContactId !== currentContactId) return;
    showGenerateRoadmapError("Request failed: " + (err && err.message ? err.message : String(err)));
  } finally {
    btn.disabled = false;
    btn.textContent = prev;
  }
}

function showChallengeCritique(critique, verdict) {
  const pane = document.getElementById("challenge-critique-pane");
  const body = document.getElementById("challenge-critique-body");
  if (!pane || !body) return;
  // Light formatting: verdict pill at top, then the markdown critique
  // as pre-formatted text (we're not pulling in a markdown renderer
  // for one surface — the headings read fine as-is).
  const verdictHtml = verdict
    ? '<div style="margin-bottom:10px;"><span class="pill ' + verdictPillClass(verdict) + '">'
      + esc(verdict) + '</span></div>'
    : '';
  body.innerHTML = verdictHtml + '<pre style="white-space:pre-wrap; margin:0; font-family:inherit; font-size:13px; line-height:1.6;">'
    + esc(critique || '') + '</pre>';
  pane.classList.remove("hidden");
}

function hideChallengeCritique() {
  const pane = document.getElementById("challenge-critique-pane");
  if (!pane) return;
  pane.classList.add("hidden");
  const body = document.getElementById("challenge-critique-body");
  if (body) body.innerHTML = "";
}

function verdictPillClass(verdict) {
  if (verdict === "BLOCK") return "pill-rehab";
  if (verdict === "REVISE") return "pill-needs";
  return "pill-growth"; // SHIP IT
}

async function matchServices() {
  if (!currentContactId) return;
  const btn = document.getElementById("match-services-btn");
  if (!btn) return;
  showGenerateRoadmapError(null);
  // Codex P1 on #98: pin to the case at request-time; discard the
  // response if the strategist moved to a different case.
  const requestedContactId = currentContactId;
  const prev = btn.textContent;
  btn.disabled = true;
  btn.textContent = "Matching…";
  try {
    const { status, data } = await callApi("/asksolomon/case/match-services", {
      contactId: requestedContactId,
      mode: "write",
    });
    if (status === 401) { logout(); return; }
    if (requestedContactId !== currentContactId) return;
    if (!data.success) {
      showGenerateRoadmapError("Match failed: " + (data.error || "unknown"));
      return;
    }
    renderDraftContent(document.getElementById("roadmap-pane"), data.draft);
    const n = (data.matches && data.matches.included) ? data.matches.included.length : 0;
    const nx = (data.matches && data.matches.excluded) ? data.matches.excluded.length : 0;
    showGenerateRoadmapError(
      "Section 7 updated. " + n + " recommended, " + nx + " considered-but-excluded. "
      + "Catalog version: " + (data.catalog_version || "unknown") + ".",
    );
  } catch (err) {
    if (requestedContactId !== currentContactId) return;
    showGenerateRoadmapError("Request failed: " + (err && err.message ? err.message : String(err)));
  } finally {
    btn.disabled = false;
    btn.textContent = prev;
  }
}

// Client-side parser mirrors the server's parseDraftSections() signature
// so the UI can render per-section without a second round-trip.
function parseDraftOnClient(text) {
  const re = /^##\s+Section\s+(\d+)\s*[—-]\s*(.+?)\s*$/gm;
  const matches = [];
  let m;
  while ((m = re.exec(text)) !== null) {
    matches.push({ n: Number(m[1]), title: m[2], start: m.index, headerEnd: re.lastIndex });
  }
  const sections = [];
  for (let i = 0; i < matches.length; i++) {
    const cur = matches[i];
    const next = matches[i + 1];
    // Double-backslash the regex escapes — this whole script is
    // embedded inside the outer template literal of CASE_VIEW_PAGE.
    // A bare \\t / \\n / \\s inside a template literal interpolates
    // to a literal tab / newline / "s" character, which turns the
    // regex into a syntax error at serve time (newline inside a
    // regex literal) and brings the ENTIRE script tag down with
    // it — gate, load panel, everything blank. Browsers must
    // receive \\t, \\n, \\s as the TWO-character escape pairs.
    const body = text.slice(cur.headerEnd, next ? next.start : text.length)
      .replace(/^[ \\t]*\\n/, "").replace(/\\s+$/, "");
    sections.push({ n: cur.n, title: cur.title, body });
  }
  return { sections };
}

// Codex P2 on #96 (finding 2): the previous Cancel handler
// interpolated the pre-edit text into an onclick="…" attribute via
// JSON.stringify, which starts with a double quote and prematurely
// terminated the attribute whenever a section had non-empty content.
// Store the snapshot in a module-local map instead; Cancel reads it
// out by section number.
const sectionSnapshots = {};

function startEditSection(n) {
  const block = document.querySelector('[data-section-n="' + n + '"]');
  if (!block) return;
  const body = document.getElementById("section-body-" + n);
  const currentText = (body.textContent || "").trim();
  sectionSnapshots[n] = currentText;
  body.classList.add("editing");
  body.innerHTML = '<textarea id="section-edit-' + n + '">' + esc(currentText) + '</textarea>';
  // Replace Edit with Save / Cancel.
  const actions = block.querySelector(".section-actions");
  actions.innerHTML =
    '<button onclick="cancelEditSection(' + n + ')">Cancel</button>' +
    '<button class="primary" onclick="saveEditSection(' + n + ')">Save</button>';
}

function cancelEditSection(n) {
  const previousText = sectionSnapshots[n] || "";
  delete sectionSnapshots[n];
  const body = document.getElementById("section-body-" + n);
  body.classList.remove("editing");
  body.innerHTML = previousText ? esc(previousText) : '<em style="color:#9ca3af;">(empty)</em>';
  const block = document.querySelector('[data-section-n="' + n + '"]');
  const actions = block.querySelector(".section-actions");
  actions.innerHTML = '<button onclick="startEditSection(' + n + ')">Edit</button>';
}

async function saveEditSection(n) {
  const ta = document.getElementById("section-edit-" + n);
  if (!ta) return;
  const newContent = ta.value;
  const block = document.querySelector('[data-section-n="' + n + '"]');
  const actions = block.querySelector(".section-actions");
  actions.innerHTML = '<span class="loader">Saving…</span>';
  // Codex P1 on #98: discard stale response if the case changed mid-save.
  const requestedContactId = currentContactId;
  try {
    const { status, data } = await callApi("/asksolomon/case/update-roadmap-section", {
      contactId: requestedContactId,
      section_number: n,
      new_content: newContent,
    });
    if (status === 401) { logout(); return; }
    if (requestedContactId !== currentContactId) return;
    if (!data.success) {
      actions.innerHTML = '<button class="primary" onclick="saveEditSection(' + n + ')">Save</button>';
      alert("Save failed: " + (data.error || "unknown"));
      return;
    }
    // Server returned the full updated draft. Rebuild the panel from
    // scratch — simpler and avoids drift if the parse changes.
    renderDraftContent(document.getElementById("roadmap-pane"), data.draft);
  } catch (err) {
    if (requestedContactId !== currentContactId) return;
    actions.innerHTML = '<button class="primary" onclick="saveEditSection(' + n + ')">Save</button>';
    alert("Request failed: " + (err && err.message ? err.message : String(err)));
  }
}

async function generateRoadmap() {
  if (!currentContactId) return;
  const btn = document.getElementById("generate-roadmap-btn");
  if (!btn) return;
  // Codex P2 on #96 (finding 3): the error banner captured before
  // the fetch gets detached when renderDraftContent replaces the
  // pane. Clear-by-id BEFORE and show-by-id AFTER so the handler
  // writes to whichever banner node is currently in the DOM.
  showGenerateRoadmapError(null);
  // Codex P1 on #98: capture the contact at request-time. If the
  // strategist switches cases while the ~30s Claude call is in
  // flight, we must NOT render case A's result into case B's panel
  // and claim it was saved. The server did write to case A (correct);
  // this is purely a UI consistency guard.
  const requestedContactId = currentContactId;
  const prev = btn.textContent;
  btn.disabled = true;
  btn.textContent = "Generating… (30–60s)";
  try {
    const { status, data } = await callApi("/asksolomon/case/generate-roadmap-draft", {
      contactId: requestedContactId,
    });
    if (status === 401) { logout(); return; }
    if (requestedContactId !== currentContactId) return; // stale response
    if (!data.success) {
      showGenerateRoadmapError("Generate failed: " + (data.error || "unknown"));
      return;
    }
    renderDraftContent(document.getElementById("roadmap-pane"), data.draft);
    if (data.drafted_tag_applied === false) {
      showGenerateRoadmapError(
        "Draft saved, but the swot_growth_plan_drafted tag didn't apply. Re-run to retry.",
      );
    }
  } catch (err) {
    if (requestedContactId !== currentContactId) return;
    showGenerateRoadmapError("Request failed: " + (err && err.message ? err.message : String(err)));
  } finally {
    btn.disabled = false;
    btn.textContent = prev;
  }
}

function showGenerateRoadmapError(msg) {
  const el = document.getElementById("generate-roadmap-error");
  if (!el) return;
  if (!msg) { el.classList.add("hidden"); el.textContent = ""; return; }
  el.textContent = msg;
  el.classList.remove("hidden");
}

// -------- Prep brief panel (PR 7) --------

const PREP_BRIEF_BANNER = "📋 INTERNAL · PREP ONLY · NOT CUSTOMER-FACING 📋";

function renderPrepBrief(bundle) {
  const pane = document.getElementById("prep-brief-pane");
  const pb = bundle.prep_brief || { present: false, content: "" };
  if (!pb.present || !pb.content) {
    pane.innerHTML = ''
      + '<div class="generate-row">'
        + '<div>Depends on the Draft Roadmap. Produces a one-screen prep sheet (priorities, VF, assumptions, questions, 90-day preview, objections, services to discuss / avoid, decisions the call needs).</div>'
        + '<button class="primary" onclick="generatePrepBrief()" id="generate-prep-brief-btn">Generate prep brief</button>'
      + '</div>'
      + '<div id="generate-prep-brief-error" class="error-banner hidden" style="margin-top:10px;"></div>';
    return;
  }
  renderPrepBriefContent(pane, pb.content);
}

function renderPrepBriefContent(pane, content) {
  const chunks = [];
  chunks.push('<div class="draft-banner">' + esc(PREP_BRIEF_BANNER) + '</div>');
  // Render body between banner and end verbatim — the brief is a
  // read-only artifact; no per-section edit (regenerating is cheaper
  // than reconciling edits on a one-screen view).
  const body = String(content).startsWith(PREP_BRIEF_BANNER)
    ? String(content).slice(PREP_BRIEF_BANNER.length).replace(/^\\s*/, "")
    : String(content);
  chunks.push('<div class="section-content">' + esc(body) + '</div>');
  chunks.push('<div class="generate-row" style="margin-top:12px;">');
  chunks.push('<div>Re-generate pulls the current draft + fresh service matches and rebuilds the brief.</div>');
  chunks.push('<button onclick="generatePrepBrief()" id="generate-prep-brief-btn">Re-generate prep brief</button>');
  chunks.push('</div>');
  chunks.push('<div id="generate-prep-brief-error" class="error-banner hidden" style="margin-top:10px;"></div>');
  pane.innerHTML = chunks.join("");
}

async function generatePrepBrief() {
  if (!currentContactId) return;
  const btn = document.getElementById("generate-prep-brief-btn");
  if (!btn) return;
  showGeneratePrepBriefError(null);
  // Codex P1 on #98: pin to request-time case. If the strategist
  // switches cases during the ~20-45s Claude call, the server still
  // writes case A's brief correctly, but the UI would otherwise
  // overwrite case B's panel with A's content and misreport it as
  // saved. Discard the stale response.
  const requestedContactId = currentContactId;
  const prev = btn.textContent;
  btn.disabled = true;
  btn.textContent = "Generating… (20–45s)";
  try {
    const { status, data } = await callApi("/asksolomon/case/generate-prep-brief", {
      contactId: requestedContactId,
    });
    if (status === 401) { logout(); return; }
    if (requestedContactId !== currentContactId) return; // stale
    if (!data.success) {
      showGeneratePrepBriefError("Generate failed: " + (data.error || "unknown"));
      return;
    }
    renderPrepBriefContent(document.getElementById("prep-brief-pane"), data.brief);
    const n = data.matches_included_count || 0;
    const nx = data.matches_excluded_count || 0;
    showGeneratePrepBriefError(
      "Brief saved. Services section bound to " + n + " included / " + nx + " excluded matches "
      + "on catalog " + (data.catalog_version || "unknown") + ".",
    );
  } catch (err) {
    if (requestedContactId !== currentContactId) return;
    showGeneratePrepBriefError("Request failed: " + (err && err.message ? err.message : String(err)));
  } finally {
    btn.disabled = false;
    btn.textContent = prev;
  }
}

function showGeneratePrepBriefError(msg) {
  const el = document.getElementById("generate-prep-brief-error");
  if (!el) return;
  if (!msg) { el.classList.add("hidden"); el.textContent = ""; return; }
  el.textContent = msg;
  el.classList.remove("hidden");
}

// -------- Approve & Send panel (PR 12) --------
//
// Three UI stages:
//   1. Run Pre-Send QA → red_team_check → updates the pane with
//      blockers/warnings. The button disables until blockers=0 AND
//      every warning is acknowledged.
//   2. Mark Reviewed toggle → UI-only flag (also enforced server-side).
//   3. Approve & Send → confirmation modal → POST /approve-and-send.
//
// Case-switch race guard: every network call captures
// requestedContactId = currentContactId and bails on mismatch.

// ─────────────────────────────────────────────────────────────────────
// Strategist overrides (slice C). Append-only per-case log of
// decisions that diverge from the catalog matcher. Overrides never
// mutate the catalog and never affect approve-and-send; the UI
// surfaces them here so the strategist can see what they've marked
// on this case and the aggregator (slice D) can mine the signal.
// ─────────────────────────────────────────────────────────────────────

let overridesState = { items: [], activeCatalogVersionId: null };

async function renderOverrides() {
  const pane = document.getElementById("overrides-pane");
  if (!pane) return;
  if (!currentContactId) {
    pane.innerHTML = '<div style="color:#9ca3af;font-size:12px;">Load a case first.</div>';
    return;
  }
  pane.innerHTML = '<div class="loader">Loading overrides…</div>';

  const requestedContactId = currentContactId;
  try {
    const { status, data } = await callApi("/asksolomon/case/overrides", { contactId: requestedContactId });
    if (status === 401) { logout(); return; }
    if (requestedContactId !== currentContactId) return;
    if (!data.success) {
      pane.innerHTML = '<div class="error-banner">Load failed: ' + esc(data.error || "unknown") + '</div>';
      return;
    }
    overridesState = {
      items: Array.isArray(data.overrides) ? data.overrides : [],
      activeCatalogVersionId: data.activeCatalogVersionId || null,
    };
    pane.innerHTML = buildOverridesHtml();
    wireOverridesForm();
  } catch (err) {
    if (requestedContactId !== currentContactId) return;
    pane.innerHTML = '<div class="error-banner">Request failed: ' + esc(err && err.message ? err.message : String(err)) + '</div>';
  }
}

function buildOverridesHtml() {
  const parts = [];
  const vId = overridesState.activeCatalogVersionId;
  parts.push('<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;">');
  parts.push('<div style="font-size:12px;color:#6b7280;">');
  parts.push(vId
    ? ('Active catalog version: <b>v' + esc(vId) + '</b>. Overrides below are pinned to this id.')
    : '<b style="color:#92400e;">No active catalog version.</b> Publish one via <a href="/asksolomon/catalog">/asksolomon/catalog</a> first.');
  parts.push('</div>');
  parts.push('</div>');

  // Form
  parts.push('<div style="border:1px solid #e5e7eb;border-radius:6px;padding:12px;background:#f9fafb;margin-bottom:12px;">');
  parts.push('<div style="display:grid;grid-template-columns:1fr 1fr;gap:10px 14px;">');
  parts.push('<div><label>Action</label>');
  parts.push('<select id="ovr-action">'
    + '<option value="include">include — mark the service as a yes for this case</option>'
    + '<option value="defer">defer — push to a later engagement (reason required)</option>'
    + '<option value="not_a_fit">not_a_fit — reject for this case (reason required)</option>'
    + '<option value="manual_add">manual_add — add a service that is not in the catalog</option>'
    + '<option value="edit_reason">edit_reason — attach / replace the reason on an existing recommendation (reason required)</option>'
    + '<option value="edit_dependencies">edit_dependencies — adjust the per-case dependency list</option>'
    + '</select></div>');
  parts.push('<div><label>Service id</label><input id="ovr-service-id" type="text" placeholder="svc_vf (catalog id) or new_id (manual_add)"></div>');
  parts.push('<div class="full" style="grid-column:1 / -1;"><label>Reason</label><textarea id="ovr-reason" rows="2" placeholder="One sentence on why. Required for defer / not_a_fit / edit_reason."></textarea></div>');
  parts.push('<div class="full" style="grid-column:1 / -1;" id="ovr-payload-wrap">');
  parts.push('<label>Payload (JSON) — leave empty unless the action needs it</label>');
  // Placeholder uses &quot; entities for inner double-quotes so the
  // HTML attribute (double-quoted) stays well-formed, and the whole
  // string survives the outer backtick-template layer unchanged.
  parts.push('<textarea id="ovr-payload" rows="3" placeholder="manual_add → {&quot;name&quot;:&quot;Short service name&quot;}   ·   edit_dependencies → {&quot;deps&quot;:[&quot;svc_vf&quot;,&quot;svc_growth&quot;]}"></textarea>');
  parts.push('</div>');
  parts.push('<div class="full" style="grid-column:1 / -1;"><label>You (strategist identifier)</label><input id="ovr-by" type="text" placeholder="your email or handle"></div>');
  parts.push('</div>');
  parts.push('<div style="margin-top:10px;display:flex;gap:8px;align-items:center;">');
  parts.push('<button id="ovr-record-btn" class="primary">Record override</button>');
  parts.push('<span id="ovr-form-status" style="font-size:12px;color:#6b7280;"></span>');
  parts.push('</div>');
  parts.push('</div>');

  // List
  if (!overridesState.items.length) {
    parts.push('<div style="color:#9ca3af;font-size:12px;">No overrides on this case yet.</div>');
  } else {
    parts.push('<table style="width:100%;border-collapse:collapse;font-size:12px;">');
    parts.push('<thead><tr>'
      + '<th style="text-align:left;padding:6px 8px;border-bottom:1px solid #e5e7eb;color:#6b7280;text-transform:uppercase;font-size:10px;letter-spacing:1px;">When</th>'
      + '<th style="text-align:left;padding:6px 8px;border-bottom:1px solid #e5e7eb;color:#6b7280;text-transform:uppercase;font-size:10px;letter-spacing:1px;">By</th>'
      + '<th style="text-align:left;padding:6px 8px;border-bottom:1px solid #e5e7eb;color:#6b7280;text-transform:uppercase;font-size:10px;letter-spacing:1px;">v</th>'
      + '<th style="text-align:left;padding:6px 8px;border-bottom:1px solid #e5e7eb;color:#6b7280;text-transform:uppercase;font-size:10px;letter-spacing:1px;">Service</th>'
      + '<th style="text-align:left;padding:6px 8px;border-bottom:1px solid #e5e7eb;color:#6b7280;text-transform:uppercase;font-size:10px;letter-spacing:1px;">Action</th>'
      + '<th style="text-align:left;padding:6px 8px;border-bottom:1px solid #e5e7eb;color:#6b7280;text-transform:uppercase;font-size:10px;letter-spacing:1px;">Reason</th>'
      + '<th></th>'
      + '</tr></thead><tbody>');
    for (const o of overridesState.items) {
      // Codex P2 on #140: render the action-specific payload fragment
      // so strategists can tell a manual_add "Q4 CFO Bundle" apart
      // from a bare manual_add row, and see the proposed deps on
      // edit_dependencies. Reason + payload sit in the same cell so
      // the table doesn't widen.
      let payloadFrag = "";
      if (o.action === "manual_add" && o.payload && typeof o.payload.name === "string") {
        payloadFrag = ' <span style="color:#4b5563;">· name: <b>' + esc(o.payload.name) + '</b></span>';
      } else if (o.action === "edit_dependencies" && o.payload && Array.isArray(o.payload.deps)) {
        payloadFrag = ' <span style="color:#4b5563;">· deps: [' + o.payload.deps.map(d => '<code>' + esc(d) + '</code>').join(", ") + ']</span>';
      }
      parts.push('<tr>'
        + '<td style="padding:6px 8px;border-bottom:1px solid #f3f4f6;vertical-align:top;color:#6b7280;">' + esc(o.createdAt || "") + '</td>'
        + '<td style="padding:6px 8px;border-bottom:1px solid #f3f4f6;vertical-align:top;">' + esc(o.createdBy || "") + '</td>'
        + '<td style="padding:6px 8px;border-bottom:1px solid #f3f4f6;vertical-align:top;"><code>' + esc(o.catalogVersionId || "") + '</code></td>'
        + '<td style="padding:6px 8px;border-bottom:1px solid #f3f4f6;vertical-align:top;"><code>' + esc(o.serviceId || "") + '</code></td>'
        + '<td style="padding:6px 8px;border-bottom:1px solid #f3f4f6;vertical-align:top;"><span class="tag">' + esc(o.action || "") + '</span></td>'
        + '<td style="padding:6px 8px;border-bottom:1px solid #f3f4f6;vertical-align:top;max-width:380px;">' + esc(o.reason || "") + payloadFrag + '</td>'
        + '<td style="padding:6px 8px;border-bottom:1px solid #f3f4f6;vertical-align:top;text-align:right;"><button data-ovr-revoke="' + esc(o.id) + '" style="font-size:11px;padding:3px 8px;">Revoke</button></td>'
        + '</tr>');
    }
    parts.push('</tbody></table>');
  }
  return parts.join("");
}

function wireOverridesForm() {
  const btn = document.getElementById("ovr-record-btn");
  if (btn) btn.addEventListener("click", submitOverride);
  const pane = document.getElementById("overrides-pane");
  if (!pane) return;
  pane.querySelectorAll("button[data-ovr-revoke]").forEach((b) => {
    b.addEventListener("click", () => revokeOverride(Number(b.getAttribute("data-ovr-revoke"))));
  });
}

async function submitOverride() {
  const status = document.getElementById("ovr-form-status");
  const btn    = document.getElementById("ovr-record-btn");
  if (!currentContactId) return;
  const action    = document.getElementById("ovr-action").value;
  const serviceId = document.getElementById("ovr-service-id").value.trim();
  const reason    = document.getElementById("ovr-reason").value.trim();
  const by        = document.getElementById("ovr-by").value.trim();
  const payloadTxt = document.getElementById("ovr-payload").value.trim();

  if (!serviceId) { status.textContent = "service id required"; status.style.color = "#991b1b"; return; }
  if (!by)        { status.textContent = "strategist identifier required"; status.style.color = "#991b1b"; return; }
  let payload = {};
  if (payloadTxt) {
    try { payload = JSON.parse(payloadTxt); }
    catch (e) { status.textContent = "payload JSON invalid: " + e.message; status.style.color = "#991b1b"; return; }
  }
  const requestedContactId = currentContactId;
  btn.disabled = true;
  status.textContent = "Recording…";
  status.style.color = "#6b7280";
  try {
    const { status: httpStatus, data } = await callApi("/asksolomon/case/override", {
      contactId: requestedContactId,
      serviceId, action, reason, payload, by,
    });
    if (httpStatus === 401) { logout(); return; }
    if (requestedContactId !== currentContactId) return;
    if (!data.success) {
      status.textContent = data.error || "record failed";
      status.style.color = "#991b1b";
      return;
    }
    status.textContent = "Recorded (id " + data.id + ")";
    status.style.color = "#065f46";
    document.getElementById("ovr-reason").value = "";
    document.getElementById("ovr-payload").value = "";
    await renderOverrides();
  } catch (err) {
    status.textContent = err && err.message ? err.message : String(err);
    status.style.color = "#991b1b";
  } finally {
    btn.disabled = false;
  }
}

async function revokeOverride(overrideId) {
  if (!overrideId) return;
  const by = (document.getElementById("ovr-by") || {}).value || "";
  if (!by.trim()) { alert("Enter your strategist identifier in the form above before revoking."); return; }
  const requestedContactId = currentContactId;
  try {
    const { status, data } = await callApi("/asksolomon/case/override/revoke", { overrideId, by: by.trim() });
    if (status === 401) { logout(); return; }
    if (requestedContactId !== currentContactId) return;
    if (!data.success) { alert("Revoke failed: " + (data.error || "unknown")); return; }
    await renderOverrides();
  } catch (err) {
    alert("Request failed: " + (err && err.message ? err.message : String(err)));
  }
}

let approveReportState = null;  // { blockers, warnings, acknowledged_warnings, run_at }
let approveReviewed = false;

function renderApproveAndSend(bundle) {
  const pane = document.getElementById("approve-and-send-pane");
  if (!pane) return;
  approveReportState = null;
  approveReviewed = false;
  const parts = [];
  // Staff-started BGAs (bga_staff_case) can't use the funnel-only send: keep the QA, drop the send.
  if (bundle && bundle.case_source === "staff") {
    parts.push('<p style="color:#374151; margin:0 0 10px;">Staff-started BGA: run QA here, then review and publish the plan in the CFO Portal plan workspace. Approve &amp; Send is for funnel buyers only.</p>');
    parts.push('<button class="primary" onclick="runRedTeamCheck()" id="run-red-team-btn">Run Pre-Send QA</button>');
    parts.push(' <button onclick="toggleReviewed()" id="mark-reviewed-btn" disabled>Mark Reviewed</button>');
    parts.push('<div id="red-team-error" class="error-banner hidden" style="margin-top:10px;"></div>');
    parts.push('<div id="red-team-report" style="margin-top:12px;"></div>');
    pane.innerHTML = parts.join("");
    return;
  }
  parts.push('<p style="color:#374151; margin:0 0 10px;">Required before every send: run QA → acknowledge any warnings → mark reviewed → send.</p>');
  parts.push('<button class="primary" onclick="runRedTeamCheck()" id="run-red-team-btn">Run Pre-Send QA</button>');
  parts.push(' <button onclick="toggleReviewed()" id="mark-reviewed-btn" disabled>Mark Reviewed</button>');
  parts.push(' <button class="primary" onclick="openApproveModal()" id="approve-send-btn" disabled>Approve &amp; Send to Client</button>');
  parts.push('<div id="red-team-error" class="error-banner hidden" style="margin-top:10px;"></div>');
  parts.push('<div id="red-team-report" style="margin-top:12px;"></div>');
  pane.innerHTML = parts.join("");
}

async function runRedTeamCheck() {
  if (!currentContactId) return;
  const requestedContactId = currentContactId;
  const btn = document.getElementById("run-red-team-btn");
  const errEl = document.getElementById("red-team-error");
  if (errEl) errEl.classList.add("hidden");
  if (btn) { btn.disabled = true; btn.textContent = "Running QA…"; }
  try {
    const { status, data } = await callApi("/asksolomon/case/red-team-check", {
      contactId: requestedContactId,
    });
    if (requestedContactId !== currentContactId) return;
    if (status === 200 && data && data.success) {
      approveReportState = data.report || null;
      renderRedTeamReport();
      updateApproveButtons();
    } else {
      showRedTeamError((data && data.error) || "red_team_check failed");
    }
  } catch (err) {
    if (requestedContactId !== currentContactId) return;
    showRedTeamError(err && err.message ? err.message : "network error");
  } finally {
    if (requestedContactId === currentContactId && btn) {
      btn.disabled = false;
      btn.textContent = "Run Pre-Send QA";
    }
  }
}

function showRedTeamError(msg) {
  const el = document.getElementById("red-team-error");
  if (!el) return;
  el.textContent = msg;
  el.classList.remove("hidden");
}

function renderRedTeamReport() {
  const el = document.getElementById("red-team-report");
  if (!el) return;
  if (!approveReportState) { el.innerHTML = ""; return; }
  const blockers = approveReportState.blockers || [];
  const warnings = approveReportState.warnings || [];
  const acked = approveReportState.acknowledged_warnings || [];
  const parts = [];
  parts.push('<div style="padding:12px; background:#f9fafb; border:1px solid #e5e7eb; border-radius:8px;">');
  parts.push('<div style="font-size:12px; letter-spacing:1.2px; text-transform:uppercase; color:#374151; font-weight:600; margin-bottom:8px;">Red-Team Report · ' + escapeHtml(approveReportState.run_at || "") + '</div>');
  if (blockers.length === 0 && warnings.length === 0) {
    parts.push('<p style="color:#065f46; margin:0;">0 blockers · 0 warnings — ready to send.</p>');
  } else {
    parts.push('<p style="margin:0 0 8px;"><strong style="color:' + (blockers.length ? "#991b1b" : "#065f46") + ';">' + blockers.length + ' blocker' + (blockers.length === 1 ? "" : "s") + '</strong> · <strong>' + warnings.length + ' warning' + (warnings.length === 1 ? "" : "s") + '</strong></p>');
    if (blockers.length) {
      parts.push('<p style="color:#991b1b; margin:0 0 4px; font-weight:600;">Blockers (must fix):</p>');
      parts.push('<ul style="margin:0 0 10px; padding-left:20px; color:#991b1b;">');
      for (const b of blockers) {
        parts.push('<li><code>' + escapeHtml(b.id || "") + '</code> — ' + escapeHtml(b.where || "") + ': ' + escapeHtml(b.detail || "") + '</li>');
      }
      parts.push('</ul>');
    }
    if (warnings.length) {
      parts.push('<p style="color:#92400e; margin:0 0 4px; font-weight:600;">Warnings (acknowledge to proceed):</p>');
      parts.push('<ul style="margin:0; padding-left:20px; color:#92400e;">');
      for (const w of warnings) {
        const isAcked = acked.includes(w.id);
        parts.push('<li><code>' + escapeHtml(w.id || "") + '</code> — ' + escapeHtml(w.where || "") + ': ' + escapeHtml(w.detail || "") + ' ');
        if (isAcked) {
          parts.push('<span style="color:#065f46;">(acknowledged)</span>');
        } else {
          // Double-backslash the quote escapes — see sectionBodies regex
          // comment above. Two-backslash + single-quote in this outer
          // template literal interpolates to one-backslash + quote in
          // the served script (an escaped single-quote inside a
          // single-quoted string); a bare backslash + quote would
          // interpolate to a raw quote and break the inner string.
          parts.push('<button onclick="acknowledgeWarning(\\'' + escapeHtml(w.id) + '\\')">Acknowledge</button>');
        }
        parts.push('</li>');
      }
      parts.push('</ul>');
    }
  }
  parts.push('</div>');
  el.innerHTML = parts.join("");
}

async function acknowledgeWarning(warningId) {
  if (!currentContactId) return;
  const requestedContactId = currentContactId;
  try {
    const { status, data } = await callApi("/asksolomon/case/acknowledge-warning", {
      contactId: requestedContactId,
      warning_id: warningId,
    });
    if (requestedContactId !== currentContactId) return;
    if (status === 200 && data && data.success) {
      if (approveReportState) {
        approveReportState.acknowledged_warnings = data.acknowledged_warnings || [];
        renderRedTeamReport();
        updateApproveButtons();
      }
    } else {
      showRedTeamError((data && data.error) || "acknowledge failed");
    }
  } catch (err) {
    if (requestedContactId !== currentContactId) return;
    showRedTeamError(err && err.message ? err.message : "network error");
  }
}

function allWarningsAcknowledged() {
  if (!approveReportState) return false;
  const warnings = approveReportState.warnings || [];
  const acked = approveReportState.acknowledged_warnings || [];
  return warnings.every((w) => acked.includes(w.id));
}

function reportIsSendReady() {
  if (!approveReportState) return false;
  const blockers = approveReportState.blockers || [];
  return blockers.length === 0 && allWarningsAcknowledged();
}

function toggleReviewed() {
  if (!reportIsSendReady()) return;
  approveReviewed = !approveReviewed;
  updateApproveButtons();
}

function updateApproveButtons() {
  const markBtn = document.getElementById("mark-reviewed-btn");
  const sendBtn = document.getElementById("approve-send-btn");
  const ready = reportIsSendReady();
  if (markBtn) {
    markBtn.disabled = !ready;
    markBtn.textContent = approveReviewed ? "Reviewed ✓" : "Mark Reviewed";
  }
  if (sendBtn) {
    sendBtn.disabled = !(ready && approveReviewed);
  }
}

function openApproveModal() {
  if (!reportIsSendReady() || !approveReviewed) return;
  const overlay = document.createElement("div");
  overlay.id = "approve-modal-overlay";
  overlay.style.cssText = "position:fixed; inset:0; background:rgba(0,0,0,0.5); z-index:9999; display:flex; align-items:center; justify-content:center;";
  overlay.innerHTML = ''
    + '<div style="background:#fff; padding:28px 32px; border-radius:10px; max-width:520px; width:92%; box-shadow:0 20px 50px rgba(0,0,0,0.3);">'
    + '<h2 style="margin:0 0 12px; font-size:18px;">Send Business Growth Plan?</h2>'
    + '<p style="margin:0 0 10px; color:#374151;">This will:</p>'
    + '<ul style="margin:0 0 20px; color:#374151;">'
    + '<li>Write final roadmap → <code>swot_growth_plan</code></li>'
    + '<li>Write next-steps block → <code>swot_bga_next_steps</code></li>'
    + '<li>Write service selections → <code>swot_bga_services_selected_display</code></li>'
    + '<li>Apply <code>swot_growth_plan_ready</code> tag → <strong>Email 04 fires to the client</strong></li>'
    + '</ul>'
    + '<div style="display:flex; gap:12px; justify-content:flex-end;">'
    + '<button onclick="closeApproveModal()">Cancel</button>'
    + '<button class="primary" onclick="confirmApproveAndSend()" id="confirm-send-btn">Confirm and Send</button>'
    + '</div>'
    + '</div>';
  document.body.appendChild(overlay);
}

function closeApproveModal() {
  const overlay = document.getElementById("approve-modal-overlay");
  if (overlay) overlay.remove();
}

async function confirmApproveAndSend() {
  if (!currentContactId) return;
  const requestedContactId = currentContactId;
  const btn = document.getElementById("confirm-send-btn");
  if (btn) { btn.disabled = true; btn.textContent = "Sending…"; }
  try {
    const { status, data } = await callApi("/asksolomon/case/approve-and-send", {
      contactId: requestedContactId,
      reviewed: true,
    });
    if (requestedContactId !== currentContactId) {
      closeApproveModal();
      return;
    }
    closeApproveModal();
    if (status === 200 && data && data.success) {
      alert("Sent. Email 04 is queued; the ready tag applied at " + (data.acquired_at || "now") + ".");
      // Disable the send button post-success; the ready tag now
      // guards the endpoint anyway.
      const sendBtn = document.getElementById("approve-send-btn");
      if (sendBtn) { sendBtn.disabled = true; sendBtn.textContent = "Sent"; }
    } else {
      showRedTeamError((data && data.error) || "approve_and_send failed");
    }
  } catch (err) {
    if (requestedContactId !== currentContactId) return;
    closeApproveModal();
    showRedTeamError(err && err.message ? err.message : "network error");
  } finally {
    if (btn) { btn.disabled = false; btn.textContent = "Confirm and Send"; }
  }
}

function escapeHtml(s) {
  return String(s == null ? "" : s)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

// -------- Document extraction (PR 14) --------
//
// Upload a PDF or CSV; the handler returns candidate values. The UI
// shows each candidate with VERIFY / EDIT / REJECT. VERIFY and EDIT
// route through saveVerifiedFinancial() (the existing hash-concurrent
// write path). REJECT drops the row from the pane and does nothing
// server-side.

let extractedCandidates = [];

// (Codex P1 fixup on #106) Called by renderCase() on every case load.
// Without this reset, candidates extracted for contact A would still
// be visible after switching to contact B, and a stale Verify click
// would POST A's extracted value against B's contactId + hash — a
// silent cross-contact write to the wrong record.
function resetDocumentExtractionState() {
  extractedCandidates = [];
  const pane = document.getElementById("vf-candidates-pane");
  if (pane) pane.innerHTML = "";
  const err = document.getElementById("vf-upload-error");
  if (err) err.classList.add("hidden");
  const fileInput = document.getElementById("vf-upload-file");
  if (fileInput) fileInput.value = "";
}

async function extractFinancialsFromDocument() {
  if (!currentContactId) return;
  const requestedContactId = currentContactId;
  const input = document.getElementById("vf-upload-file");
  const errEl = document.getElementById("vf-upload-error");
  if (errEl) errEl.classList.add("hidden");
  const file = input && input.files && input.files[0];
  if (!file) {
    showVfUploadError("Pick a PDF or CSV file first.");
    return;
  }
  const btn = document.getElementById("vf-extract-btn");
  if (btn) { btn.disabled = true; btn.textContent = "Extracting…"; }
  try {
    const bodyBase = { contactId: requestedContactId, filename: file.name };
    const mime = (file.type || "").toLowerCase();
    let body;
    if (mime === "application/pdf" || /\.pdf$/i.test(file.name)) {
      const buf = await file.arrayBuffer();
      const b64 = arrayBufferToBase64(buf);
      body = { ...bodyBase, mime_type: "application/pdf", document_base64: b64 };
    } else if (mime === "text/csv" || /\.csv$/i.test(file.name)) {
      const csv_text = await file.text();
      body = { ...bodyBase, mime_type: "text/csv", csv_text };
    } else {
      showVfUploadError("Unsupported file type — pick a PDF or CSV.");
      return;
    }
    const { status, data } = await callApi("/asksolomon/case/extract-financials-from-document", body);
    if (requestedContactId !== currentContactId) return;
    if (status === 200 && data && data.success) {
      extractedCandidates = Array.isArray(data.candidates) ? data.candidates : [];
      renderCandidatesTable();
    } else {
      showVfUploadError((data && data.error) || "extract_financials failed");
    }
  } catch (err) {
    if (requestedContactId !== currentContactId) return;
    showVfUploadError(err && err.message ? err.message : "network error");
  } finally {
    if (btn) { btn.disabled = false; btn.textContent = "Extract candidates"; }
  }
}

function arrayBufferToBase64(buf) {
  const bytes = new Uint8Array(buf);
  let binary = "";
  const CHUNK = 0x8000;
  for (let i = 0; i < bytes.length; i += CHUNK) {
    binary += String.fromCharCode.apply(null, bytes.subarray(i, i + CHUNK));
  }
  return btoa(binary);
}

function showVfUploadError(msg) {
  const el = document.getElementById("vf-upload-error");
  if (!el) return;
  el.textContent = msg;
  el.classList.remove("hidden");
}

function renderCandidatesTable() {
  const pane = document.getElementById("vf-candidates-pane");
  if (!pane) return;
  if (extractedCandidates.length === 0) {
    pane.innerHTML = '<p style="color:#6b7280; font-size:13px; margin:0;">No candidates found in that document.</p>';
    return;
  }
  const rows = extractedCandidates.map((c, idx) => {
    const valuePreview = formatCandidateValue(c);
    const conf = (c.confidence || "medium");
    const confColor = conf === "high" ? "#065f46" : conf === "low" ? "#991b1b" : "#92400e";
    // (Codex P2 fixup on #108) The handler carries any differing
    // Claude-returned source_doc into the note field prefixed with
    // "model_source_doc:" so the audit trail does not lose what the
    // model actually read. That note is persisted on Verify, so the
    // strategist MUST see it in the review table before clicking —
    // otherwise a hallucinated label would land in
    // swot_verified_financials.note without approval and get consumed
    // by downstream roadmap generation.
    const noteText = typeof c.note === "string" ? c.note.trim() : "";
    const noteDisplay = noteText
      ? escapeHtml(noteText)
      : '<span style="color:#9ca3af;">(none)</span>';
    return (
      '<tr>'
      + '<td><code>' + escapeHtml(c.metric_id) + '</code></td>'
      + '<td>' + escapeHtml(valuePreview) + '</td>'
      + '<td>' + escapeHtml(c.period) + '</td>'
      + '<td style="color:' + confColor + ';">' + escapeHtml(conf) + '</td>'
      + '<td style="font-size:12px; max-width:280px; word-break:break-word;">' + noteDisplay + '</td>'
      + '<td>'
      +   '<button class="primary" onclick="verifyCandidate(' + idx + ')">Verify</button> '
      +   '<button onclick="editCandidate(' + idx + ')">Edit</button> '
      +   '<button onclick="rejectCandidate(' + idx + ')">Reject</button>'
      + '</td>'
      + '</tr>'
    );
  }).join("");
  pane.innerHTML = ''
    + '<p style="color:#374151; font-size:13px; margin:0 0 8px;"><strong>Candidates (unverified):</strong> each becomes a verified-financials entry only when you click Verify or Edit. The Note column shows the strategist-visible context that will land on <code>swot_verified_financials.note</code> — review before clicking Verify.</p>'
    + '<table style="width:100%; border-collapse:collapse; font-size:13px;">'
    + '<thead><tr style="background:#f9fafb;">'
    +   '<th style="text-align:left; padding:6px;">Metric</th>'
    +   '<th style="text-align:left; padding:6px;">Value</th>'
    +   '<th style="text-align:left; padding:6px;">Period</th>'
    +   '<th style="text-align:left; padding:6px;">Confidence</th>'
    +   '<th style="text-align:left; padding:6px;">Note (will persist)</th>'
    +   '<th style="text-align:left; padding:6px;">Action</th>'
    + '</tr></thead>'
    + '<tbody>' + rows + '</tbody>'
    + '</table>';
}

function formatCandidateValue(c) {
  if (c == null) return "";
  const v = c.value;
  if (v && typeof v === "object" && !Array.isArray(v)) {
    return "d30=" + v.d30 + " d60=" + v.d60 + " d90+=" + v.d90_plus;
  }
  return String(v);
}

function rejectCandidate(idx) {
  if (idx < 0 || idx >= extractedCandidates.length) return;
  extractedCandidates.splice(idx, 1);
  renderCandidatesTable();
}

async function verifyCandidate(idx) {
  const c = extractedCandidates[idx];
  if (!c) return;
  await persistCandidateAsVerified(idx, c);
}

async function editCandidate(idx) {
  const c = extractedCandidates[idx];
  if (!c) return;
  const edited = window.prompt(
    "Edit the value for " + c.metric_id + " (" + formatCandidateValue(c) + "):",
    typeof c.value === "object" ? JSON.stringify(c.value) : String(c.value),
  );
  if (edited === null) return;
  let next = edited.trim();
  // Try to coerce back to the expected shape.
  if (c.value && typeof c.value === "object" && !Array.isArray(c.value)) {
    try { next = JSON.parse(next); }
    catch { showVfUploadError("Edited value must be valid JSON for " + c.metric_id); return; }
  } else if (typeof c.value === "number") {
    const n = Number(next.replace(/[$,]/g, ""));
    if (!Number.isFinite(n)) { showVfUploadError("Edited value must be a number for " + c.metric_id); return; }
    next = n;
  }
  await persistCandidateAsVerified(idx, { ...c, value: next });
}

async function persistCandidateAsVerified(idx, c) {
  if (!currentContactId) return;
  const requestedContactId = currentContactId;
  if (!currentEntriesHash) {
    showVfUploadError("No entries_hash yet — reload the case and try again.");
    return;
  }
  try {
    const { status, data } = await callApi("/asksolomon/case/verified-financials", {
      contactId: requestedContactId,
      expected_entries_hash: currentEntriesHash,
      entry: {
        metric_id: c.metric_id,
        value: c.value,
        period: c.period,
        source_doc: c.source_doc,
        // (Codex P2 fixup on #109) Forward c.note exactly as the
        // handler returned it. The handler now sets a FALLBACK_NOTE
        // when both the model note and the carried model_source_doc
        // are empty, so WYSIWYG holds: what the Note column shows is
        // what lands on swot_verified_financials.note.
        note: c.note,
      },
    });
    if (requestedContactId !== currentContactId) return;
    if (status === 200 && data && data.success) {
      // Advance the shared hash so a second verify in a row works
      // without a full reload. Mirrors how saveVerifiedFinancial
      // threads the hash forward after a successful save.
      if (data.entries_hash) currentEntriesHash = data.entries_hash;
      extractedCandidates.splice(idx, 1);
      renderCandidatesTable();
    } else if (status === 409) {
      showVfUploadError("Someone else saved a verified financial since this page loaded. Reload the case and re-extract.");
      if (data && data.current_entries_hash) currentEntriesHash = data.current_entries_hash;
    } else {
      showVfUploadError((data && data.error) || "save failed");
    }
  } catch (err) {
    if (requestedContactId !== currentContactId) return;
    showVfUploadError(err && err.message ? err.message : "network error");
  }
}

document.getElementById("password-input")?.addEventListener("keydown", (e) => {
  if (e.key === "Enter") setPassword();
});
document.getElementById("contact-id")?.addEventListener("keydown", (e) => {
  if (e.key === "Enter") loadCase();
});
document.getElementById("case-search")?.addEventListener("input", onSearchInput);

// Wire the delegated "Open →" click handlers once. The two card
// containers exist in the static HTML from first paint; the delegated
// listener survives every innerHTML replacement runSearch /
// renderRecentCases does afterward. See Codex P1 on #125 for why
// click handling is done this way and not via inline onclick.
wireCardOpenDelegation();

// Sticky embed-mode flag — mirrors console_page.js. When ?token= is
// present on the URL on first load, stash the embed-mode flag in
// sessionStorage so same-origin navigation to the Solomon Lab tab
// and back preserves the embedded context even though the query
// string is dropped. See Codex P2 on #124.
(function stickyEmbedFlag() {
  try {
    var urlParams = new URLSearchParams(window.location.search);
    var embedToken = urlParams.get("token");
    if (embedToken) {
      sessionStorage.setItem("asksolomon_password", embedToken);
      sessionStorage.setItem("asksolomon_embed_mode", "1");
    }
  } catch { /* URLSearchParams or sessionStorage unavailable */ }
})();

showGateOrLoad();
</script>

</body>
</html>`;
