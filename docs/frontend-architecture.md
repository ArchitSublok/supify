# Frontend Architecture & Syllabus Topic Map

A concise architectural guide to the **Supify** React frontend (`src/`): layer boundaries, performance levers, dual-mode Supabase/fixture data layer, security & trust invariants, design tokens, and a complete map of **which pages, components, hooks, and functions implement each frontend topic**.

> **Deep-Dive Companion Reference:** See [`docs/summary/frontend-summary.md`](summary/frontend-summary.md) for spoken-ready definitions, side-by-side React/JavaScript/Router/State/API comparisons, internal mechanics, and codebase anchors.

---

## 1. Layer Structure & Performance

```text
src/app/         Routing (React.lazy + Suspense), Header/Modal/Toast shell, ProtectedRoute, ErrorBoundary
   ↓
src/features/    Self-contained screens: landing, discovery, comparison, supplier-profile,
                 verification-dashboard, verification-review, supplier-onboarding
   ↓
src/entities/    Canonical domain UI & adapters: SupplierCard, TrustBand, TrustPanel, ClaimRow,
                 adapter.js (wire -> domain), UserRoleContext (Supabase Auth + local role fallback)
   ↓
src/shared/      Domain-ignorant primitives & infra: Modal, Tabs, Dropdown, Toast, Pagination,
                 Skeleton, FormField, httpClient, supabaseClient, externalRegistryClient,
                 supplierRepository, workspaceRepository, useDebounce, useInfiniteScroll, env.js
```

**Bundle, Security & Speed Optimizations:**
- **Route-level code splitting** via `React.lazy` + `<Suspense fallback={<PageSkeleton />}>` in `src/app/App.jsx` (each screen loads on demand in 3–10 kB gzip).
- **On-demand PDF chunking & hardening**: `downloadVerificationPDF.js` (~2.2 kB gzip) is dynamically imported via `await import(...)` only when clicking **Download PDF**, with strict PDF string escaping against control/delimiter injection.
- **Prefetch on intent**: Hovering or focusing nav links in `Header.jsx` preloads the target route chunk and warms `supplierRepository.prefetch()`; `index.html` preloads `/data/suppliers.json` and narrows Material Symbols font axes (`opsz,wght,FILL@24,400,0..1`).
- **Vendor chunking** (`react-vendor`, `supabase-vendor`, `state`) in `vite.config.js` (`manualChunks`).
- **Static Vite env replacement**: `src/shared/config/env.js` and `supabaseClient.js` read `import.meta.env.VITE_*` and `import.meta.env.MODE` directly so Vite inlines production credentials at build time.
- **In-flight Promise deduplication & cache invalidation** in `supplierRepository.js` (`suppliersPromise`, `tasksPromise`, `clearCache()`) and `externalRegistryClient.js` (`countryCache` `Map`).
- **Zero artificial latency by default** (`VITE_SIMULATED_LATENCY_MS=0` in `src/shared/config/env.js`) and `content-visibility: auto` (`.cv-auto`) on supplier card grids.
- **Re-render control**: `React.memo` on `SupplierCard`, `ClaimRow`, `TrustBand`, `TrustScoreCard`, `VerificationStepper`, `ExternalRegistryPanel`; memoized Context values & callbacks in `UserRoleContext.jsx`, `WorkspaceContext.jsx`, and `App.jsx`.

---

## 2. Syllabus Topic → Code Map

