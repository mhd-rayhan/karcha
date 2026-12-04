# Kharcha — Full-Repository Reliability, Parser & Privacy Hardening Plan

This plan details a comprehensive, repository-wide audit and engineering upgrade for **Kharcha**—fixing real extraction, parsing, state-mutation, persistence, and configuration defects while adding idempotent duplicate-statement merging, expanded Indian bank/merchant coverage, and local JSON workspace & rules backup/restore. Every improvement strictly adheres to Kharcha's Zero-Cloud, Zero-PII, and exact integer-Paise accounting invariants while leaving the existing visual design system completely unchanged.

---

## User Review & Critical Decisions

> [!IMPORTANT]
> All major product choices were confirmed during Phase 1 and are locked into this blueprint. No visual styles, color tokens, typography, or layout aesthetics will be changed.

- **Confirmed Decision 1 — Audit Scope**: Full-repository pass covering all five priority areas: parser/CSV/TSV/Excel & store bug fixes, offline PDF worker & password memory hygiene, expanded Indian bank templates & merchant dictionary, export/analytics/transfer-matching accuracy, and automated test coverage & config cleanup.
- **Confirmed Decision 2 — Duplicate Statement Re-Imports**: Merge re-imported statements into the existing statement record rather than creating duplicates, preserving all user manual edits, categories, and flags on matching transactions while refreshing statement metadata and live tie-out verification.
- **Confirmed Decision 3 — Local Backup & Restore**: Add **Full Workspace & Rules JSON Backup/Restore** inside Settings using Kharcha's existing Card, Button, and ConfirmDialog primitives, keeping all data 100% local and offline.
- **Confirmed Decision 4 — Visual Style Freeze**: Zero changes to theme tokens, typography, card geometry, badge pills, navigation chrome, or spacing rhythm across light and dark modes.

---

## 1. Overview & Core Concept

- **What It Does**: Elevates Kharcha's end-to-end client-side financial engine from working prototype quality to hardened production reliability—ensuring real-world Indian bank exports (encrypted multi-page PDFs, quoted multi-line CSVs, tab-delimited TSVs, and serial-date Excel sheets) parse accurately, tie out to the exact paisa, survive re-imports without losing manual work, and can be backed up or moved between browsers via local JSON archives.
- **Target Audience / Persona**: Privacy-conscious Indian retail banking and credit card users reviewing multi-account monthly cash flows, tax-year expenses, and recurring charges without uploading sensitive statements to any cloud server.
- **Key Value**: Eliminates silent data-corruption edge cases (broken TSV sniffing, multi-line CSV splits, undefined-merchant category overwrites, unbundled PDF worker failures, IndexedDB race conditions, and duplicate statement clutter) while giving users full portability over their local financial workspace and custom rules.

---

## 2. User Experience & Visual Design

> [!NOTE]
> Per explicit instruction, the existing UI style is strictly preserved. All new controls (backup/restore actions, import notices, and expanded bank chips) reuse existing primitives verbatim.

- **Key User Flows**:
  1. **Resilient Statement Import**: Users drop encrypted PDFs, TSVs, multi-line CSVs, or Excel workbooks (up to 20 per batch, with a clear toast warning if more than 20 files are dropped). Encrypted PDFs unlock offline via the locally bundled PDF.js worker; batch password memory is wiped immediately once the queue settles.
  2. **Idempotent Re-Import Flow**: Re-uploading a statement for the same account and period merges cleanly into the existing statement, keeps all manually edited categories/merchants/flags intact, recalculates tie-out live, and displays a concise confirmation toast indicating how many edits were preserved.
  3. **Accurate Ledger & Grouping**: Grouping transactions by any dimension excludes ignored rows from group subtotals for consistency with KPI cards, and grouping by Statement displays human-readable account names and billing dates instead of raw internal IDs.
  4. **Local Workspace & Rules Portability**: Inside Settings, users can export either a complete local workspace snapshot (accounts, nicknames, statements, transactions, rules, and preferences) or a lightweight Rules-only pack as JSON, and restore/import either file with validation and confirmation via the existing modal dialog.
- **Visual Identity & Theme**:
  - *Aesthetic Direction*: Exact existing Kharcha minimal zinc utility aesthetic (zero visual changes).
  - *Color Palette & Mood*: Unchanged light/dark zinc tokens (`--background`, `--card`, `--primary`, `--secondary`, `--muted`, `--accent`, `--destructive`, `--border`) with emerald/rose financial polarity.
  - *Typography & Hierarchy*: Unchanged `Geist` / `Inter` sans + `Geist Mono` tabular numeric (`num`) stack.
  - *Component Styling & Layout*: Unchanged `<Card>`, `<Badge>`, `<Button>`, `<Input>`, `<Select>`, `<Modal>`, and `<ConfirmDialog>` primitives with existing borders, shadows, and responsive grids.
