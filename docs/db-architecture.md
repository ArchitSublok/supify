# Supify — Database Architecture & SQL/DBMS Quick Read

> **30-Second TL;DR:** Supify uses a **dual-database design**. Its primary relational DBMS is **MySQL 8.0** (`db/schema/01_supify_schema.sql`, `db/seeds/01_canonical_suppliers.sql`, `db/setup_mysql.bat`) with **5 normalized tables** mapping **1:1** to the Java CLI models via JDBC (`backend/src/com/supify/dao/DbHelper.java`). A companion **Supabase PostgreSQL** 4-table schema (`db/supabase/01_supabase_schema.sql`) with PL/pgSQL triggers and Row-Level Security (RLS) backs the React frontend. Neither schema uses a boolean `is_verified` flag—every trust standing traces back to claims, evidence, checks, and time-bounded attestations.

---

## 1. MySQL 8.0 5-Table Relational Architecture

### Entity-Relationship Diagram

```mermaid
erDiagram
    supplier ||--o{ claim : "submits (ON DELETE CASCADE)"
    claim ||--o{ evidence : "substantiated by (ON DELETE CASCADE)"
    claim ||--o{ verification_check : "audited by (ON DELETE CASCADE)"
    claim ||--o{ attestation : "attested by (ON DELETE CASCADE)"
    verification_check ||--o{ attestation : "authorizes (ON DELETE RESTRICT)"

    supplier {
        VARCHAR_36 id PK
        VARCHAR_255 name
        VARCHAR_100 city
        VARCHAR_150 category
        INT capacity_per_month
        INT moq
        VARCHAR_80 lead_time
        VARCHAR_32 trust_band
        DOUBLE trust_score
        TIMESTAMP created_at
    }

    claim {
        VARCHAR_36 id PK
        VARCHAR_36 supplier_id FK
        VARCHAR_100 claim_type_key
        VARCHAR_255 label
        VARCHAR_40 pillar
        VARCHAR_500 asserted_value
        VARCHAR_32 status
        TIMESTAMP created_at
    }

    evidence {
        VARCHAR_36 id PK
        VARCHAR_36 claim_id FK
        VARCHAR_255 title
        VARCHAR_40 kind
        VARCHAR_500 storage_ref
        TIMESTAMP created_at
    }

    verification_check {
        VARCHAR_36 id PK
        VARCHAR_36 claim_id FK
        VARCHAR_40 method
        VARCHAR_40 outcome
        VARCHAR_150 performed_by
        TEXT rationale
        TIMESTAMP performed_at
    }

    attestation {
        VARCHAR_36 id PK
        VARCHAR_36 claim_id FK
        VARCHAR_36 source_check_id FK
        VARCHAR_40 method
        TIMESTAMP verified_at
        TIMESTAMP valid_until
        VARCHAR_32 state
        VARCHAR_150 issued_by
    }
```

### 1:1 Table-to-Java Mapping & Canonical Seed (49 Rows)

| # | MySQL Table | Java Model (`com.supify.model`) | Spine Layer | Seeded Rows (`01_canonical_suppliers.sql`) | Key Integrity Rules |
| :-: | :--- | :--- | :--- | :--- | :--- |
| 1 | `supplier` | `Supplier.java` | Root Entity | **5** (`SUP-1`..`SUP-5`) | PK `id`; derived `trust_band` (`UNVERIFIED`..`AUDITED`) & `trust_score` (`0.00`..`1.00`) |
| 2 | `claim` | `Claim.java` | Layer 1: Assertion | **12** (`CLM-1`..`CLM-12`: 10 `VERIFIED`, 2 `SUBMITTED`) | FK `supplier_id` -> `supplier(id)` `ON DELETE CASCADE` |
| 3 | `evidence` | `Evidence.java` | Layer 2: Proof | **12** (`EVD-1`..`EVD-12`) | FK `claim_id` -> `claim(id)` `ON DELETE CASCADE` |
| 4 | `verification_check` | `VerificationCheck.java` | Layer 3: Audit | **10** (`CHK-1`..`CHK-10`, all `PASS`) | FK `claim_id` -> `claim(id)` `ON DELETE CASCADE`; immutable verifier record |
| 5 | `attestation` | `Attestation.java` | Layer 4: Badge | **10** (`ATT-1`..`ATT-10`, all `ACTIVE`; `ATT-4` has 35s TTL) | FK `claim_id` `CASCADE`; FK `source_check_id` `ON DELETE RESTRICT` |

### Why `ON DELETE RESTRICT` on `attestation.source_check_id` Matters

- You **cannot** silently delete a `verification_check` while an `attestation` still points to it—this preserves the audit chain so no trust badge can exist without its authorizing check.
- When deleting a supplier in JDBC, `DbHelper.deleteSupplier()` runs an explicit **ACID transaction** that first executes `DELETE FROM attestation WHERE claim_id IN (SELECT id FROM claim WHERE supplier_id=?)` and then `DELETE FROM supplier WHERE id=?` (which cascades to `claim`, `evidence`, and `verification_check`).

