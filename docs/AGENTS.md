# AGENTS.md

Working agreement for this repository. Read this first, every session.

---

## What this is

A **supplier discovery and verification platform**. Buyers find suppliers; suppliers prove they are
what they claim; trained verifiers turn submitted evidence into time-bounded attestations.

The product exists to solve one problem: *a buyer cannot cheaply observe whether a supplier is what
they claim to be.* Every feature must reduce either the cost of **finding** a supplier or the cost of
**trusting** one. Anything else is cut. This is called the **Asymmetry Razor** and it is the
scope-control test for the whole project.

---

## Document map

| Document | Contains | Read when |
| --- | --- | --- |
| `docs/AGENTS.md` (this) | Working rules, invariants, conventions | Always |
| `docs/frontend-architecture.md` | React frontend layers, state, data contract, design tokens, performance & syllabus topic map | Before writing or reviewing frontend code |
| `docs/system-architecture.md` | Domain & trust model, Java 13-file backend UML/lifecycle, MySQL 8.0 5-table ER schema & seeds | Before any domain, backend, or SQL decision |
| `backend/README.md` | Java CLI setup, Windows batch runners (`run.bat`/`test.bat`), package layout & CLI flows | Compiling, running, or testing `backend/` |
| `db/README.md` | MySQL 5-table schema, sample seeds, `setup_mysql.bat`, and verification queries | Initializing or administering MySQL in `db/` |

**Do not duplicate content between these.** If a rule needs to change, change it in one place and
link. Drift between documents is worse than a missing document.

---

## Current status

| | State |
| --- | --- |
| Domain & trust model | Settled — `docs/system-architecture.md` §1 |
| **Frontend** | **Implemented:** Vite + React 19 + React Router 6 + Tailwind CSS + Zustand, route-level `React.lazy` code splitting, debounced URL search, pagination & infinite scroll, live GLEIF/REST Countries third-party APIs, accessible UI primitives, persistent CRUD, and 43 Vitest/RTL tests. Keep decoupled from `backend/`. |
| **Backend** | **Implemented:** Pure Java in `backend/src/com/supify/` (13 `.java` files across 4 packages: `model`, `dao`, `service`, `app`) — `Main`, `TestApp`, 4-layer verification spine, synchronized `SupifyPlatform`, `ExpiryThread` daemon, `FileHelper`, checked `SupifyException`, and `run.bat`/`test.bat`. |
| **Database** | **Implemented (5-table schema):** MySQL 8.0 schema (`db/schema/01_supify_schema.sql`: `supplier`, `claim`, `evidence`, `verification_check`, `attestation`), seed data (`db/seeds/01_canonical_suppliers.sql`), and `setup_mysql.bat` in `db/`. |

---

## Non-negotiable invariants

### On trust and verification

1. **Never add a boolean verification flag.** No `isVerified`, `hasGST`, `isTrusted`. Verification
   state is always `{ method, verifiedAt, validUntil, attestor, evidence }`.
2. **Never compute a trust score on the client.** The server computes; the client renders.
3. **Never render trust without its method and date.** Always the triple: state, method, recency.
4. **Never render an empty or unknown state as neutral.** Unknown is an explicit, designed state.
5. **Never convey trust by colour alone.** Always text + icon + colour.
6. **Never let a supplier-facing code path write to attestation or verification state.** The supplier
   asserts; the platform attests.

### On structure

7. **Never hardcode a claim type.** No `switch (claimType)` anywhere. Claim types are data.
8. **Never import across features.** Dependencies point downward only: `app → features → entities → shared`.
9. **Never render trust outside the entity components.** `TrustBand`, `TrustPanel`, `ClaimRow` live
   in `entities/` and are the *only* way trust is displayed.
10. **Never consume wire shapes directly in the UI.** The API boundary (`adapter.js`) maps wire → domain types.

### On state

11. **Anything shareable belongs in the URL.** Search queries, filters, sort, pagination, active tab,
    selected claim, comparison set.
12. **Never lose a supplier's work.** Onboarding persists per-step, locally and immediately.

---

## Layer structure

```
  app        shell, routing, providers, role-based composition, cross-feature wiring
   ↓
  features   landing · discovery · supplier-onboarding · supplier-profile · verification-dashboard · verification-review · comparison
   ↓
  entities   supplier · claim · trust · user
   ↓
  shared     ui primitives · api client · hooks · config
```

**"Where does this go?"**
- Used by more than one feature, knows nothing about the domain → `shared/`
- Used by more than one feature, *does* know about the domain → `entities/<thing>`
- Used by exactly one feature → `features/<that-feature>`
- Wires two features together → `app/`

---

## State: where things live

| Kind | Examples | Home |
| --- | --- | --- |
| Server | supplier records, queues | repository cache with explicit staleness |
| **URL** | query, filters, sort, page, tab, selected claim, comparison set | **the URL** — invariant 11 |
| Session | shortlist, persisted checklist, wizard drafts | client store + `localStorage` |
| Ephemeral | modal open, hover, focus, disclosure | component-local |
| Form | draft values, validation, dirty state | form scope, autosaved on long flows |

---

## Definition of done

- [ ] Render states covered: idle, loading (skeleton), empty, partial, error (+ retry), stale, **pending-external**
- [ ] Renders cleanly against adversarial fixtures (expired attestation, revoked claim, applied gate, 90-char legal name, 11 evidence items)
- [ ] Trust rendered exclusively through entity components (`TrustBand`, `TrustPanel`, `ClaimRow`)
- [ ] Shareable state lives in the URL and survives reload and back-navigation
- [ ] Fully keyboard operable; no information conveyed by colour alone
- [ ] No cross-feature imports; no layout shift on content arrival

---

## Naming & working style

| Thing | Convention | Example |
| --- | --- | --- |
| Domain types | `PascalCase`, singular | `Claim`, `Attestation` |
| Components | `PascalCase`, named for what they *are* | `TrustBand`, `ClaimRow` |
| Hooks | `use` + noun phrase | `useDebounce`, `useInfiniteScroll` |
| Booleans | `is` / `has` / `can` — **never for verification state** | `isOpen`, `hasMore` |
| Route params | `kebab-case` | `/suppliers/:supplierId` |

- Terminology is load-bearing: *claim*, *evidence*, *check*, *attestation*, *method*, *pillar*, *band*, *gate* have exact meanings.
- Prefer deleting to adding. Explainability outranks elegance everywhere.
