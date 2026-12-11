# Supify — System, Backend & Database Architecture

Unified specification for the **domain & trust model**, the **13-file pure-Java backend CLI** (`backend/`), and the **MySQL 8.0 5-table relational schema** (`db/`).

---

## 1. Domain & Trust Model

**Core Problem & Asymmetry Razor:** A buyer cannot cheaply observe whether a supplier is what they claim to be. Every feature must reduce either the cost of **finding** a supplier or the cost of **trusting** one.

### Four-Layer Verification Spine
1. **Claim** — A structured assertion made by a supplier (e.g., GSTIN, ISO 9001, capacity).
2. **Evidence** — Concrete artifacts attached to a claim (documents, registry responses, audit reports, photos).
3. **VerificationCheck** — An immutable `PASS`/`FAIL` audit record produced by a verifier or external registry using a specific `VerificationMethod`.
4. **Attestation** — A time-bounded (`verifiedAt` → `validUntil`) trust statement issued only on a passing check; automatically transitions to `EXPIRED` when `validUntil` passes or `REVOKED` on adverse finding.

### Core Trust Axioms
- **Decomposability**: Trust is broken down by claim, method, recency, and pillar — never an opaque boolean.
- **Method Ladder**: `SELF_DECLARED (0.25)` → `DOCUMENT_REVIEW (0.60)` → `THIRD_PARTY_API (0.85)` → `HUMAN_AUDIT (0.95)` → `SITE_VISIT (1.00)`.
- **Time Decay**: Every attestation expires; expired/revoked claims are rendered explicitly and immediately lower trust standing.
- **Authority Split**: Suppliers assert claims and attach evidence; only verifiers/platform issue checks and attestations.

---

## 2. Java Backend Architecture (`backend/src/com/supify/`)

13 pure-Java classes across **4 packages** (`model`, `dao`, `service`, `app`) — zero external JARs required.

```mermaid
flowchart TD
    APP["com.supify.app<br/>Main · TestApp"]
    SVC["com.supify.service<br/>SupifyPlatform · ExpiryThread · SupifyException"]
    DAO["com.supify.dao<br/>FileHelper (Character &amp; Byte Streams)"]
    MODEL["com.supify.model<br/>Supplier · Claim · Evidence · VerificationCheck<br/>Attestation · TrustBand · VerificationMethod"]
    FS[("Persistent File Storage (backend/data/)<br/>suppliers.csv · proofs/* · audit.log")]

    APP --> SVC
    APP --> DAO
    APP --> MODEL
    SVC --> DAO
    SVC --> MODEL
    DAO --> MODEL
    DAO --> FS
```

| Package | Classes (13 Total) | Responsibility |
| :--- | :--- | :--- |
| `com.supify.model` | `TrustBand`, `VerificationMethod`, `Supplier`, `Claim`, `Evidence`, `VerificationCheck`, `Attestation` | 4-layer verification spine entities & weighted enums |
| `com.supify.dao` | `FileHelper` | Buffered CSV persistence (`suppliers.csv`), binary proof copy (`data/proofs/`), & append-only `audit.log` |
| `com.supify.service` | `SupifyException`, `SupifyPlatform`, `ExpiryThread` | Checked validation exception, shared `synchronized` platform (CRUD, CSV startup/reset, lambda `Comparator` search, trust rules), background daemon |
| `com.supify.app` | `Main`, `TestApp` | Interactive 4-role CLI menus (`Buyer`, `Supplier`, `Verifier`, `Files & Monitor`) and 7-check automated suite |

### UML Class Diagram

![Supify Pure-Java UML Class Diagram](../albums/diagrams/supify_uml_class_diagram.png)

