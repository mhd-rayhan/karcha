# Kharcha Full-Repository Audit & Improvement Plan

A comprehensive reliability, product, and design upgrade for **Kharcha**—resolving critical accounting, privacy, and parser edge cases, expanding Indian bank coverage, adding rule management and interactive drill-downs, and elevating the workspace to a crisp, high-density financial ledger aesthetic while preserving its 100% client-side, zero-cloud processing architecture.

---

## User Review & Critical Decisions

> [!IMPORTANT]
> All scope and policy preferences below were confirmed during clarification. Review the proposed architecture and approve to begin implementation across all five workstreams.

- **Audit & Improvement Scope (Confirmed)**: Full sweep covering (1) bug fixes, parser accuracy, and accounting tie-out, (2) UI polish, responsive layout, and interactive drill-downs, (3) new features including a categorization rule manager and date-range filters, (4) bank template expansion for additional Indian banks, and (5) automated test coverage and code quality hardening.
- **Visual Design Direction (Confirmed)**: Complete visual and interaction refinement—upgrading typography hierarchy, zero-pill metadata restraint, sticky table headers, responsive navigation, and high-density financial polish across both light and dark themes.
- **Telemetry & Privacy Posture (Confirmed)**: Keep existing Vercel Analytics and Speed Insights wiring intact while ensuring financial document extraction, decryption, categorization, and storage remain strictly client-side with zero financial data leaving the browser.
- **Demo & Onboarding Data (Confirmed)**: Replace the single-month sample CSV with a verified, multi-month, multi-account 100% synthetic dataset (Savings + Credit Card) showcasing monthly trends, recurring subscriptions, cross-account bill transfers, bank charges, and spending spikes immediately.

---

## 1. Overview & Core Concept

- **What It Does**: Kharcha turns raw Indian bank and credit card statements (PDF, XLS, XLSX, CSV, TSV, TXT) into mathematically verified ledgers, cash-flow visualisations, recurring bill intelligence, and clean CSV/JSON exports—entirely inside the browser.
- **Target Audience / Persona**: Indian retail banking and credit card users, freelancers, and personal finance enthusiasts who want deep multi-account visibility without uploading sensitive financial documents to cloud aggregators.
- **Key Value**: Eliminates silent reconciliation bugs (stale tie-out status after edits, half-flagged cross-account transfers, false running-balance errors on newest-first statements, and password-cancel queue deadlocks), expands coverage to 11 templates across major Indian banks, and unlocks interactive exploration from every chart and KPI straight into the underlying ledger.

---

## 2. User Experience & Visual Design

### Key User Flows

1. **Zero-State & Instant Demo Import**:
   - Users land on a focused, calm statement ingestion workspace with a crisp dropzone supporting `.pdf`, `.xls`, `.xlsx`, `.csv`, `.tsv`, and `.txt`.
   - Clicking **Load Sample Data** reliably ingests a synthetic 3-month dual-account dataset (HDFC Savings + ICICI Credit Card) without colliding with the hidden file input overlay, routing straight to a populated Financial Overview.
   - Password-protected PDFs trigger the bank-aware Password Dialog; cancelling cleanly terminates the background worker and advances the queue rather than hanging.
2. **Interactive Financial Overview & Drill-Downs**:
   - Users filter across **Accounts** and **Date Ranges** (All Time, Last 30 Days, Last 3 Months, Last 6 Months, Custom Range) and can trigger **Print / Save PDF** directly from the workspace toolbar.
   - Clicking any month bar in **Monthly Inflow vs Outflow**, any row in **Expense Categories**, or any entry in **Top Payees & Merchants** navigates directly to **Transactions** pre-filtered to that exact slice, with a visible filter summary and one-click reset.
3. **High-Density Virtualized Ledger & Adaptive Grouping**:
   - The flat transaction table adds a sticky, aligned column header (Date, Account, Description, Category, Amount, Balance, Action) above the 60 FPS virtualized rows, with tabular numeral alignment and quick inline editing.
   - Adaptive **Group By** (Day, Month, Category, Account, Merchant, UPI App, Destination Bank, Statement Batch) preserves clean unboxed group subtotals and supports editing any row with immediate state sync.
