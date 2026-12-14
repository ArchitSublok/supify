# Frontend Architecture, Demo Walkthrough & Concept Map

A practical architecture and **live-demo guide** for the **Supify** React frontend (`src/`). It explains how the four layers fit together, walks **screen-by-screen through what happens under the hood during a live demo**, maps every frontend syllabus concept to exact files and functions, and lists quick live-edit spots for evaluator questions.

> **Deep-Dive Theory Companion:** Pair this file with [`docs/summary/frontend-summary.md`](summary/frontend-summary.md) for in-depth React internals (Fiber, Reconciliation, Hooks memory model, Router mechanics, and JavaScript runtime concepts).

---

## 1. High-Level Architecture & End-to-End Data Flow

### 30-Second Opening Pitch (What to Say at the Start of the Demo)
> *"Supify is an evidence-backed B2B supplier discovery and verification SPA built with React 19, React Router 6, Tailwind CSS, Zustand, and Supabase. Instead of showing bare green 'verified' checkboxes, every trust badge renders how a claim was checked, when, by what method, and when it expires. Architecturally, we enforce strict one-way downward layers (`app → features → entities → shared`), route-level code splitting, URL-driven shareable state, and a single repository boundary that talks to live Supabase Postgres with Row-Level Security while falling back seamlessly to local JSON fixtures in tests or offline runs."*

### Layer Stack & Request/Render Pipeline

```text
Browser URL (/search?q=fasteners&band=verified&page=1)
   │
   ▼
src/main.jsx     createBrowserRouter + <RouterProvider> + <StrictMode>
   │
   ▼
src/app/         ErrorBoundary → UserRoleProvider (Supabase Auth + local fallback)
                 → App.jsx Shell (Header, Auth Modal, Toast, ProtectedRoute, React.lazy + Suspense)
   │
   ▼
src/features/    Self-contained screens (never import each other):
                 landing · discovery · comparison · supplier-profile ·
                 supplier-onboarding · verification-dashboard · verification-review
   │
   ▼
src/entities/    Canonical domain UI & wire->domain adapters:
                 SupplierCard · TrustBand · TrustPanel · ClaimRow · adapter.js · UserRoleContext
   │
   ▼
src/shared/      Domain-ignorant UI primitives, hooks & network boundary:
                 Modal · Tabs · Dropdown · Toast · Pagination · Skeleton · FormField
                 useDebounce · useInfiniteScroll · env.js · httpClient · supabaseClient
                 externalRegistryClient (GLEIF + REST Countries) · supplierRepository · workspaceRepository
```

### Bundle, Security & Speed Optimizations
- **Route-level code splitting (`React.lazy` + `<Suspense>`):** Every screen in `src/app/App.jsx` is split into its own 3–10 kB gzip chunk and wrapped in `<Suspense fallback={<PageSkeleton />}>` so initial load stays ~13 kB gzip of app code.
- **Intent-based hover/focus prefetching:** Hovering or focusing navigation links in `Header.jsx` triggers `ROUTE_PREFETCHERS` in `App.jsx`, preloading both the target JS chunk and `supplierRepository.prefetch()` ~200 ms before the click lands.
- **Event-level dynamic `import()` for PDF generation:** `downloadVerificationPDF.js` (~2.2 kB gzip) is loaded via `await import(...)` only when clicking **Download PDF**, with strict PDF string escaping against control/delimiter injection.
- **Vendor chunking (`vite.config.js`):** Splits `node_modules` into long-term cacheable `react-vendor`, `supabase-vendor`, and `state` chunks via `manualChunks`.
- **Static Vite environment inlining:** `src/shared/config/env.js` and `supabaseClient.js` read `import.meta.env.VITE_*` directly so Vite's build-time AST replacement statically inlines public Supabase config without leaking server secrets.
- **In-flight Promise deduplication & `Map` caching:** `supplierRepository.js` shares one in-flight `suppliersPromise` / `tasksPromise` across concurrent callers (invalidating via `clearCache()` after writes), while `externalRegistryClient.js` caches REST Countries lookups in a `Map`.
- **Re-render & paint control:** `React.memo` wraps `SupplierCard`, `ClaimRow`, `TrustBand`, `TrustScoreCard`, `VerificationStepper`, and `ExternalRegistryPanel`; Context providers memoize `value` with `useMemo`/`useCallback`; `.cv-auto` (`content-visibility: auto`) skips offscreen card layout/paint.

