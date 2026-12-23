# LedgerLens

**Local-first personal finance terminal** built for privacy: import CSV/TSV exports, OFX/QFX statements, and bank statement PDFs directly in your browser with zero server uploads.

Live site: [https://michaelrussell4.github.io/ledger-lens/](https://michaelrussell4.github.io/ledger-lens/)

## Features

- **Multi-Format Local Importer**
  - **CSV / TSV:** RFC-4180 parser handling quoted fields, escaped quotes, embedded commas, and CRLF/LF. Auto-detects **Chase**, **American Express**, **Capital One**, **Bank of America**, **Mint**, and generic formats (signed `Amount` or split `Debit`/`Credit`), plus a live **manual column-mapping override UI**.
  - **OFX / QFX:** Parses both legacy **SGML v1** and **XML v2** `<STMTTRN>` blocks (`DTPOSTED`, `TRNAMT`, `NAME`, `MEMO`, `FITID`).
  - **Bank Statement PDF:** Uses `pdfjs-dist` with an in-thread worker to group text items by Y-coordinate row, extract dates/descriptions/amounts, and route every PDF import through an **Interactive Verification Table** to inspect, edit amounts/signs/dates, toggle include/exclude, and approve before merging.
- **Instant Demo Mode:** One-click **"Load Sample 6-Month Family Ledger"** button preloaded with paychecks, mortgage, groceries, utilities, dining, kids, transfers, deliberate **subscription price hikes**, and a **duplicate charge**.
- **Cash-Flow Visualizations & KPIs:**
  - KPI Strip: Total Income, Total Expenses, Net Savings, Savings Rate %, Recurring Monthly Burn, Flagged Anomalies.
  - Custom SVG **Sankey Cash-Flow Diagram** with smooth Bezier ribbons (`Income Sources → Income Pool → Category Buckets + Net Savings`) and hover highlighting.
  - Custom SVG **Monthly Cash Flow & Savings Rate Chart** with grouped Income/Expense bars, savings-rate line overlay, and hover tooltips.
- **Recurring Subscription & Anomaly Detector:** Normalizes merchant names (strips store numbers, card suffixes, processor prefixes), identifies monthly (25–35d) & annual (350–380d) cadences, computes annualized costs, and flags **price hikes** and **possible duplicate charges** (same merchant + amount within 3 days).
- **Rules Engine & Ledger Table:** Searchable, filterable, sortable transaction ledger with inline category reassignment, editable keyword/regex **Categorization Rules**, and 1-click **Re-apply All Rules**.
- **Encrypted Backup (`.vault`):** Auto-saves to `localStorage` and supports **AES-256-GCM** encrypted export/import using PBKDF2-SHA256 (**250,000 iterations**), random 16-byte salt, and random 12-byte IV via the native Web Crypto API.
- **Nordic Fintech Terminal UI:** Light & dark themes respecting `prefers-color-scheme` with zero-FOUC inline initialization, manual toggle, native `<dialog>` modals, and crisp `tabular-nums` alignment.

## Local Development

```bash
npm install
npm run dev
```

## Testing & Production Build

```bash
npm test
npm run build
```

## Privacy

All parsing, analytics, categorization, and cryptographic operations run 100% client-side in your browser. No financial data or passphrases are ever transmitted over the network.