---

## 2. Normalization Analysis (1NF / 2NF / 3NF)

- **1NF (Atomic Values):** Every column in all 5 MySQL tables holds scalar, indivisible values with no repeating groups or comma-delimited lists.
- **2NF (No Partial Dependencies):** Every table uses a single-column surrogate primary key (`id VARCHAR(36)`), so no non-key attribute can depend on only part of a key.
- **3NF & 3 Intentional Controlled Denormalizations:**
  1. `supplier.trust_band` & `supplier.trust_score` — cached server-derived trust standing so buyer search/sort queries don't recompute 5-table joins on every catalog read.
  2. Inline `claim_type_key`/`label`/`pillar` on `claim` and `city`/`category` on `supplier` — avoids over-fragmented lookup tables in a compact 5-table academic/CLI schema.
  3. `attestation.claim_id` & `attestation.method` alongside `source_check_id` — enables direct claim-to-attestation lookups and cascading claim cleanup without joining through `verification_check`.
- **Companion PostgreSQL Contrast:** `db/supabase/01_supabase_schema.sql` intentionally denormalizes `trust` and `claims` into `JSONB` columns on `public.suppliers` for fast single-query SPA reads, while enforcing server-side integrity via PL/pgSQL triggers and RLS.

---

## 3. JDBC Persistence & ACID Transaction Flow

```mermaid
flowchart TD
    START["CLI Startup: loadStartupDataWithJdbc()"] --> CONN{"DbHelper.getConnection()"}
    CONN -->|MySQL Online| LOAD["Single Connection Bulk Read (5 tables)"]
    LOAD --> MEM["In-Memory SupifyPlatform (dbEnabled = true)"]
    CONN -->|SQLException / Offline| FALLBACK["loadStartupData(csvFile) (dbEnabled = false)"]
    FALLBACK --> CSV["CSV & Local File I/O Mode"]

    MEM --> WRITES["Write-Through Operations"]
    WRITES --> TX1["deleteSupplier: TX (delete attestation -> delete supplier)"]
    WRITES --> TX2["saveClaimWithEvidence: TX (insert claim -> insert evidence)"]
    WRITES --> TX3["saveVerification: TX (insert check -> insert attestation -> update claim)"]
    WRITES --> TX4["expireAttestation: TX (update attestation -> update claim)"]
    TX1 & TX2 & TX3 & TX4 --> COMMIT["commit() on success / rollback() on SQLException"]
```

- **Connection Configuration (`DbHelper.java`):** Reads environment variables with safe defaults:
  - `SUPIFY_DB_URL` -> `jdbc:mysql://localhost:3306/supify`
  - `SUPIFY_DB_USER` -> `root`
  - `SUPIFY_DB_PASSWORD` -> `""`
- **All SQL writes use `PreparedStatement` (`?` placeholders)** inside `DbHelper.exec(Connection, String, Object...)`, preventing SQL injection.

---

## 4. SQL & DBMS Concept-to-Code Mapping