---

## 2. Screen-by-Screen Live Demo Walkthrough & How Things Work

Use this sequence during your live demonstration. Each stop pairs **what to click**, **how the React code executes step-by-step**, and **which concepts it proves**.

---

### Stop 1 — App Shell, Auth Modal & Role Switcher (`/` — `LandingScreen.jsx`, `App.jsx`, `Header.jsx`)
- **What to Demo:** Open `https://supify-b2b.vercel.app` (or `localhost:5173`). Hover over **Solutions** / **Compare** in the top bar, open the **Login / Sign Up** modal (or **Role Dropdown** in offline mode), and trigger a Toast notification.
- **How It Works Under the Hood:**
  1. `main.jsx` mounts `createBrowserRouter` inside `<StrictMode>`. `App.jsx` renders the persistent chrome (`Header`, auth `Modal`, `Toast`) once while `<Routes>` swaps lazy-loaded screens inside `<Suspense>`.
  2. Hovering a nav link fires `onMouseEnter={() => onPrefetch(path)}`, executing the dynamic `import()` loader early so the browser caches the chunk before click.
  3. `UserRoleContext.jsx` manages dual-mode identity: when Supabase is configured, `useEffect` calls `supabase.auth.getSession()` and subscribes to `onAuthStateChange` (guarded against async race conditions via an incrementing `syncId` counter and cleaned up via `subscription.unsubscribe()`), then loads the user's role from Postgres `profiles`. Public `signUp` restricts selectable roles to `['buyer', 'supplier']` so nobody can self-register as a `verifier`. When offline, it falls back cleanly to `localStorage`.
  4. `showToast` in `App.jsx` stores its auto-dismiss `setTimeout` ID inside `useRef` (`toastTimer.current`), clearing any previous timer without causing extra re-renders.
- **Concepts Mapped:** SPA Shell Architecture · `React.lazy` & `<Suspense>` · Hover Prefetching · `createContext` / `useContext` + `useMemo` · Controlled Auth Modal (`role="dialog"`) · Accessible `Dropdown` (`role="menu"`) & `Toast` (`aria-live`).

---

### Stop 2 — Buyer Discovery: Debounced URL Search, Filters, Pagination & Infinite Scroll (`/search` — `SearchScreen.jsx`)
- **What to Demo:** Type `"fasteners"` or `"textiles"`, click a Trust Band chip (`Verified` / `Audited`), change Sort (`Lead Time`), watch the browser URL update live, copy/reload the URL to prove state survives refresh, then toggle **Pages** vs **Stream (Infinite Scroll)**.
- **How It Works Under the Hood:**
  1. **60fps Input + 250 ms Debounce:** Typing updates local controlled state `searchInput` immediately so the input never lags. `const debouncedInput = useDebounce(searchInput, 250)` starts a `setTimeout` inside `useEffect` and clears it on every keystroke (`return () => clearTimeout(timer)`), emitting the settled query only after typing pauses for 250 ms.
  2. **URL as Single Source of Truth:** Settled search, filters (`band`, `region`, `industry`, `certs`, `lead_max`), `sort`, `view`, and `page` are written into the query string via `useSearchParams()`. Default values are deleted from `URLSearchParams` to keep URLs clean.
  3. **Cancellable Async Fetch Lifecycle:** A `useEffect` watching those URL params creates an `AbortController`, displays `<CardGridSkeleton />`, and calls `supplierRepository.searchPage(..., { signal: controller.signal })`. If the user clicks another filter mid-flight, React runs the previous effect's cleanup (`controller.abort()`), preventing stale responses from overwriting newer filters.
  4. **Dual Browsing Modes:** In **`pages` mode**, `Pagination.jsx` slices `PAGE_SIZE = 6` suppliers per page (`?page=2`). Toggling **`stream` mode** (`?view=stream`) mounts a bottom sentinel `<div ref={sentinelRef} />` observed by `useInfiniteScroll.js` via the browser's off-main-thread **`IntersectionObserver` API** (`rootMargin: '120px'`), growing `streamLimit` (`6 → 12 → ...`) as you scroll.