4. **Live Mathematical Tie-Out & Row Review**:
   - Editing any transaction's date, narration, amount, category, or ignored status immediately re-runs statement validation (`OPEN_CLOSE`, `BAL_CHAIN`, `TOTALS`), updating the tie-out equation, verification status, and Review tab issue count in real time.
   - Destructive actions (removing a statement, erasing local data) use an accessible in-app Confirmation Modal instead of blocking browser dialogs.
5. **Expense Intelligence & Categorization Rules**:
   - **Expense Intelligence** respects the active account and date-range filters, verifies genuine temporal intervals for recurring subscriptions (monthly, quarterly, annual—not same-day bursts), excludes self-transfers from unusual spend spikes, and links every detected item back to its filtered ledger rows.
   - **Settings & Rules** introduces a full **Categorization Rules Manager** (create, preview match count, retroactively re-apply, and delete user/learned rules), account nickname editing, configurable unusual-spend threshold and ignored-row visibility toggles, statement-selective redacted diagnostics export, and true IndexedDB wipe when toggling off Device Persistence.

### Visual Identity & Theme

- **Aesthetic Direction**: High-craft financial ledger utility—restrained, editorial clarity with dense scannability, single-elevation flat surfaces, and calm precision across light and dark modes.
- **Color Palette & Mood**:
  - *60% Dominant Neutral Canvas*: Clean crisp white (`--background`) in light mode; deep neutral zinc-slate (`--background`) in dark mode.
  - *30% Structural Surfaces*: Hairline 1px borders (`--border`), subtle secondary surface tint (`--card` / `--muted`), and high-contrast legible copy (`--foreground` / `--muted-foreground`).
  - *10% Accent Budget*: Emerald (`--accent`) reserved strictly for primary high-intent actions, verified mathematical states, and inflow highlights; semantic amber for review warnings and crimson for outflow/errors—always paired with explicit text labels (never hue-only).
- **Typography & Hierarchy**:
  - Respecting the strict offline-first Content Security Policy (zero external font CDN fetches), typography pairs crisp geometric sans display/body stacks with strict monospace tabular numerals (`font-mono tabular-nums`) on every rupee amount, balance, date, percentage, and tie-out equation so decimal points align vertically.
  - Balanced headings (`text-wrap: balance`), natural title-case section labels (no all-caps shouting or mechanical prefixes), and subtle dark-mode optical legibility tuning.
- **Component Styling & Layout**:
  - **Clean 3-Zone Top Bar Contract**: Left single-line brand lockup (Logo + `Kharcha`, removing the version pill and decorative status dots); center single-line text navigation tabs with clean active bottom/surface indicator and horizontal scroll safety on narrow viewports; right compact primary utility controls (quick Import CTA when exploring data + single-click effective theme toggle).
  - **Zero-Pill Metadata Discipline**: Supported banks, file formats, transaction categories, and status counts are rendered as refined unboxed text with middot (`·`) separators and clean typographic hierarchy rather than cluttered rounded capsules or badge sandwiches. Functional filter segments remain crisp interactive buttons.
  - **Single-Elevation Depth**: Flat bordered containers without nested cards-within-cards or thick left accent bars.
- **Interactive Feedback & Motion**:
  - Fast, subtle compositor-only hover and modal transitions ($\le 200\,\text{ms}$), explicit empty/error/loading states across all tabs, non-intrusive toast feedback when rules are re-applied or exports complete, and full keyboard accessibility (`focus-visible` rings, Escape-to-close modals).

---

## 3. Key Product Decisions & Trade-Offs

- **Decision 1: Chronology-Aware Running Balance Validation**
  - *Chosen Approach*: Inspect the first and last transaction dates (and source line order) to detect whether a statement is ascending or descending, normalize same-day transaction order before chaining balances, and collect multiple balance breaks rather than aborting at the first mismatch.
  - *Why*: Many Indian bank CSV/PDF downloads list newest transactions first; naive alphabetical date sorting scrambles same-day rows and causes false `BAL_CHAIN` errors.
  - *Alternatives Considered*: Requiring banks to declare fixed sort order per template—rejected because the same bank often flips order between NetBanking PDF and CSV exports.

- **Decision 2: Symmetric Cross-Account Transfer Linking & Live Re-Validation**
  - *Chosen Approach*: Re-run cross-account transfer detection across the entire transaction store on statement import and deletion, and re-run statement tie-out validation whenever any transaction is edited or ignored.
  - *Why*: Previously, importing a second account only flagged the newly imported transfer leg, leaving the paired leg counted as spend/income; similarly, fixing a row in Review never cleared the tie-out error.
  - *Alternatives Considered*: Leaving transfer detection as a one-time import pass—rejected because users import statements sequentially across multiple files.