| DBMS / SQL Concept | How It Is Used in Supify | Exact File / Location |
| :--- | :--- | :--- |
| **DDL (`CREATE DATABASE`, `CREATE TABLE`, `DEFAULT`, `NOT NULL`, `TIMESTAMP`)** | Defines `supify` DB and 5 tables with defaults (`'SUBMITTED'`, `'ACTIVE'`, `CURRENT_TIMESTAMP`) | `db/schema/01_supify_schema.sql` (L3–L69) |
| **Primary & Foreign Keys** | Surrogate `VARCHAR(36)` PKs on all 5 tables; 5 FK constraints forming the 4-layer spine | `db/schema/01_supify_schema.sql` (L31, L42, L54, L67–L68) |
| **Referential Integrity (`CASCADE` vs `RESTRICT`)** | `ON DELETE CASCADE` for child cleanup; `ON DELETE RESTRICT` on `attestation.source_check_id` to protect audit trail | `db/schema/01_supify_schema.sql` (L67–L68), `DbHelper.java` (L133–L147) |
| **DML (`INSERT`, `UPDATE`, `DELETE` + Subquery)** | 49-row multi-row seed inserts; parameterized CRUD writes; `DELETE ... WHERE claim_id IN (SELECT ...)` | `db/seeds/01_canonical_suppliers.sql`, `DbHelper.java` (L110–L204) |
| **`INNER JOIN` & `LEFT JOIN` (Multi-Table Traversal)** | 5-table verification spine audit query retaining `SUBMITTED` claims with `NULL` checks/attestations | `db/README.md` (L53–L60), `practigen_dbms_context.json` (`UC-01`) |
| **Anti-Join (`LEFT JOIN ... WHERE IS NULL`) & `GROUP BY`** | Pending verifier queue finding `SUBMITTED` claims with no `verification_check` and counting evidence | `practigen_dbms_context.json` (`UC-03`) |
| **Aggregates (`COUNT(DISTINCT)`, `AVG`, `ROUND`, `HAVING`, `CASE`)** | Supplier pillar coverage and weighted verification method summary | `practigen_dbms_context.json` (`UC-04`) |
| **Temporal Functions (`NOW()`, `DATE_ADD`, `INTERVAL`, `TIMESTAMPDIFF`)** | 180-day attestation TTLs + 35-second demo TTL on `ATT-4`; expiry countdown queries | `db/seeds/01_canonical_suppliers.sql` (L63–L72), `practigen_dbms_context.json` (`UC-05`) |
| **ACID Transactions (`setAutoCommit(false)`, `commit`, `rollback`)** | Atomic multi-table writes for supplier deletion, claim+evidence, verification+attestation, and expiry | `backend/src/com/supify/dao/DbHelper.java` (L133–L204) |
| **Prepared Statements & Type Mapping** | `PreparedStatement` + `ResultSet` + `Timestamp.valueOf()` / `toLocalDateTime()` | `backend/src/com/supify/dao/DbHelper.java` (L34–L106, L206–L213) |
| **B-Tree Indexes & `CHECK` Constraints (PostgreSQL)** | 5 FK indexes (`suppliers_owner_id_idx`, etc.) and domain `CHECK` constraints on `role`, `state`, `decision` | `db/supabase/01_supabase_schema.sql` (L13, L46, L61, L68–L72) |
| **PL/pgSQL Triggers (`BEFORE` / `AFTER`, `SECURITY DEFINER`)** | `handle_new_user`, `guard_supplier_trust` (blocks client trust forgery), `apply_verification_decision` (server-side `jsonb_set` trust update) | `db/supabase/01_supabase_schema.sql` (L75–L210) |
| **Column-Level `GRANT` & Row-Level Security (RLS)** | `grant select, update (full_name) on public.profiles` prevents role self-promotion; RLS restricts inserts/updates by `auth.uid()` and verifier role | `db/supabase/01_supabase_schema.sql` (L213–L292) |

---

## 5. Key Reference SQL Queries

### Full 5-Table Verification Spine Join (`UC-01`)
```sql
SELECT s.name AS supplier, c.label AS claim, c.status,
       e.title AS evidence, vc.method, vc.outcome,
       a.state AS attestation_state, a.valid_until
FROM supplier s
JOIN claim c ON c.supplier_id = s.id
LEFT JOIN evidence e ON e.claim_id = c.id
LEFT JOIN verification_check vc ON vc.claim_id = c.id
LEFT JOIN attestation a ON a.claim_id = c.id
ORDER BY s.id, c.id;
```

### Pending Verifier Queue Anti-Join (`UC-03`)
```sql
SELECT c.id AS claim_id, s.name AS supplier_name, c.pillar, c.label,
       COUNT(e.id) AS evidence_count
FROM claim c
JOIN supplier s ON s.id = c.supplier_id
LEFT JOIN evidence e ON e.claim_id = c.id
LEFT JOIN verification_check vc ON vc.claim_id = c.id
WHERE c.status = 'SUBMITTED' AND vc.id IS NULL
GROUP BY c.id, s.name, c.pillar, c.label
ORDER BY c.created_at ASC;
```

### Attestation Expiry Monitor (`UC-05`)
```sql
SELECT a.id, s.name, c.label, a.valid_until,
       TIMESTAMPDIFF(SECOND, NOW(), a.valid_until) AS seconds_remaining
FROM attestation a
JOIN claim c ON c.id = a.claim_id
JOIN supplier s ON s.id = c.supplier_id
WHERE a.state = 'ACTIVE'
ORDER BY a.valid_until ASC;
```

---

## 6. 60-Second Viva Quick-Read

- **Why 5 tables instead of a single `is_verified` boolean?** A boolean hides *what* was checked, *how* it was checked, *who* checked it, and *when* it expires. Separating `claim -> evidence -> verification_check -> attestation` makes trust auditable and time-bounded.
- **Why `ON DELETE RESTRICT` on `source_check_id`?** Prevents deleting a `verification_check` while an `attestation` still cites it, enforcing audit-trail integrity.
- **How are multi-table writes kept consistent in Java?** Every multi-table write in `DbHelper` disables auto-commit (`c.setAutoCommit(false)`), runs all statements on one `Connection`, calls `c.commit()`, and executes `c.rollback()` in `catch (SQLException)`.
- **What happens if MySQL is not running?** `SupifyPlatform.loadStartupDataWithJdbc()` catches `SQLException`, sets `dbEnabled = false`, and falls back seamlessly to `data/suppliers.csv` and in-memory seed data.
- **How does the companion Supabase schema prevent fake trust scores?** `guard_supplier_trust()` (`BEFORE INSERT/UPDATE` trigger) rejects direct client edits to `suppliers.trust`, and `apply_verification_decision()` updates `trust` only when a verified `verifier` profile inserts into `verification_decisions`.