- **Concepts Mapped:** Custom Hooks (`useDebounce`, `useInfiniteScroll`) · `useSearchParams` URL State · `AbortController` Race Prevention · Skeleton / Empty / Error + Retry UI States · `React.memo(SupplierCard)` · CSS `.cv-auto`.

---

### Stop 3 — Supplier Profile, Evidence Ledger & Live REST Countries API (`/suppliers/:supplierId` — `SupplierProfile.jsx`)
- **What to Demo:** Open **Aravind Fasteners** (`/suppliers/aravind-fasteners`), click **Inspect** on a claim (watch URL become `?claim=iso_9001`), point out the **Jurisdiction Metadata** card (live REST Countries API), click **Shortlist**, then open **Kalyani Textiles** (`/suppliers/kalyani-textiles`) or **Deccan Polymers** to show **expired** and **revoked** claims rendered explicitly.
- **How It Works Under the Hood:**
  1. `useParams()` extracts `:supplierId` while `useSearchParams()` reads `?claim=` so deep-linking directly to a specific claim opens its evidence record automatically.
  2. **First `useEffect` (Primary Ledger Fetch):** Calls `supplierRepository.getById(supplierId, { signal })` and transitions an explicit status state machine: `'loading'` (`<ProfileSkeleton />`) → `'ready'` / `'missing'` (designed Not-Found screen for unknown IDs) / `'error'` (clears repository cache and increments `retryToken` on Retry click).
  3. **Second `useEffect` (Third-Party REST Countries API):** Once `supplier.location` is available, `lookupCountryMetadata()` in `externalRegistryClient.js` queries `https://restcountries.com/v3.1/name/...` through `httpClient.js`, normalizes currency/timezone/calling code, caches results in an ES6 `Map` (`countryCache`), and models `pending_external` and `provider_unavailable` independently so a third-party outage never crashes the supplier profile!
  4. **Domain Trust Invariants (`TrustPanel.jsx`, `ClaimRow.jsx`):** Every badge renders **state + verification method + recency/expiry** using icon + text + color — zero client-side score math and zero boolean `isVerified` flags.
- **Concepts Mapped:** Dynamic Routing (`useParams`) · Parallel Independent `useEffect` Hooks · Third-Party REST API + `Map` Cache + Graceful Degradation · Optimistic `localStorage` Shortlist · Domain Adapter (`toSupplier`).

---

### Stop 4 — Side-by-Side Comparison Matrix (`/compare?ids=a,b,c` — `ComparisonScreen.jsx`)
- **What to Demo:** Compare 2–3 shortlisted suppliers side by side, point out the automatic **Top** metric badges, click **Copy Link** (`navigator.clipboard.writeText` + Toast feedback), click **+ Add Supplier** to filter and add another supplier, and show how `?ids=` updates in the address bar.
- **How It Works Under the Hood:**
  1. Reads `?ids=aravind-fasteners,kalyani-textiles` from `useSearchParams` and memoizes `new Set(idsParam.split(','))` via `useMemo` so membership checks (`selectedIds.has(s.id)`) run in **`O(1)`** constant time.
  2. Derives both the `selected` columns and the debounced modal picker list (`useDebounce(filterQuery, 200)`) inside `useMemo` rather than redundant `useEffect` + `useState` copies.
  3. Uses CSS `position: sticky; left: 0` on the specification header column so horizontal scrolling on tablets/phones keeps row labels anchored.
- **Concepts Mapped:** ES6 `Set` + `useMemo` Derived State · Shareable Multi-Entity URL State · Sticky Responsive Table Layout.

---

