# Frontend Architecture & Syllabus Topic Map

A concise guide to the **Supify** React frontend (`src/`): layer boundaries, performance levers, data contract, design tokens, and a complete map of **which pages, components, hooks, and functions implement each frontend syllabus topic**.

---

## 1. Layer Structure & Performance

```text
src/app/         Routing (React.lazy + Suspense), Header/Modal/Toast shell, ProtectedRoute, ErrorBoundary
   ↓
src/features/    Self-contained screens: landing, discovery, comparison, supplier-profile,
                 verification-dashboard, verification-review, supplier-onboarding
   ↓
src/entities/    Canonical domain UI & adapters: SupplierCard, TrustBand, TrustPanel, ClaimRow,
                 adapter.js (wire -> domain), UserRoleContext
   ↓
src/shared/      Domain-ignorant primitives & infra: Modal, Tabs, Dropdown, Toast, Pagination,
                 Skeleton, FormField, httpClient, externalRegistryClient, supplierRepository,
                 useDebounce, useInfiniteScroll, env.js
```

**Bundle & Speed Optimizations:**
- **Console/route code splitting** via `React.lazy` + `<Suspense fallback={<PageSkeleton />}>` in `src/app/App.jsx` (each screen loads on demand in 3–10 kB gzip).
- **On-demand PDF chunking**: `downloadVerificationPDF.js` (2.21 kB gzip) is dynamically imported via `await import(...)` only when clicking **Download PDF**.
- **Prefetch on intent**: Hovering or focusing nav links in `Header.jsx` preloads the target route chunk and warms `supplierRepository.prefetch()`; `index.html` preloads `/data/suppliers.json` and narrows Material Symbols font axes (`opsz,wght,FILL@24,400,0..1`).
- **Vendor chunking** (`react-vendor`, `state`) in `vite.config.js` (`manualChunks`).
- **In-flight Promise deduplication & caching** in `supplierRepository.js` (`suppliersPromise`, `tasksPromise`) and `externalRegistryClient.js` (`countryCache` `Map`).
- **Zero artificial latency by default** (`VITE_SIMULATED_LATENCY_MS=0` in `src/shared/config/env.js`) and `content-visibility: auto` (`.cv-auto`) on supplier card grids.
- **Re-render control**: `React.memo` on `SupplierCard`, `ClaimRow`, `TrustBand`, `TrustScoreCard`, `VerificationStepper`, `ExternalRegistryPanel`; memoized Context values & callbacks in `UserRoleContext.jsx`, `WorkspaceContext.jsx`, and `App.jsx`.

---

## 2. Syllabus Topic → Code Map