- **Decision 3: Temporal Cadence Verification for Recurring Subscriptions**
  - *Chosen Approach*: Require both amount consistency ($\le 25\%$ variance) and genuine date-interval regularity (detecting Monthly ~24–36d, Quarterly ~80–100d, or Annual ~350–380d intervals across distinct dates) while excluding self-transfers and respecting active filters.
  - *Why*: Eliminates false positives when a user places 3 food delivery orders at similar amounts within the same week.
  - *Alternatives Considered*: Simple occurrence counting—rejected as misleading in real multi-month Indian UPI statements.

- **Decision 4: Offline-First Typography Without External CDN Dependencies**
  - *Chosen Approach*: Keep typography 100% local/system-backed without adding external Google Fonts requests, respecting the strict Zero-Cloud CSP (`font-src 'self'`).
  - *Why*: Preserves offline PWA operation and guarantees zero unexpected third-party font network calls while delivering crisp geometric hierarchy and strict tabular-numeral alignment.
  - *Alternatives Considered*: Loading external web fonts—rejected to preserve offline reliability and CSP compliance.

- **Decision 5: Bank Template Expansion Priorities**
  - *Chosen Approach*: Add templates, password unlock hints, synthetic anonymized fixtures, and automated parser tests for **IDFC FIRST Bank (Savings)**, **IndusInd Bank (Savings)**, **Yes Bank (Savings)**, and **SBI Card (Credit Card)**—expanding support to 11 templates across 9 major Indian retail and card issuers.
  - *Why*: These four institutions represent the largest remaining gaps in the Indian retail banking and credit card market after HDFC, ICICI, SBI Savings, Kotak, and Axis.

---

## 4. Technical Architecture & Data Strategy *(Technical Reference)*

### Architecture & Component Diagram

```text
┌───────────────────────────────────────────────────────────────────────────┐
│                          BROWSER APPLICATION SHELL                        │
│  ┌─────────────────────────────────────────────────────────────────────┐  │
│  │  Top Bar (3-Zone): Brand Wordmark │ View Nav Links │ Quick Actions  │  │
│  └─────────────────────────────────────────────────────────────────────┘  │
│                                                                           │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐   │
│  │ Import View  │  │Overview View │  │ Transactions │  │ Review &     │   │
│  │ • Dropzone   │  │ • Date/Acct  │  │ • Sticky Grid│  │ Intelligence │   │
│  │ • Queue UI   │  │   Filters    │  │ • Virtualized│  │ • Live TieOut│   │
│  │ • Sample Gen │  │ • KPIs/Chart │  │ • Group By   │  │ • Row Editor │   │
│  │ • Pwd Modal  │  │ • Drilldowns │  │ • CSV/JSON   │  │ • Cadence UI │   │
│  └──────┬───────┘  └──────▲───────┘  └──────▲───────┘  └──────▲───────┘   │
│         │                 │                 │                 │           │
│         │                 │   ┌─────────────┴─────────────────┘           │
│         │                 │   │   ┌───────────────────────────────┐       │
│         │                 │   │   │ Settings & Rules Manager      │       │
│         │                 │   │   │ • Custom/Learned Rule CRUD    │       │
│         │                 │   │   │ • Thresholds & Account Labels │       │
│         │                 │   │   │ • IndexedDB Toggle & Wipe     │       │
│         │                 │   │   └───────────────┬───────────────┘       │
│         ▼                 │                       │                       │
│  ┌────────────────────────┴───────────────────────▼────────────────────┐  │
│  │                    REACTIVE SIGNAL STORE + SELECTORS                │  │
│  │  accounts · statements · txns · rules · settings · dateRangeFilter  │  │
│  │  Computed: filteredTxns · groupedTxns · financialSummary · charts   │  │
│  │  Actions:  addStatement · updateTxn (+reValidate) · applyAllRules   │  │
│  │            deleteStatement (+reSyncTransfers) · clearAllData        │  │
│  └────────────────────────┬──────────────────────────────┬─────────────┘  │
│                           │                              │                │
│                           ▼                              ▼                │
│  ┌─────────────────────────────────────┐    ┌──────────────────────────┐  │
│  │    PURE CLIENT-SIDE PIPELINE        │    │   LOCAL PERSISTENCE      │  │
│  │  1. Extractors (PDF Worker / XLS /  │    │  • IndexedDB (Opt-In)    │  │
│  │     XLSX / CSV / Fixed-Width TXT)   │    │  • Explicit Wipe on Off  │  │
│  │  2. Template Detector (11 Banks)    │    │  • localStorage Theme    │  │
│  │  3. Template & Generic Parsers      │    │  • RAM-Only Passwords    │  │
│  │  4. Deterministic SHA-256 Dedup     │    └──────────────────────────┘  │
│  │  5. Categoriser + Merchant/UPI Map  │                                  │
│  │  6. Chronology-Aware Validators     │                                  │
│  │  7. Symmetric Transfer Matcher      │                                  │
│  └─────────────────────────────────────┘                                  │
└───────────────────────────────────────────────────────────────────────────┘
```

