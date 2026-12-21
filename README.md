# dupCheck — The Bit-Level Gatekeeper

> **One bit check in RAM. Zero wasted database lookups.**

`dupCheck` is a full-stack duplicate email detection system that places a **self-scaling, in-memory Bloom Filter** in front of **MongoDB**. Instead of querying the database for every signup or bulk CSV row, `dupCheck` screens emails in microseconds using a compact bit array—skipping database duplicate reads for ~99% of new emails while still guaranteeing 100% accuracy via MongoDB.

---

## Why `dupCheck`? (The Problem & Solution)

- **The Problem:** Traditional signup and mailing-list systems query the database on *every* incoming email—even brand-new ones—wasting database I/O and slowing down bulk imports.
- **The Solution:** `dupCheck` acts as a **2-stage gatekeeper**:
  1. **Stage 1 — Bloom Filter (RAM, $O(k)$):** Hashes the normalized email into $k$ bit positions in a packed `Uint8Array`. If *any* bit is `0`, the email is **definitely new**, and the database duplicate check is skipped.
  2. **Stage 2 — Exact Database Lookup (MongoDB):** Only if all $k$ bits are `1` (*possibly present*) does `dupCheck` query MongoDB—catching both true duplicates and rare Bloom Filter false positives.

---

## What Makes `dupCheck` Stand Out

1. **Live 2-Stage Gatekeeper & Telemetry**
   - Real-time pipeline visualization showing whether each email skipped the DB read, was blocked as a duplicate, or was a false positive caught by the database.
   - Live counters for **DB lookups saved (%)**, **Filter memory**, and **Current false-positive rate**.
2. **False Positive Hunter (On-Demand Collision Demo)**
   - A 1-click **"Trigger false positive"** tool (`POST /api/entries/find-false-positive`) that probes synthetic emails in RAM until it finds an unseen email whose $k$ bits are all `1`, then submits it so you can watch the database catch a real false positive live.
3. **Auto-Resizing Bloom Filter (Zero-Downtime Rebuild)**
   - Starts compact (`100` bits, `1%` target FPR) and **automatically doubles** (`100 → 200 → 400…`) whenever `currentFalsePositiveRate()` exceeds the target.
   - Uses a `#next` shadow filter and `#generation` guard so concurrent writes during a rebuild are never lost, and records every growth event in an **Auto-resize timeline**.
4. **Interactive Bit-Array X-Ray (`How it works`)**
   - Type any email (or deep-link straight from a signup) to inspect its SHA-256 double-hash values (`h1`, `h2`), its $k$ bit positions, and the live bit array grid.
   - Automatically switches to **Paginated** (`1,000` bits/page with quick-jump pills for highlighted bits) and **Sampled** (`400`-bucket density overview) views when the filter grows beyond `1,600` bits (up to `65,536` bits).
5. **V8-Rigorous Live Benchmark Suite**
   - **Single Run:** Compares `Set` vs. `Bloom Filter` across **Time (ms)**, **Storage (KB)**, and **Accuracy & Bit Saturation (Donut charts)**.
   - **FPR Trade-Off Sweep (`10% → 0.1%`):** Visualizes how tightening the target FPR increases memory and hash count $k$.
   - **Dataset Scale Sweep (`1k → 25k`):** Shows `Set` string memory growing linearly vs. the Bloom Filter's compact footprint.
   - Uses warmup trials, median timing, and fresh string copies to prevent V8's cached string hashes from skewing `Set` measurements.
6. **Chunked Bulk CSV Import & In-Memory Demo Mode**
   - Streams CSVs up to **2 MB / 20,000 rows** in `1,000`-email chunks, backed by a MongoDB `{ email: 1 }` unique index (with an automatic in-memory fallback when `MONGODB_URI` is not set).

---

## Screenshots

### 1. The Bit-Level Gatekeeper (Landing Page)
![The Bit-Level Gatekeeper Landing Page](docs/screenshots/landing-gatekeeper.png)

### 2. Live Dashboard & Auto-Resize Timeline
![Dashboard Overview and Auto-Resize Timeline](docs/screenshots/dashboard-overview.png)

### 3. Benchmark Suite (Time, Storage & Accuracy Donut Charts)
![Benchmark Charts and Accuracy Breakdown](docs/screenshots/benchmark-charts.png)

### 4. Interactive Bit-Array X-Ray ("How it works")
![Interactive Bit-Array X-Ray](docs/screenshots/bit-array-xray.png)

---

## System Architecture

```mermaid
flowchart LR
    U["React UI (Vite + Recharts)"] -->|"REST API"| E["Express 5 Server"]
    E --> S["DatasetService"]
    S -->|"Stage 1: O(k) bit check"| BF["Auto-Resizing Bloom Filter (Uint8Array)"]
    BF -->|"Any bit = 0 (Definitely New)"| SKIP["Skip DB Read & Insert"]
    BF -->|"All bits = 1 (Possibly Present)"| DB["MongoDB (Unique Index) / In-Memory Store"]
    DB -->|"Found"| DUP["Duplicate Blocked"]
    DB -->|"Not Found"| FP["False Positive Caught & Added"]
```