- **Interactive Feedback & Motion**: Existing toast notification bar reports batch truncation (>20 files), duplicate statement merge summaries, backup export completion, and backup validation errors without ever using browser alerts or popups.

---

## 3. Key Product Decisions & Trade-Offs

- **Decision 1 — Locally Bundled PDF.js Worker & Strict Password Lifecycle**
  - *Chosen Approach*: Configure PDF.js to load its worker via Vite's local bundled asset URL so it runs completely offline under strict `default-src 'none'` CSP, and unconditionally clear the in-memory batch password cache inside a `finally` block as soon as the import queue finishes (or when workspace data is cleared).
  - *Why*: Prevents silent PDF unlock failures in offline/strict-CSP environments and upholds the non-negotiable memory-only password lifecycle without leaving stale credentials in module scope.
  - *Alternatives Considered*: Disabling the PDF.js worker (degrades main-thread responsiveness on 100+ page statements) or using a CDN worker URL (violates the Zero-Cloud / CSP invariant).

- **Decision 2 — Deterministic Statement Identity & Re-Import Merging**
  - *Chosen Approach*: Derive statement IDs deterministically via SHA-256 over `(accountId, periodStart, periodEnd, parserId)` instead of timestamps and `Math.random()`. On re-import, replace the matching statement metadata in place, re-attach matched transactions, preserve existing manual edits/flags, and re-run live tie-out validation.
  - *Why*: Restores pure determinism in the core parsing pipeline and prevents duplicate statement entries and double-counted review lists when users re-upload a statement.
  - *Alternatives Considered*: Blocking re-imports outright (prevents users from recovering missed rows after parser upgrades or fixing corrupted exports).

- **Decision 3 — Quote-Aware CSV/TSV & Locale-Safe Excel Extraction**
  - *Chosen Approach*: Sniff delimiters on raw text *before* tab expansion (fixing broken TSV detection), parse CSV records with a state-machine splitter that honors embedded newlines inside quoted narrations, normalize Excel date serial numbers/date objects directly into strict `IsoDate` format (avoiding US `MM/DD/YY` locale shifts), and validate true calendar dates (month lengths and leap years).
  - *Why*: Real Indian bank exports frequently include quoted multi-line UPI narrations, tab-delimited text files, and raw Excel serial dates—fixing these eliminates the highest-frequency silent parsing failures.
  - *Alternatives Considered*: Adding a third-party CSV library (unnecessary dependency bloat against the $\le 8$ production dependency budget).

- **Decision 4 — Serialized IndexedDB Writes & Schema-Validated Local JSON Backups**
  - *Chosen Approach*: Merge persisted settings with canonical defaults on load, chain IndexedDB write calls through a sequential async queue to eliminate concurrent clear/put races, and implement a versioned local JSON backup/restore module (`schemaVersion: 1`) that strictly validates integer Paise amounts, valid `IsoDate` values, and rule schemas before touching store state.
  - *Why*: Prevents `NaN` thresholds on migrated IndexedDB profiles, eliminates rapid-edit write corruption, and allows zero-cloud migration across devices or browsers.
  - *Alternatives Considered*: Cloud sync or browser-extension storage (violates Zero-Cloud privacy guarantees).

- **Decision 5 — Safe `applyToSimilar`, UTR-Boosted Transfers & Expanded Indian Bank Coverage**
  - *Chosen Approach*: Fix `applyToSimilar` to require a non-empty normalized merchant match (preventing accidental bulk recategorization of all `merchant === undefined` rows), boost cross-account transfer scores when UTR/RRN references match or when NEFT/card settlements span up to 4 days, add **Axis Bank Credit Card**, **Bank of Baroda Savings**, and **Federal Bank Savings** templates (14 total), and expand bundled Indian merchants & UPI PSP handles.
  - *Why*: Eliminates a high-severity data-corruption bug during manual transaction editing while broadening accuracy across major Indian banks, credit cards, and UPI rails.

---

## 4. Technical Architecture & Data Strategy *(Technical Reference)*

### Architecture & Processing Flow