| Topic | Pages / Components | Hooks / Functions / Files |
| --- | --- | --- |
| **HTML, CSS, JavaScript, DOM manipulation** | `index.html`, `src/app/styles.css`, `tailwind.config.js` | Semantic HTML + Tailwind tokens; DOM focus (`OnboardingStep.jsx`), native `<dialog>` `showModal()`/`close()` (`WorkspaceLayout.jsx`), escaped `%PDF-1.4` Blob `<a download>` generation (`downloadVerificationPDF.js`), `document.body.style.overflow` lock (`Modal.jsx`) |
| **React, React Router, Navigation layout & page structure** | `src/main.jsx`, `src/app/App.jsx`, `src/shared/ui/Header.jsx`, `src/app/ProtectedRoute.jsx`, `src/app/NotFound.jsx`, `WorkspaceLayout.jsx` | `createBrowserRouter`, nested `<Route>` / `<Outlet>`, `NavLink`, `useParams`, `useSearchParams`, `useNavigate`, `useBlocker` (unsaved-changes & in-flight submit guard), `authLoading`-aware role-protected routes |
| **Context API, Auth & Shared State** | `UserRoleProvider` (`src/entities/user/model/UserRoleContext.jsx`), `WorkspaceProvider` (`src/features/supplier-onboarding/model/WorkspaceContext.jsx`) | `createContext`, `useContext`, Supabase Auth session sync (`signIn`, `signUp` restricted to `buyer`/`supplier`, `signOut`, `syncId` race guard) + `localStorage` fallback, `useReducer` (`workspaceReducer.js`), Zustand persisted store (`taskStore.js`) |
| **Form handling in React** | `OnboardingStep.jsx`, `WorkspaceDashboard.jsx`, Auth modal in `App.jsx`, `src/shared/ui/FormField.jsx` | Controlled 4-step wizard, per-field & step validation (`validation.js`), blur/submit error summary with focus management, file upload validation, debounced local autosave (`useDraftAutosave.js`) |
| **Modal, Tabs, Dropdowns, Toast notifications** | `Modal.jsx` (`App.jsx`, `SupplierProfile.jsx`, `ReviewQueueTable.jsx`), `Tabs.jsx` (`VerificationDashboard.jsx`), `Dropdown.jsx` (`Header.jsx` role switcher), `Toast.jsx` (`App.jsx`) | ARIA `role="dialog"` + Escape/backdrop close (`Modal.jsx`), `role="tablist"` + ArrowRight/ArrowLeft (`Tabs.jsx`), `role="menu"` + click-outside/Escape (`Dropdown.jsx`), `role="status"`/`alert` + ref-cleaned timer (`Toast.jsx`, `App.jsx`) |
| **Search, filter, sort patterns** | `src/features/discovery/ui/SearchScreen.jsx`, `src/features/comparison/ui/ComparisonScreen.jsx` | URL-synced `?q=`, `?band=`, `?region=`, `?industry=`, `?certs=`, `?lead_max=`, `?sort=`, `?ids=` via `useSearchParams`; centralized filtering & sorting in `supplierRepository.js` |
| **Consuming REST & Cloud BaaS APIs** | `src/shared/api/httpClient.js`, `src/shared/api/supabaseClient.js`, `src/shared/api/supplierRepository.js`, `src/entities/supplier/model/adapter.js` | Reusable `fetchJson()` wrapper with `AbortController`, 8 s timeout, `HttpError` taxonomy, exponential backoff retry on `5xx`/timeout/network; live Supabase Postgres queries & RLS-guarded mutations; wire→domain adapter (`toSupplier`, `toVerificationTask`) |
| **Loading states, retry, and error handling** | `Skeleton.jsx`, `ErrorBoundary.jsx`, `SearchScreen.jsx`, `SupplierProfile.jsx`, `ComparisonScreen.jsx`, `VerificationDashboard.jsx`, `WorkspaceLayout.jsx` | Layout-matched skeletons (`CardGridSkeleton`, `ProfileSkeleton`, `PageSkeleton`), distinct `error` + Retry buttons, `pending_external` + `provider_unavailable` states, `AbortController` cleanup, top-level React `ErrorBoundary` |
| **Pagination, infinite scroll, debounce** | `SearchScreen.jsx`, `ComparisonScreen.jsx`, `ReviewQueueTable.jsx`, `src/shared/ui/Pagination.jsx` | `useDebounce` (`src/shared/hooks/useDebounce.js`), `useInfiniteScroll` (`IntersectionObserver` in `src/shared/hooks/useInfiniteScroll.js`), URL-synced `?page=` + `?view=pages\|stream` and `supplierRepository.searchPage()` |
| **CRUD app workflows** | `WorkspaceDashboard.jsx` (checklist), `OnboardingStep.jsx` (draft & submission), `VerificationDashboard.jsx` (decisions) | **Create / Read / Update (inline edit + toggle) / Delete** in Zustand `persist` (`taskStore.js`); draft CRUD + evidence upload/retry/remove (`workspaceRepository.js`); idempotent Supabase supplier submission & verifier decision inserts (`supplierRepository.js`) |
| **Working with third-party APIs** | `ExternalRegistryPanel.jsx` (`VerificationDashboard.jsx`), Jurisdiction card (`SupplierProfile.jsx`) | Live **GLEIF LEI Registry API** (`lookupLegalEntity`) and **REST Countries API** (`lookupCountryMetadata`) in `src/shared/api/externalRegistryClient.js`, with explicit `pending_external`, `matched`/`no_match`, and `provider_unavailable` + retry handling |
| **Testing (Vitest + React Testing Library — Unit, UI, Integration)** | 9 test files (51 tests) across `shared/`, `entities/`, `features/` | **Unit**: `httpClient.test.js`, `workspace.test.js`, `downloadVerificationPDF.test.js`, `adapter.test.jsx` · **UI**: `primitives.test.jsx`, `adapter.test.jsx` · **Integration**: `SearchScreen.test.jsx`, `VerificationDashboard.test.jsx`, `workspace.test.jsx`, `supplierRepository.supabase.test.jsx` |
| **Performance optimization & re-render control** | `App.jsx`, `vite.config.js`, `SupplierCard.jsx`, `ClaimRow.jsx`, `TrustBand.jsx`, `UserRoleContext.jsx`, `WorkspaceContext.jsx` | `React.lazy` + `Suspense`, dynamic `import()` PDF, Vite `manualChunks` (`react-vendor`, `supabase-vendor`, `state`), `React.memo`, `useMemo`, `useCallback`, route/data prefetching, Promise deduplication |
| **Environment config, Build & Vercel Deployment** | `.env.example`, `src/shared/config/env.js`, `vercel.json`, `src/entities/supplier/model/adapter.js` | Direct `import.meta.env.VITE_*` static inlining, `vercel.json` SPA fallback rewrite (`/(.*) -> /index.html`), live deployment at `https://supify-b2b.vercel.app`, feature-sliced downward-only imports, server-supplied trust scores (no client math) |
| **Tested dashboard component set** | `src/features/verification-dashboard/ui/` (`VerificationDashboard.jsx`, `TrustScoreCard.jsx`, `VerificationStepper.jsx`, `ExternalRegistryPanel.jsx`, `ReviewQueueTable.jsx`) | Modular 5-component verifier dashboard verified by `VerificationDashboard.test.jsx` & `supplierRepository.supabase.test.jsx` (RBAC, URL tabs, live GLEIF API states, review modal, Supabase RLS attestation decisions) |