### Stop 5 — Supplier Console: Zustand CRUD, 4-Step Wizard, Autosave & `useBlocker` (`/supplier/*` — `supplier-onboarding/`)
- **What to Demo:** Sign in / switch role to **Supplier** and open `/supplier`:
  1. Add, inline-edit, toggle, and delete an item in the **Readiness Checklist** (refresh page to show it persists).
  2. Enter `/supplier/onboarding/organisation`, submit empty to show validation summary + auto-focus, fill fields to show **Saved locally at …** autosave, attach an evidence file on step 3, try clicking **Solutions** mid-edit to trigger the native `<dialog>` navigation blocker, and preview `/supplier/portfolio` before submitting.
- **How It Works Under the Hood:**
  1. **Role Guard & Nested `<Outlet />` Layout:** `<ProtectedRoute allowedRoles={['supplier']}>` checks `{ role, authLoading }`. Inside it, `WorkspaceLayout.jsx` wraps all child routes (`/supplier`, `/supplier/onboarding/:step`, `/supplier/portfolio/*`) in a single `<WorkspaceProvider>` and renders `<Outlet />`, so moving between the form wizard and live portfolio preview shares exact in-memory state without remounting.
  2. **Zustand Persistent CRUD (`taskStore.js`):** `create(persist(...))` powers full **Create / Read / Update / Delete** on checklist tasks using granular `useSyncExternalStore` selectors (`useTaskStore(s => s.tasks)`) backed automatically by `localStorage`.
  3. **Pure `useReducer` State Machine (`workspaceReducer.js`) + Debounced Autosave (`useDraftAutosave.js`):** All 10 controlled wizard fields dispatch actions into `workspaceReducer`, which tracks `revision` numbers so older slow saves never overwrite newer typing. `useDraftAutosave` debounces dirty state by 500 ms before persisting via `workspaceRepository.js`.
  4. **Accessible Validation & Focus Recovery (`OnboardingStep.jsx`, `validation.js`):** Validates on blur/submit and clears errors eagerly on change. On invalid step submit, renders a `role="alert"` summary banner and calls `errorSummaryRef.current?.focus()`, while uncontrolled `<input type="file">` validates file type/size (`event.target.files`).
  5. **Navigation Blocking (`useBlocker` + Native `<dialog>`) & Idempotent Submit:** React Router's `useBlocker` catches attempts to leave `/supplier/*` when `isDirty` or `submit.status === 'pending'` and calls `dialog.current.showModal()`. Final submission passes a deterministic `idempotencyKey` into `supplierRepository.submitWorkspace()`, inserting into live Supabase `suppliers` + `verification_tasks` (tolerating Postgres `23505` duplicate-key retries and surfacing `42501` RLS errors cleanly).
- **Concepts Mapped:** `ProtectedRoute` RBAC · Nested `<Route>` & `<Outlet />` · Zustand `persist` CRUD · `useReducer` State Machine · Controlled vs Uncontrolled (`type="file"`) Forms · `useBlocker` + HTML5 `<dialog>` · Idempotent `POST` Writes.

---

### Stop 6 — Verifier Console: 5-Component Dashboard, Live GLEIF API, PDF Export & RLS Decisions (`/verification` — `verification-dashboard/`)
- **What to Demo:** Sign in / switch role to **Verifier** and open `/verification?supplier=aravind-fasteners`:
  1. Walk through the 5 modular dashboard widgets (`TrustScoreCard`, `VerificationStepper`, `ExternalRegistryPanel`, `ReviewQueueTable`, `VerificationDashboard`).
  2. Point out the live **GLEIF Corporate Registry** lookup (`api.gleif.org`), click **Download PDF** to generate a verification report, switch tabs via keyboard Arrow keys (`Run` ↔ `Evidence Queue`), inspect a queued task modal, and record an attestation decision.