### Data Model & State

- **Canonical Types**: All money remains strictly signed integer `Paise` (positive = credit, negative = debit); all dates remain `IsoDate` (`YYYY-MM-DD`).
- **Store Signals**:
  - Core entities: `accounts`, `statements`, `txns`, `rules`, `settings`.
  - Filter & navigation signals: `activeTab`, `selectedStatementId`, `searchQuery`, `filterAccountId`, `filterCategory`, `filterDirection`, `filterDatePreset` (`all` | `30d` | `3m` | `6m` | `custom`), `filterDateStart`, `filterDateEnd`, `filterFlag` (`all` | `fee` | `transfer` | `unusual` | `recurring`), `groupByField`, `sortField`, `sortAsc`.
  - Transient UI feedback: `toastMessage` for non-blocking action confirmations (rule applied, export downloaded, statement removed).
- **Persistence Integrity**: Toggling `persistence` from `'device'` to `'session'` clears IndexedDB immediately so stale records never resurrect on reload. Theme preference hydrates directly from `localStorage` on initialization instead of being overwritten by default `'system'`.

### Interactive Component & State Mapping

| Component / Surface | User Interaction | State Mutation & Handler Behavior |
| :--- | :--- | :--- |
| **File Dropzone & Sample Loader** | Drop files, pick `.pdf/.xls/.xlsx/.csv/.tsv/.txt`, or click **Load Sample Data** | Queues files without button/input click collision; loads verified 3-month dual-account synthetic statements (HDFC Savings + ICICI Card) through the real pipeline. |
| **Password Dialog & PDF Worker** | Submit password or click **Cancel File** | Submits in-memory password to active worker or cleanly terminates the worker, rejects the pending extraction promise, marks the item cancelled, and advances the queue. |
| **Overview Charts & Breakdowns** | Select date preset / account, click a month bar, category row, or top merchant | Updates date/account filter signals; drill-down sets `filterCategory` / `searchQuery` / date bounds and transitions `activeTab` to `'transactions'`. |
| **Transactions Table & Group List** | Search, filter by flag/category/date/account, sort, group, or click **Edit** | Recomputes virtualized rows or collapsible groups; opens synced `RowEditor` modal. |
| **Row Editor & Review Table** | Edit date, narration, amount, direction, merchant, category, or toggle **Ignore** | Validates fields, updates `txns`, optionally creates/applies a learned rule, and triggers `revalidateStatement(statementId)` to recalculate `OPEN_CLOSE`, `BAL_CHAIN`, `TOTALS`, and `verification` live. |
| **Confirmation Modal** | Confirm statement removal or full data wipe | Replaces native `confirm()`; removes statement + transactions + orphaned accounts, re-syncs cross-account transfers, and persists or wipes IndexedDB. |
| **Categorization Rules Manager** | Create rule (merchant/VPA/contains/regex), preview matches, re-apply all, or delete | Mutates `rules` signal, supports retroactive re-categorization of non-manual transactions across the ledger, and persists if Device mode is active. |

### Verification Strategy

- **Automated Unit & Integration Suite**: Expand Vitest suites to cover the 4 new bank templates with 100% synthetic fixtures, reverse-chronological/same-day balance chains, post-edit live re-validation, symmetric cross-account transfers, temporal cadence recurring detection, rule management, and CSV/Excel edge cases.
- **Strict Repository Invariants**: Verify `vitest run` (100% pass), `biome check .` (clean lint/format), `tsc && vite build` (clean production build), and `node scripts/check-pii.mjs` (Zero-PII audit pass).