```
┌────────────────────────────────────────────────────────────────────────────┐
│                     LOCAL FILE / BACKUP INGESTION                          │
│  PDF (Bundled Offline Worker + Auto-Wiped Password Closure)                │
│  CSV / TSV (Raw Delimiter Sniff + RFC-4180 Multi-Line Quoted Splitter)     │
│  XLS / XLSX (Densest Sheet Picker + Serial-Date -> IsoDate Normalizer)     │
│  JSON Backup / Rules Pack (Strict Schema, Paise & IsoDate Validator)       │
└───────────────────────────────────────┬────────────────────────────────────┘
                                        │
                                        ▼
┌────────────────────────────────────────────────────────────────────────────┐
│                  PURE DETERMINISTIC PARSING PIPELINE                       │
│  1. Bank Template Detector (14 Indian Banks/Cards, Header-Metadata First)  │
│  2. Template Engine (Skip Repeated Page Headers, Multi-Line Continuations) │
│     └─ Fallback: Generic Table Parser (Dr/Cr + Offset Date Column Support) │
│  3. Deterministic IDs (SHA-256 Statement ID + SHA-256 Txn Tuple + k)       │
│  4. Categoriser (User Rules -> Learned Rules -> Expanded Indian Merchants) │
│  5. Accounting Validator (Exact Integer Paise: OPEN_CLOSE, BAL_CHAIN)      │
│  6. Transfer Matcher (Cross-Account + UTR/RRN Exact Boost + 4-Day NEFT)    │
└───────────────────────────────────────┬────────────────────────────────────┘
                                        │
                                        ▼
┌────────────────────────────────────────────────────────────────────────────┐
│               REACTIVE SIGNAL STORE & SERIALIZED STORAGE                   │
│  • Idempotent Statement Merge (Updates statement, preserves manual edits)  │
│  • Safe updateTxn() (Case-insensitive non-empty merchant rule learning)    │
│  • Consistent Selectors (Ignored-safe group totals, readable batch labels) │
│  • Serialized IndexedDB Queue + Defensive Settings Default Hydration       │
│  • Rich CSV/JSON Exporters (Account column + Formula Injection Defense)    │
└───────────────────────────────────────┬────────────────────────────────────┘
                                        │
                                        ▼
┌────────────────────────────────────────────────────────────────────────────┐
│                 UNCHANGED ORIGINAL KHARCHA UI SHELL                        │
│  Import │ Overview │ Transactions │ Review │ Intelligence │ Settings       │
│  (Zero style edits — Settings adds Backup & Restore card using existing    │
│   Card, Button, Badge, and ConfirmDialog primitives)                       │
└────────────────────────────────────────────────────────────────────────────┘
```

### Data Model & State

- **Workspace Backup Payload (`schemaVersion: 1`)**: Typed local JSON envelope supporting two kinds:
  - `'workspace'`: `{ schemaVersion: 1, kind: 'workspace', exportedAt, accounts, statements, txns, rules, settings }`
  - `'rules'`: `{ schemaVersion: 1, kind: 'rules', exportedAt, rules }`
  - Validation rejects non-integer Paise amounts, malformed `IsoDate` values, unknown rule types, or truncated payloads before mutating state.
- **Deterministic Statement Identity**: Computed from normalized `(accountId, periodStart, periodEnd, parser.id)` so repeated imports of the same statement resolve to the same canonical statement ID and merge cleanly.
- **Defensive Settings Hydration**: Default settings object merged ahead of any IndexedDB-persisted settings so newly added fields (`hideIgnoredRows`, `unusualMultiplier`) always remain valid typed values.

### Interactive Component & State Mapping

- **File Import Queue**: Dropping >20 files queues the first 20 and triggers a warning toast explaining the cap; completing or clearing a batch wipes the in-memory password cache immediately; re-importing a loaded statement merges metadata, preserves manual edits, recalculates tie-out, and displays a merge summary toast.
- **Row Editor (`applyToSimilar`)**: Saving a newly typed merchant name with "Learn rule & apply to similar" updates only transactions matching that specific non-empty merchant (case-insensitively) and creates a deduplicated learned rule without touching unrelated unattributed rows.
- **Transactions Grouping & Export**: Switching `Group By` to `Statement Batch` renders `<Account Name> · <Period Start> – <Period End>`; group In/Out/Net subtotals exclude `ignored` transactions; CSV export includes the human-readable `Account` column alongside formula-sanitized fields and defers blob URL revocation so downloads complete reliably across browsers.
- **Settings — Workspace Backup & Restore Card**:
  - `Export Workspace (JSON)` downloads the full local workspace snapshot (disabled when workspace is empty).
  - `Export Rules (JSON)` downloads active custom/learned rules (disabled when no rules exist).
  - `Import Backup / Rules (JSON)` opens a local file picker, parses and validates the payload strictly in memory, opens `<ConfirmDialog>` showing a summary (e.g., counts of accounts, statements, transactions, and rules), and applies either a clean workspace restore or deduplicated rule merge + live rule re-application and transfer resync.
- **Verification & Quality Gates**: Automated Vitest suites covering every fixed bug, new bank template (with 100% synthetic Zero-PII fixtures), and backup/restore validation; Biome config aligned cleanly with zero lint/schema notices; PWA manifest/asset references verified; Zero-PII audit green; full browser verification via headless Chromium across light/dark desktop and mobile viewports confirming zero visual regressions and zero console errors.