- **How It Works Under the Hood:**
  1. **Accessible Tabs Synced With URL (`Tabs.jsx`):** Switching between `Verification Run` and `Evidence Queue` updates `?tab=run|queue` and supports WAI-ARIA roving `tabIndex` with `ArrowRight`/`ArrowLeft` keyboard navigation.
  2. **Live Third-Party GLEIF API (`ExternalRegistryPanel.jsx`):** Calls `lookupLegalEntity(legalName)` in `externalRegistryClient.js` (`https://api.gleif.org/api/v1/lei-records`), rendering `pending_external` shimmer, matched LEI/jurisdiction records, `no_match`, or `provider_unavailable` with an isolated **Retry** button.
  3. **Zero-Dependency Dynamic PDF Generator (`downloadVerificationPDF.js`):** Clicking **Download PDF** runs `const { downloadVerificationPDF } = await import(...)`, constructs a valid `%PDF-1.4` byte stream (escaping parentheses/backslashes/newlines for security), wraps it in a `Blob`, and triggers an `<a download>` click via `URL.createObjectURL`.
  4. **Non-Optimistic Attestation & Database RLS (`VerificationStepper.jsx`, `supplierRepository.js`):** Unlike harmless shortlist toggles, recording a compliance decision is **strictly non-optimistic** — `recordVerificationDecision()` awaits confirmation from Supabase `verification_decisions` (where Postgres RLS verifies the caller's JWT belongs to a `verifier` profile, rejecting spoofed client calls with `42501`), invalidates cache (`clearCache()`), and reloads the authoritative supplier record.
- **Concepts Mapped:** Tested 5-Component Dashboard Set · WAI-ARIA `tablist` · Live GLEIF API + Exponential Backoff (`httpClient.js`) · Event-Level Dynamic `import()` + `Blob` Download · Non-Optimistic Compliance Mutations + Postgres RLS.

---

## 3. Complete Syllabus Topic → Codebase Lookup Map

| Topic | Pages / Components | Hooks / Functions / Files & How It Works |
| --- | --- | --- |
| **HTML5, CSS3, JS & DOM Manipulation** | `index.html`, `src/app/styles.css`, `tailwind.config.js` | Semantic landmarks + ARIA widgets; imperative focus (`OnboardingStep.jsx`), native `<dialog>.showModal()` (`WorkspaceLayout.jsx`), escaped `%PDF-1.4` `Blob` download (`downloadVerificationPDF.js`), `document.body.style.overflow` lock (`Modal.jsx`) |
| **React & React Router 6 Layout** | `src/main.jsx`, `src/app/App.jsx`, `Header.jsx`, `ProtectedRoute.jsx`, `NotFound.jsx`, `WorkspaceLayout.jsx` | `createBrowserRouter`, nested `<Route>` / `<Outlet>`, `NavLink`, `useParams`, `useSearchParams`, `useNavigate`, `useBlocker`, `authLoading`-aware RBAC guard, designed 404 route |
| **Context API, Auth & State Stores** | `UserRoleContext.jsx`, `WorkspaceContext.jsx`, `taskStore.js` | `createContext` + memoized `UserRoleProvider` (Supabase Auth `getSession`/`onAuthStateChange` + `syncId` race guard + `localStorage` fallback); `useReducer` (`workspaceReducer.js`); Zustand `persist` store |
| **Form Engineering in React** | `OnboardingStep.jsx`, `WorkspaceDashboard.jsx`, Auth modal (`App.jsx`), `FormField.jsx` | Controlled 4-step wizard, blur/submit validation (`validation.js`), accessible error banner focus, uncontrolled `<input type="file">` evidence checks, 500 ms debounced autosave (`useDraftAutosave.js`) |
| **Modal, Tabs, Dropdowns, Toasts** | `Modal.jsx`, `Tabs.jsx`, `Dropdown.jsx`, `Toast.jsx` | Custom accessible primitives in `src/shared/ui/`: Escape/backdrop close, Arrow-key roving `tablist`, outside-click `menu`, `useRef`-timed `status`/`alert` live region |
| **Search, Filter & Sort Patterns** | `SearchScreen.jsx`, `ComparisonScreen.jsx`, `ReviewQueueTable.jsx` | Shareable `?q=`, `?band=`, `?region=`, `?industry=`, `?certs=`, `?lead_max=`, `?sort=`, `?ids=` synced via `useSearchParams`; normalized filtering/sorting in `supplierRepository.js` |
| **Consuming REST & Cloud BaaS APIs** | `httpClient.js`, `supabaseClient.js`, `supplierRepository.js`, `adapter.js` | `fetchJson()` with `AbortController`, 8 s timeout, `HttpError` taxonomy, exponential backoff (`300ms * 2^(attempt-1)`) on `5xx`/timeout/network (no retry on `4xx`); Supabase Postgres + RLS; `toSupplier` / `toVerificationTask` adapters |
| **Loading, Retry & Error Handling** | `Skeleton.jsx`, `ErrorBoundary.jsx`, all feature screens | Layout-matched skeletons (`CardGridSkeleton`, `ProfileSkeleton`, `PageSkeleton`), retryable error states, `pending_external` / `provider_unavailable`, top-level Class `ErrorBoundary` |
| **Pagination, Infinite Scroll & Debounce** | `SearchScreen.jsx`, `ReviewQueueTable.jsx`, `Pagination.jsx` | `useDebounce.js` (250 ms search, 500 ms autosave), `useInfiniteScroll.js` (`IntersectionObserver` sentinel), URL-synced `?page=` & `?view=pages\|stream` |
| **CRUD App Workflows** | `WorkspaceDashboard.jsx`, `OnboardingStep.jsx`, `VerificationDashboard.jsx` | Persistent **Create / Read / Update / Delete** checklist (`taskStore.js`); draft CRUD + evidence upload/retry/remove (`workspaceRepository.js`); idempotent Supabase supplier & decision inserts (`supplierRepository.js`) |
| **Third-Party Public APIs** | `ExternalRegistryPanel.jsx`, `SupplierProfile.jsx` | Live **GLEIF LEI API** (`lookupLegalEntity`) & **REST Countries API** (`lookupCountryMetadata` + `Map` cache) in `src/shared/api/externalRegistryClient.js` |
| **Unit, UI & Integration Testing** | 10 Vitest + React Testing Library suites (52 passing tests) | **Unit**: `httpClient.test.js`, `workspace.test.js`, `downloadVerificationPDF.test.js`, `adapter.test.jsx` · **UI/A11y**: `primitives.test.jsx`, `adapter.test.jsx` · **Integration**: `SearchScreen.test.jsx`, `ComparisonScreen.test.jsx`, `VerificationDashboard.test.jsx`, `workspace.test.jsx`, `supplierRepository.supabase.test.jsx` |
| **Performance & Re-render Control** | `App.jsx`, `vite.config.js`, `SupplierCard.jsx`, `ClaimRow.jsx`, `TrustBand.jsx` | `React.lazy` + `Suspense`, dynamic `import()` PDF, `manualChunks`, `React.memo`, `useMemo`, `useCallback`, hover chunk+data prefetching, Promise deduplication, `.cv-auto` |
| **Env Config, Build & Deployment** | `.env.example`, `src/shared/config/env.js`, `vercel.json` | Direct `import.meta.env.VITE_*` static AST replacement, `vercel.json` SPA rewrite (`/(.*) -> /index.html`), live production deployment on Vercel (`https://supify-b2b.vercel.app`) |

---

## 4. Dual-Mode Data Layer & Domain Invariants

### Dual-Mode Persistence (`src/shared/api/supplierRepository.js`)
Every feature screen talks **exclusively** to `supplierRepository` and receives domain objects mapped by `src/entities/supplier/model/adapter.js` — screens never import `fetch`, `supabase`, or raw JSON files directly:
1. **Cloud Supabase Mode (`VITE_SUPABASE_URL` + `VITE_SUPABASE_PUBLISHABLE_KEY` present):** Reads and writes live Supabase Postgres tables (`suppliers`, `verification_tasks`, `verification_decisions`, `profiles`; SQL & policies in `db/supabase/`). Database **Row-Level Security (RLS)** enforces role permissions on every mutation (`42501` handling), and `idempotencyKey` tracking (`insertedSuppliersByKey` + Postgres `23505` conflict handling) prevents duplicate rows on network retries.
2. **Local Fixture & Test Fallback (unconfigured or `VITEST`):** Automatically falls back to HTTP JSON fixtures (`public/data/*.json`) via `httpClient.js` and `localStorage` draft persistence in `workspaceRepository.js` (with `AbortSignal` support and revision coalescing).

### Non-Negotiable Domain & Trust Rules (`docs/AGENTS.md`)
- **No boolean verification flags:** Verification is always `{ state, method, verifiedAt, validUntil }` — never `isVerified: true`.
- **No client-side trust math:** Trust bands and coverage scores come from the data layer/adapter; UI components never invent weighted scores.
- **Explicit negative/uncertain states:** `expired` (*Kalyani Textiles*), `revoked` (*Deccan Polymers*), `unverified`, `pending_external`, and `provider_unavailable` are rendered explicitly — silence never looks like approval.
- **Accessible multi-cue badges:** Canonical trust UI (`TrustBand`, `TrustPanel`, `ClaimRow`) always combines icon + text label + color token, never color alone.

---

## 5. Live Demo Quick-Tweak Cheat Sheet (If Asked to Edit Code Live)

If an evaluator asks you to modify a behavior live during the demo, jump directly to these lines:

| Evaluator Prompt | Exact File & Constant / Line |
| --- | --- |
| *"Change search debounce timing (e.g., 250 ms → 600 ms)"* | `src/features/discovery/ui/SearchScreen.jsx` → `useDebounce(searchInput, 250)` (line 35) |
| *"Change cards per page in pagination (e.g., 6 → 4)"* | `src/features/discovery/ui/SearchScreen.jsx` → `const PAGE_SIZE = 6` (line 10) |
| *"Add or rename a region / industry filter option"* | `src/features/discovery/ui/SearchScreen.jsx` → `REGIONS` / `INDUSTRIES` arrays (lines 18–19) |
| *"Change HTTP timeout or retry count/backoff"* | `src/shared/api/httpClient.js` → `fetchJson` defaults `timeoutMs = 8000, retries = 1, retryDelayMs = 300` (line 23) |
| *"Simulate slow network latency to show skeletons"* | `.env.local` → set `VITE_SIMULATED_LATENCY_MS=800` (read in `src/shared/config/env.js`) |
| *"Change toast auto-dismiss duration (4 s)"* | `src/app/App.jsx` → `setTimeout(() => setToast(null), 4000)` in `showToast` (line 67) |
| *"Show where onboarding validation rules live"* | `src/features/supplier-onboarding/model/validation.js` (pure per-step field validators) |
| *"Show where vendor bundle splitting is configured"* | `vite.config.js` → `build.rollupOptions.output.manualChunks` (lines 9–19) |

---

## 6. Design System & Local Commands

- **Palette (`tailwind.config.js`):** Cream canvas (`#fffaf0`), card surface (`#f5f0e0`), near-black ink (`#0a0a0a`), and semantic accents — `brand-teal` (`#1a3a3a`, verified/audited), `brand-mint` (`#a4d4c5`), `brand-ochre` (`#e8b94a`, basic/in-review), `brand-coral` (`#ff6b5a`), `brand-lavender` (`#b8a4ed`), `error` (`#ba1a1a`).
- **Typography:** **Rubik** for display headlines; **Inter** for UI controls, tables, and claim ledgers.

```powershell
npm install
npm test        # Runs all 10 Vitest + React Testing Library suites (52 passing tests)
npm run build   # Builds tree-shaken, code-split production bundle into dist/
npm run dev     # Starts local Vite dev server with Fast Refresh at http://localhost:5173
```

- **Optional Local Supabase:** Copy `.env.example` to `.env.local` (gitignored) with `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY`. Without `.env.local`, the app runs offline-ready against `public/data/*.json`.
- **Live Production URL:** `https://supify-b2b.vercel.app` (SPA rewrite configured in `vercel.json`).