| Topic | Pages / Components | Hooks / Functions / Files |
| --- | --- | --- |
| **HTML, CSS, JavaScript, DOM manipulation** | `index.html`, `src/app/styles.css`, `tailwind.config.js` | Semantic HTML + Tailwind tokens; DOM focus (`OnboardingStep.jsx`), native `<dialog>` `showModal()`/`close()` (`WorkspaceLayout.jsx`), Blob `<a download>` PDF generation (`downloadVerificationPDF.js`), `document.body.style.overflow` lock (`Modal.jsx`) |
| **React, React Router, Navigation layout & page structure** | `src/main.jsx`, `src/app/App.jsx`, `src/shared/ui/Header.jsx`, `src/app/ProtectedRoute.jsx`, `src/app/NotFound.jsx`, `WorkspaceLayout.jsx` | `createBrowserRouter`, nested `<Route>` / `<Outlet>`, `NavLink`, `useParams`, `useSearchParams`, `useNavigate`, `useBlocker` (unsaved-changes guard), role-protected route |
| **Context API & Shared State** | `UserRoleProvider` (`src/entities/user/model/UserRoleContext.jsx`), `WorkspaceProvider` (`src/features/supplier-onboarding/model/WorkspaceContext.jsx`) | `createContext`, `useContext`, `useReducer` (`workspaceReducer.js`), `localStorage`-synced role state, Zustand persisted store (`taskStore.js`) |
| **Form handling in React** | `OnboardingStep.jsx`, `WorkspaceDashboard.jsx`, Auth form in `App.jsx`, `src/shared/ui/FormField.jsx` | Controlled 4-step wizard, per-field & step validation (`validation.js`), blur/submit error summary with focus management, file upload validation, debounced local autosave (`useDraftAutosave.js`) |
| **Modal, Tabs, Dropdowns, Toast notifications** | `Modal.jsx` (`App.jsx`, `SupplierProfile.jsx`, `ReviewQueueTable.jsx`), `Tabs.jsx` (`VerificationDashboard.jsx`), `Dropdown.jsx` (`Header.jsx` role switcher), `Toast.jsx` (`App.jsx`) | ARIA `role="dialog"` + Escape/backdrop close (`Modal.jsx`), `role="tablist"` + ArrowRight/ArrowLeft (`Tabs.jsx`), `role="menu"` + click-outside/Escape (`Dropdown.jsx`), `role="status"`/`alert` + ref-cleaned timer (`Toast.jsx`, `App.jsx`) |
| **Search, filter, sort patterns** | `src/features/discovery/ui/SearchScreen.jsx`, `src/features/comparison/ui/ComparisonScreen.jsx` | URL-synced `?q=`, `?band=`, `?region=`, `?industry=`, `?certs=`, `?lead_max=`, `?sort=` via `useSearchParams`; centralized filtering & sorting in `supplierRepository.js` |
| **Consuming REST APIs with `fetch`** | `src/shared/api/httpClient.js`, `src/shared/api/supplierRepository.js`, `src/entities/supplier/model/adapter.js` | Reusable `fetchJson()` wrapper with `AbortController`, request timeout, `HttpError` taxonomy, exponential backoff retry, and wire→domain adapter (`toSupplier`, `toVerificationTask`) |
| **Loading states, retry, and error handling** | `Skeleton.jsx`, `ErrorBoundary.jsx`, `SearchScreen.jsx`, `SupplierProfile.jsx`, `ComparisonScreen.jsx`, `VerificationDashboard.jsx`, `WorkspaceLayout.jsx` | Layout-matched skeletons (`CardGridSkeleton`, `ProfileSkeleton`, `PageSkeleton`), distinct `error` + Retry buttons, `pending_external` + `provider_unavailable` states, `AbortController` cleanup, top-level React `ErrorBoundary` |
| **Pagination, infinite scroll, debounce** | `SearchScreen.jsx`, `ComparisonScreen.jsx`, `ReviewQueueTable.jsx`, `src/shared/ui/Pagination.jsx` | `useDebounce` (`src/shared/hooks/useDebounce.js`), `useInfiniteScroll` (`IntersectionObserver` in `src/shared/hooks/useInfiniteScroll.js`), URL-synced `?page=` + `?view=pages\|stream` and `supplierRepository.searchPage()` over 12 suppliers |
| **CRUD app workflows** | `WorkspaceDashboard.jsx` (checklist), `OnboardingStep.jsx` (draft & evidence) | **Create / Read / Update (inline edit + toggle) / Delete** persisted in `localStorage` via Zustand `persist` (`taskStore.js`); draft create/read/update/reset + evidence upload/retry/remove (`WorkspaceContext.jsx`, `workspaceRepository.js`) |
| **Working with third-party APIs** | `ExternalRegistryPanel.jsx` (`VerificationDashboard.jsx`), Jurisdiction card (`SupplierProfile.jsx`) | Live **GLEIF LEI Registry API** (`lookupLegalEntity`) and **REST Countries API** (`lookupCountryMetadata`) in `src/shared/api/externalRegistryClient.js`, with explicit `pending_external`, `matched`/`no_match`, and `provider_unavailable` + retry handling |
| **Testing (Vitest/Jest-compatible + React Testing Library — Unit, UI, Integration)** | 8 test files (43 tests) across `shared/`, `entities/`, `features/` | **Unit**: `httpClient.test.js`, `workspace.test.js`, `downloadVerificationPDF.test.js`, `adapter.test.jsx` · **UI**: `primitives.test.jsx`, `adapter.test.jsx` · **Integration**: `SearchScreen.test.jsx`, `VerificationDashboard.test.jsx`, `workspace.test.jsx` |
| **Performance optimization & re-render control** | `App.jsx`, `vite.config.js`, `SupplierCard.jsx`, `ClaimRow.jsx`, `TrustBand.jsx`, `UserRoleContext.jsx`, `WorkspaceContext.jsx` | `React.lazy` + `Suspense`, dynamic `import()` PDF, Vite `manualChunks`, `React.memo`, `useMemo`, `useCallback`, route/data prefetching, Promise deduplication |
| **Best practices & Environment config** | `.env.example`, `src/shared/config/env.js`, `src/entities/supplier/model/adapter.js` | `import.meta.env.VITE_*` config, feature-sliced downward-only imports, server-supplied trust scores (no client math), no boolean verification flags, shareable URL state |
| **Tested dashboard component set** | `src/features/verification-dashboard/ui/` (`VerificationDashboard.jsx`, `TrustScoreCard.jsx`, `VerificationStepper.jsx`, `ExternalRegistryPanel.jsx`, `ReviewQueueTable.jsx`) | Modular 5-component verifier dashboard verified by `VerificationDashboard.test.jsx` (RBAC, URL tabs, live GLEIF API states, review modal, attestation approval) |

---

## 3. Data & Replacement Seam

All fixture reads go through `src/shared/api/supplierRepository.js` (`search`, `searchPage`, `getById`, `getVerificationQueue`, `getVerificationTask`, `prefetch`) and map wire JSON (`public/data/*.json`) to stable domain shapes via `src/entities/supplier/model/adapter.js`. Supplier workspace writes (`getWorkspaceDraft`, `saveWorkspaceDraft`, `resetWorkspaceDraft`, `uploadEvidence`, `submitWorkspace`) delegate to `src/shared/api/workspaceRepository.js` using `localStorage` with `AbortSignal`, revision coalescing, and idempotency keys. Swapping fixtures for a live REST backend touches **only** `supplierRepository.js` and `workspaceRepository.js`.

---

## 4. Design System Summary

- **Palette (`tailwind.config.js`)**: Cream canvas (`#fffaf0`), card surface (`#f5f0e0`), near-black ink (`#0a0a0a`), and saturated accents — `brand-teal` (`#1a3a3a`, verified/audited), `brand-mint` (`#a4d4c5`), `brand-ochre` (`#e8b94a`, basic/in-review), `brand-coral` (`#ff6b5a`), `brand-pink` (`#ff4d8b`), `brand-lavender` (`#b8a4ed`), `brand-peach` (`#ffb084`), `error` (`#ba1a1a`).
- **Typography**: **Rubik** for display headlines; **Inter** for UI, tables, and claim ledgers.
- **Trust UI contract**: Always render state + method + recency via `TrustBand`, `TrustPanel`, and `ClaimRow` — never colour alone and never a bare boolean tick.

---

## 5. Running & Verifying Locally

```powershell
npm install
npm test        # Runs all 8 Vitest + React Testing Library suites (43 tests)
npm run build   # Builds optimized, code-split production bundle into dist/
npm run dev     # Starts local Vite dev server at http://localhost:5173
```