---

## 3. Dual-Mode Data Layer & Replacement Seam

All data reads and domain writes flow through `src/shared/api/supplierRepository.js` (`search`, `searchPage`, `getById`, `getVerificationQueue`, `getVerificationTask`, `submitWorkspace`, `recordVerificationDecision`, `clearCache`, `prefetch`) and map wire payloads to canonical domain objects via `src/entities/supplier/model/adapter.js`:

1. **Cloud Supabase Mode (`VITE_SUPABASE_URL` + `VITE_SUPABASE_PUBLISHABLE_KEY` configured):** Queries and mutates live Supabase Postgres tables (`suppliers`, `verification_tasks`, `verification_decisions`, `profiles`; SQL schema & policies in `db/supabase/`). Public signup restricts roles to `buyer`/`supplier`, while database **Row-Level Security (RLS)** enforces role permissions (`42501` handling) and `idempotencyKey` tracking (`insertedSuppliersByKey` + Postgres `23505` tolerance) prevents duplicate supplier/task rows on retry.
2. **Local Fixture & Test Fallback (unconfigured or `VITEST`):** Automatically falls back to HTTP JSON fixtures (`public/data/*.json`) via `httpClient.js` and local draft/upload persistence in `src/shared/api/workspaceRepository.js` (`localStorage` with `AbortSignal`, revision coalescing, and idempotency keys).

---

## 4. Design System Summary

- **Palette (`tailwind.config.js`)**: Cream canvas (`#fffaf0`), card surface (`#f5f0e0`), near-black ink (`#0a0a0a`), and saturated accents — `brand-teal` (`#1a3a3a`, verified/audited), `brand-mint` (`#a4d4c5`), `brand-ochre` (`#e8b94a`, basic/in-review), `brand-coral` (`#ff6b5a`), `brand-pink` (`#ff4d8b`), `brand-lavender` (`#b8a4ed`), `brand-peach` (`#ffb084`), `error` (`#ba1a1a`).
- **Typography**: **Rubik** for display headlines; **Inter** for UI, tables, and claim ledgers.
- **Trust UI contract**: Always render state + method + recency via `TrustBand`, `TrustPanel`, and `ClaimRow` — never colour alone and never a bare boolean tick.

---

## 5. Running, Testing & Deploying

```powershell
npm install
npm test        # Runs all 9 Vitest + React Testing Library suites (51 tests)
npm run build   # Builds optimized, code-split production bundle into dist/
npm run dev     # Starts local Vite dev server at http://localhost:5173
```

- **Local Supabase (optional):** Copy `.env.example` to `.env.local` (gitignored) and set `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY`. Without `.env.local`, the app runs offline-ready against `public/data/*.json`.
- **Production Deployment:** Hosted on Vercel (`https://supify-b2b.vercel.app`) with SPA routing configured in `vercel.json`.
