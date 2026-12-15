# Supify — CLI Backend Architecture

## 1. CLI Lifecycle & Role Flow

```mermaid
flowchart TD
    BOOT["Startup: loadUsers, loadStartupDataWithJdbc, ExpiryThread.start"]
    AUTH["Auth Gate: Login, Create Account, Exit"]
    BUYER["BUYER: List, Search & Sort, Inspect, Compare 1v1"]
    SUP_NEW["SUPPLIER New: Create Profile and Link 1:1"]
    SUP_OWN["SUPPLIER Linked: Profile, Update & Submit Claim, Renew, History & Timers, Delete"]
    VERIFIER["VERIFIER: Review Queue, Filter, Trust Summary, Files & Monitor"]
    EXIT["Shutdown: saveCsv if offline and stop ExpiryThread"]

    BOOT --> AUTH
    AUTH -->|Buyer| BUYER
    AUTH -->|Supplier new| SUP_NEW
    SUP_NEW -->|Profile linked| SUP_OWN
    AUTH -->|Supplier linked| SUP_OWN
    AUTH -->|Verifier| VERIFIER
    BUYER -->|Logout| AUTH
    SUP_OWN -->|Logout| AUTH
    VERIFIER -->|Logout| AUTH
    BUYER -->|Exit| EXIT
    SUP_OWN -->|Exit| EXIT
    VERIFIER -->|Exit| EXIT
```

- **Authority Split:** Self-signup restricted to Buyer & Supplier; Verifier pre-provisioned.
- **1:1 Ownership:** Each Supplier login manages only its linked supplier profile.
- **Scoped Hints:** Buyers see expiry hints only when searching, inspecting, or comparing 1v1.

---

## 2. 4-Package Architecture (14 Classes)

```mermaid
flowchart TD
    APP["app (1): Main"]
    SVC["service (3): SupifyPlatform · ExpiryThread · SupifyException"]
    DAO["dao (2): DbHelper · FileHelper"]
    MODEL["model (8): Supplier · Claim · Evidence · VerificationCheck · Attestation · User · Enums"]
    DB[("MySQL 8.0 - 5 Tables")]
    FS[("Local Storage - CSV, Audit Log, Proofs")]

    APP --> SVC
    SVC --> DAO
    SVC --> MODEL
    DAO --> DB
    DAO --> FS
```

- **`com.supify.app` (1) — CLI Entry Layer:** `Main` drives startup initialization, login/signup gating, role-scoped menus, and graceful shutdown.
- **`com.supify.service` (3) — Domain & Concurrency Layer:** `SupifyPlatform` runs synchronized CRUD, search, verification, and trust calculation; `ExpiryThread` polls every `4s` as a daemon monitor; `SupifyException` enforces checked validation guards.
- **`com.supify.dao` (2) — Dual Persistence Layer:** `DbHelper` handles MySQL 8.0 JDBC reads and atomic multi-table transactions; `FileHelper` manages CSV fallback/user accounts, append-only `audit.log`, and binary proof copies.
- **`com.supify.model` (8) — Spine Entities & Enums:** `Supplier`, `Claim`, `Evidence`, immutable `VerificationCheck`, and `Attestation` form the 4-layer spine; `User` binds logins 1:1 to suppliers; `TrustBand` and `VerificationMethod` define weighted trust rules.

---

## 3. Verification Spine & Trust Standing

```mermaid
flowchart LR
    C["1. Claim"] --> E["2. Evidence"]
    E --> VC["3. VerificationCheck"]
    VC -->|PASS| A["4. Attestation - 30d TTL"]
    A -->|Past validUntil| D["EXPIRED - Recalculate Trust"]
```

| Band | Requirement | Score |
| :--- | :--- | :--- |
| `UNVERIFIED` | Missing active `IDENTITY` | `<= 0.30` |
| `BASIC` | `IDENTITY` only (missing `LEGAL`) | `<= 0.65` |
| `VERIFIED` | Active `IDENTITY` + `LEGAL` | `< 0.85` (or no audit) |
| `AUDITED` | `IDENTITY` + `LEGAL` + Audit / Site Visit | `>= 0.85` |