---

## Complexity & Trade-Offs

Let $n$ = stored emails, $m$ = bit-array size, $k$ = number of hash positions per email.

| Approach | Lookup / Insert Time | Memory / Space | False Positives | False Negatives | Stores Original Emails? |
|---|---|---|---|---|---|
| **Bloom Filter (`dupCheck` Stage 1)** | $O(k)$ | $O(m)$ bits (packed `Uint8Array`) | Possible (bounded at $\le 1\%$ via auto-resize) | **No** | No |
| **JavaScript `Set`** | $O(1)$ average | $O(n)$ full strings + hash table overhead | **No** | **No** | Yes |
| **Direct DB Query** | Network + disk/index I/O per request | Disk + index RAM | **No** | **No** | Yes |

**Optimal Sizing Formulas Used:**
$$m = \left\lceil -\frac{n \ln p}{(\ln 2)^2} \right\rceil \qquad k = \max\left(1,\ \text{round}\left(\frac{m}{n} \ln 2\right)\right)$$
Double hashing via SHA-256: $\text{position}(i) = (h_1 + i \cdot h_2) \bmod m$.

---

## Tech Stack

- **Frontend:** React 19, Vite, Recharts
- **Backend:** Node.js (ESM), Express 5, Multer, `csv-parse`
- **Database:** MongoDB (unique index on `email`, with in-memory demo fallback)
- **Testing:** Node.js built-in test runner (`node --test`)

---

## Project Structure

```text
dupCheck/
├── backend/
│   ├── benchmarks/      # CLI benchmark scripts
│   ├── src/
│   │   ├── algorithms/  # BloomFilter (Uint8Array) & HashSetStore
│   │   ├── repositories/# MongoEmailRepository & MemoryEmailRepository
│   │   ├── routes/      # entries & benchmark Express routers
│   │   ├── services/    # DatasetService (auto-resize, explain, FP hunter) & BenchmarkService
│   │   └── utils/       # SHA-256 double hashing, email normalization, validation, CSV parser
│   └── tests/           # Unit, resize, explain, benchmark, API, and Mongo integration tests
├── frontend/
│   └── src/
│       ├── components/  # Live BitArray grid & UI helpers
│       ├── pages/       # Subscribe, Overview, Checker, BulkImport, Benchmark, About
│       └── services/    # API client
└── docs/                # Benchmark snapshots & enhancement roadmap
```

---

## Key API Endpoints

| Method & Path | Purpose |
|---|---|
| `POST /api/entries/add` | Screen email with Bloom Filter, skip DB check if new, or verify in DB |
| `POST /api/entries/check` | Check membership without modifying state |
| `POST /api/entries/explain` | Return `h1`, `h2`, $k$ bit positions, and live bit array state |
| `POST /api/entries/bulk` | Bulk CSV import (max 2 MB / 20,000 rows, processed in 1,000-row chunks) |
| `POST /api/entries/find-false-positive` | Probe RAM for a live colliding unseen email |
| `POST /api/entries/seed` | Seed synthetic demo emails (`1`–`1000`) to test live auto-resizing |
| `GET /api/stats` | Subscriber count, Bloom Filter stats, resize history, and DB lookups saved |
| `POST /api/benchmark/run` | Live Set vs. Bloom Filter benchmark (median of 5 trials) |
| `POST /api/benchmark/sweep` | Multi-FPR trade-off sweep (`10%`, `5%`, `1%`, `0.1%`) |
| `POST /api/benchmark/scale` | Dataset scaling sweep (`1k → 25k` emails) |

---

## Getting Started

### Prerequisites

- Node.js 20.19+ or 22.12+
- MongoDB (local or MongoDB Atlas) — *optional: runs in in-memory demo mode if `MONGODB_URI` is omitted*
- Git

### 1. Clone the Repository

```bash
git clone https://github.com/SuryaDeepAkkinapelli/dupCheck.git
cd dupCheck
```

### 2. Backend Setup

*(Optional for MongoDB persistence)* Create `backend/.env`:

```env
MONGODB_URI=your_mongodb_connection_string
PORT=3000
```

Then install and start the backend:

```bash
cd backend
npm install
npm start
```

### 3. Frontend Setup

Open a second terminal in `dupCheck/`:

```bash
cd frontend
npm install
npm run dev
```

Open the URL shown in the terminal (normally `http://localhost:5173`).

### 4. Run Tests & CLI Benchmark

```bash
cd backend
npm test
npm run bench
```

---

## CSV Import Format

The uploaded `.csv` file must include a header column named `email`, with a maximum file size of **2 MB** and **20,000 rows**.

---

## Team

- Dahipalle Krishna
- Sainath Reddy Kesireddy
- Suryadeep Akkinapelli