```mermaid
classDiagram
    direction TB
    class TrustBand {
        <<enumeration>>
        UNVERIFIED(0)
        BASIC(1)
        VERIFIED(2)
        AUDITED(3)
        +getLevel() int
    }
    class VerificationMethod {
        <<enumeration>>
        SELF_DECLARED(0.25)
        DOCUMENT_REVIEW(0.60)
        THIRD_PARTY_API(0.85)
        HUMAN_AUDIT(0.95)
        SITE_VISIT(1.00)
        +getScore() double
    }
    class Supplier {
        -final String id
        -String name, city, category, leadTime
        -int capacityPerMonth, moq
        -TrustBand trustBand
        -double trustScore
    }
    class Claim {
        -final String id, supplierId, claimTypeKey, label, pillar, value
        -String status
    }
    class Evidence {
        -final String id, claimId, title, docType, filePath
    }
    class VerificationCheck {
        <<final / immutable>>
        -final String id, claimId, outcome, verifierName, note
        -final VerificationMethod method
        -final LocalDateTime checkedAt
    }
    class Attestation {
        -final String id, claimId, checkId
        -final VerificationMethod method
        -final LocalDateTime verifiedAt, validUntil
        -String state
        +expireIfNeeded() boolean
        +revoke() void
    }
    class SupifyPlatform {
        +loadStartupData(File) String
        +addSupplier(...) Supplier
        +updateSupplier(...) Supplier
        +deleteSupplier(String) boolean
        +search(String, TrustBand, String) List~Supplier~
        +submitClaim(...) Claim
        +verifyClaim(...) VerificationCheck
        +recalculateTrust(String) void
        +checkExpiredAttestations() void
    }
    class ExpiryThread {
        -volatile boolean running
        +run() void
        +stopMonitor() void
    }
    class FileHelper {
        +exportToCsv(File, List~Supplier~)$ void
        +importFromCsv(File)$ List~Supplier~
        +copyProofFile(File, File)$ File
        +appendAuditLog(File, String)$ void
    }

    Supplier --> TrustBand
    VerificationCheck --> VerificationMethod
    Attestation --> VerificationMethod
    Supplier "1" o-- "0..*" Claim
    Claim "1" o-- "0..*" Evidence
    Claim "1" o-- "0..*" VerificationCheck
    VerificationCheck "1" --> "0..1" Attestation
    Thread <|-- ExpiryThread
    ExpiryThread --> SupifyPlatform : polls every 4s
    SupifyPlatform ..> FileHelper
```

### Lifecycle, Concurrency, I/O & Trust Capping
- **Synchronization:** All `SupifyPlatform` mutators and snapshots are `synchronized` so `main` and daemon `ExpiryThread` (`setDaemon(true)`, `volatile boolean running`, `interrupt()` wake-up) never race.
- **Dual-Stream I/O (`FileHelper`):** Character streams (`BufferedReader`/`BufferedWriter`) for `data/suppliers.csv` and append-mode `data/audit.log`; byte streams (`FileInputStream`/`FileOutputStream`, `byte[4096]`) for binary proof files in `data/proofs/`.
- **Trust Capping (`recalculateTrust`):** Only `ACTIVE` attestations contribute to `avgScore = min(1.0, sum(method.getScore()) / max(3, activeCount))`:
  - Missing active `IDENTITY` → `UNVERIFIED` (capped `<= 0.30`)
  - Active `IDENTITY`, missing `LEGAL` → `BASIC` (capped `<= 0.65`)
  - Active `IDENTITY` + `LEGAL` + `HUMAN_AUDIT`/`SITE_VISIT` + `avgScore >= 0.85` → `AUDITED`
  - Active `IDENTITY` + `LEGAL` otherwise → `VERIFIED`

---

## 3. MySQL 8.0 Database Architecture (`db/`)

5 tables in [`db/schema/01_supify_schema.sql`](../db/schema/01_supify_schema.sql) matching the 5 Java model classes 1:1 (`supplier`, `claim`, `evidence`, `verification_check`, `attestation`).

![Supify MySQL 8.0 ER Diagram](../albums/diagrams/supify_er_diagram.png)

```mermaid
erDiagram
    supplier ||--o{ claim : "submits (CASCADE)"
    claim ||--o{ evidence : "backed by (CASCADE)"
    claim ||--o{ verification_check : "audited by (CASCADE)"
    claim ||--o{ attestation : "attested by (CASCADE)"
    verification_check ||--o{ attestation : "issues on PASS (RESTRICT)"

    supplier {
        varchar_36 id PK
        varchar_255 name
        varchar_100 city
        varchar_150 category
        int capacity_per_month
        int moq
        varchar_80 lead_time
        varchar_32 trust_band
        double trust_score
    }
    claim {
        varchar_36 id PK
        varchar_36 supplier_id FK
        varchar_100 claim_type_key
        varchar_255 label
        varchar_40 pillar
        varchar_500 asserted_value
        varchar_32 status
    }
    evidence {
        varchar_36 id PK
        varchar_36 claim_id FK
        varchar_255 title
        varchar_40 kind
        varchar_500 storage_ref
    }
    verification_check {
        varchar_36 id PK
        varchar_36 claim_id FK
        varchar_40 method
        varchar_40 outcome
        varchar_150 performed_by
        text rationale
    }
    attestation {
        varchar_36 id PK
        varchar_36 claim_id FK
        varchar_36 source_check_id FK
        varchar_40 method
        timestamp verified_at
        timestamp valid_until
        varchar_32 state
        varchar_150 issued_by
    }
```

- **Integrity:** No boolean `is_verified` column; cascading deletes from `supplier → claim → evidence/check/attestation`, and `ON DELETE RESTRICT` on `attestation.source_check_id`.
- **Canonical Seed (`db/seeds/01_canonical_suppliers.sql`):** 49 rows total — `5` suppliers (`SUP-1`..`SUP-5`), `12` claims, `12` evidence rows, `10` checks, and `10` attestations initialized via `db\setup_mysql.bat`.

![Live MySQL 8.0 Entries](../albums/database/db_live_mysql_entries.png)
