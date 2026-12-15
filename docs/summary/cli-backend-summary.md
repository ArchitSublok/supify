# Supify — CLI Backend Summary & Java Concept Mapping

Companion reference to [CLI Backend Architecture](../cli-backend-architecture.md) containing exact execution paths, the 14-class inventory, Java concept mappings, and presentation speaking notes.

---

## 1. Exact Boot Sequence & Role Menu Paths (`Main.java`)

### Startup & Shutdown Lifecycle
1. `Main.main()` creates one shared `SupifyPlatform` instance.
2. `platform.loadUsers(data/users.csv)` restores persisted accounts and their 1:1 `supplierId` links alongside the seeded accounts.
3. `platform.loadStartupDataWithJdbc(data/suppliers.csv)` attempts a single-connection bulk read of all 5 MySQL tables via `DbHelper` (`1s` login timeout). If MySQL is unreachable, it sets `dbEnabled = false` and falls back to `data/suppliers.csv` (or seeds 5 canonical suppliers on first run).
4. `ExpiryThread monitor = new ExpiryThread(platform); monitor.start();` starts the daemon thread polling `checkExpiredAttestations()` every `4000 ms`.
5. On exit, `finally { monitor.stopMonitor(); }` sets `volatile running = false` and calls `interrupt()` to wake the thread immediately, and `saveCsv(platform)` flushes local CSV in offline mode.

### Role Menus
- **Buyer Path (`BUYER MENU [0-4]`):**
  - `[1] List All Suppliers` — catalog sorted by `trustScore` descending.
  - `[2] Search & Sort Suppliers` — filters by keyword/city/category and sorts by `Score`, `Capacity`, or `Name`, followed by contextual `[HINT]` notices for matched suppliers with expired attestations.
  - `[3] Inspect Supplier & Claims` — commercial specs, contextual `[HINT]` notices, and full 4-layer spine (`Claim -> Evidence -> VerificationCheck -> Attestation`).
  - `[4] Compare Two Suppliers` — side-by-side 1v1 comparison with contextual `[HINT]` notices scoped strictly to the two compared suppliers.
- **Supplier Path (`SUPPLIER MENU` — 1:1 Ownership via `User.supplierId`):**
  - **Unlinked account (`[0-1]`):** `[1] Create My Supplier Profile` (binds `User.supplierId` and saves `data/users.csv`) and `[0] Back`.
  - **Linked account (`[0-5]`):** displays `[HINT]` notices only for the supplier's own expired attestations:
    - `[1] View My Supplier Profile` — profile details, trust standing, and submitted claim / active attestation counts.
    - `[2] Update Profile & Submit Claim` — sub-menu (`[1]` Edit Profile Details, `[2]` Submit Claim + Proof Document with `findDuplicateClaim` warning, `FileHelper.copyProofFile` byte-stream copy to `data/proofs/`, and submission timestamp).
    - `[3] Renew Expiring / Expired Claim` — creates a linked renewal claim (`previousClaimId`) for claims expiring within 30 days or past expiry.
    - `[4] My Submissions, History & Expiry Timers` — newest-first list of all claims with `Submitted`, `Uploaded`, `Checked`, `Verified`, `Valid Until` timestamps (`yyyy-MM-dd HH:mm:ss`) and formatted remaining time (`29d 23h left` / `29s left`).
    - `[5] Delete My Supplier Profile` — deletes only the user's own profile (after `Y/N` confirmation) and unlinks `User.supplierId`.
- **Verifier Path (`VERIFIER MENU [0-4]` & `FILES & MONITOR MENU [0-5]`):**
  - Both menus drain the global expiry queue via `platform.getAndClearAlerts()` (`[ALERT]`).
  - `VERIFIER MENU`: `[1]` View Pending Claims (All), `[2]` Filter Pending Claims (Supplier / Pillar / Renewals), `[3]` Approve or Reject Claim (issues `VerificationCheck` and 30-day `Attestation` on `PASS`), `[4]` Trust & Catalog Summary (`EnumMap` band counts, `HashSet` cities, pending claims count).
  - `FILES & MONITOR MENU`: `[1]` Background Thread Status, `[2]` Save & Reload CSV Now, `[3]` View Audit Log, `[4]` Reset to 5 Default Sample Suppliers (CSV), `[5]` MySQL JDBC Status & Reload.

### Registration Rules
Self-registration (`[2] Create Account`) requires a valid `@gmail.com` address, blocks duplicate emails, restricts signups to `BUYER` or `SUPPLIER` (preventing `VERIFIER` self-signup), and persists accounts to `data/users.csv`.

---

## 2. Complete 14-Class Inventory

| Package | Class | Responsibility |
| :--- | :--- | :--- |
| `com.supify.model` (8) | `TrustBand` | Enum (`UNVERIFIED(0)`..`AUDITED(3)`) with `getLevel()` |
| | `VerificationMethod` | Enum (`SELF_DECLARED(0.25)`..`SITE_VISIT(1.00)`) with `getScore()` |
| | `Supplier` | Root profile (`final id`, commercial specs, synchronized `trustBand` & `trustScore` getters/setters) |
| | `Claim` | Layer 1 assertion (`submittedAt`, `previousClaimId` for renewals, synchronized `status`) |
| | `Evidence` | Layer 2 immutable proof artifact metadata (`id`, `claimId`, `title`, `docType`, `filePath`, `uploadedAt`) |
| | `VerificationCheck` | Layer 3 `final` immutable audit record (`PASS`/`FAIL`, `method`, `verifierName`, `checkedAt`, `note`) |
| | `Attestation` | Layer 4 time-bounded badge (`verifiedAt`, `validUntil`, synchronized `getState`, `expireIfNeeded`, `revoke`, `secondsLeft`) |
| | `User` | Authenticated account (`name`, `email`, `password`, `role`, optional 1:1 `supplierId`) |
| `com.supify.dao` (2) | `DbHelper` | MySQL 8.0 JDBC DAO (`DriverManager`, `PreparedStatement`, `inTransaction` lambda wrapper, 1s timeout) |
| | `FileHelper` | Dual-stream File I/O (`suppliers.csv`, `users.csv` with `supplierId`, append-only `audit.log`, binary proof copy) |
| `com.supify.service` (3) | `SupifyException` | Custom checked exception with message and cause chaining |
| | `SupifyPlatform` | Synchronized core engine: auth, 1:1 linking, CRUD, search/sort, summary, queue filters, 4-layer spine, renewal, duplicate check, trust capping, expiry & hints |
| | `ExpiryThread` | Daemon `Thread` polling `checkExpiredAttestations()` every `4000 ms` (`volatile running`, `interrupt()`) |
| `com.supify.app` (1) | `Main` | Role-gated CLI entry point, startup/shutdown lifecycle, menus, contextual hints, submission history |

---

## 3. Java Concepts Mapped to Implementation

| Java Concept | Implementation in Supify | Class & Method |
| :--- | :--- | :--- |
| **OOP & Encapsulation** | `private` fields, validated mutators, getters, `toString()` overrides | `com.supify.model.*` |
| **Constructor Overloading & `this(...)` Chaining** | Overloaded constructors delegating via `this(...)` | `User`, `Claim`, `Evidence`, `VerificationCheck`, `Attestation`, `ExpiryThread` |
| **Immutability & `final` Keyword** | `public final class VerificationCheck` + `private final` fields | `VerificationCheck.java`, `Evidence.java` |
| **Rich `enum` with Fields & Methods** | Weighted verification ladder & ordered trust levels | `TrustBand.java`, `VerificationMethod.java` |
| **Collections & Generics (`<>`)** | `HashMap`, `ArrayList`, `HashSet` (`getAllCities`, `getAllCategories`), `EnumMap` (`getTrustBandCounts`), `removeIf`, `Collections.sort` | `SupifyPlatform.java` |
| **Functional Interfaces & Lambdas** | `Comparator<Supplier>` sort lambdas, custom `DbHelper.SqlWork<T>` functional interface for `inTransaction(...)`, `removeIf(...)` predicates | `SupifyPlatform.getComparator()`, `DbHelper.inTransaction()`, `Main.java` |
| **Custom Checked Exception & Chaining** | `SupifyException extends Exception` with `(String)` and `(String, Throwable)` wrapping `SQLException`/`IOException` | `SupifyException.java`, `SupifyPlatform.java` |
| **Java Time API (`java.time`)** | `LocalDateTime`, `Duration.between`, `DateTimeFormatter("yyyy-MM-dd HH:mm:ss")` | `Claim.java`, `Evidence.java`, `VerificationCheck.java`, `Attestation.java`, `Main.java` |
| **Try-With-Resources & `finally`** | Auto-closing `Scanner`, `Connection`, `PreparedStatement`, `ResultSet`, and I/O streams; `finally { monitor.stopMonitor(); }` | `Main.java`, `DbHelper.java`, `FileHelper.java` |
| **File I/O: Character Streams** | `BufferedReader`/`BufferedWriter` + `FileReader`/`FileWriter` with `String.join` for `suppliers.csv`, `users.csv`, and append-mode (`true`) `audit.log` | `FileHelper.java` |
| **File I/O: Byte Streams** | `FileInputStream`/`FileOutputStream` with `byte[4096]` buffer copying binary proof files into `data/proofs/` | `FileHelper.copyProofFile()` |
| **Multithreading & Synchronization** | `extends Thread`, `setDaemon(true)`, `volatile boolean running`, `Thread.sleep`, `interrupt()`, `InterruptedException`, `synchronized` methods, `Thread.currentThread()` | `ExpiryThread.java`, `SupifyPlatform.java`, `Attestation.java`, `Claim.java`, `Supplier.java` |
| **JDBC & ACID Transactions** | `DriverManager.getConnection` (1s timeout), `PreparedStatement`, `ResultSet`, `Timestamp`, `setAutoCommit(false)`, `commit()`, `rollback()` | `DbHelper.java` |

---

## 4. Proportional Trust Decay & Expiry Mechanics

- **Formula:** `avgScore = min(1.0, sum(active method scores) / max(3, activeCount))` across `ACTIVE` attestations only.
- **Proportional Degradation:** When one attestation expires, only that attestation and claim flip to `EXPIRED`, and `recalculateTrust(supplierId)` recomputes the supplier's standing:
  - Missing essential `IDENTITY` -> `UNVERIFIED` (`<= 0.30`); missing `LEGAL` -> `BASIC` (`<= 0.65`).
  - Example (`SUP-1`): Starts at `AUDITED (0.85)` across 4 claims (`0.85 + 0.60 + 0.95 + 1.00 = 3.40 / 4`). When its 30-second demo `SITE_VISIT` capacity claim expires, the remaining 3 claims average `2.40 / 3 = 0.80`, transitioning `SUP-1` cleanly to `VERIFIED (0.80)`.
- **Default Validity vs Demo Timer:** All regular seeded and verifier-approved attestations default to **30 days** (`SupifyPlatform.DEFAULT_VALIDITY_SECONDS = 30 * 86400`). Only `SUP-1`'s capacity claim uses a short demo TTL (`30s` from CLI launch in CSV mode, or `35s` from `db/setup_mysql.bat` execution in MySQL mode) so live background expiry can be demonstrated.

---

## 5. Presentation Speaking Notes (Key Design Decisions)

- **1:1 Supplier Ownership:** Binding each `SUPPLIER` login to a single `supplierId` enforces tenant isolation—a supplier can only manage its own profile, claims, renewals, and expiry timers.
- **Authority Split:** Self-registration is restricted to `BUYER` and `SUPPLIER`; `VERIFIER` accounts are pre-provisioned so suppliers cannot self-approve claims.
- **Scoped Expiry Notifications:** Global `[ALERT]` notices belong to `VERIFIER` menus, while `BUYER` users see non-destructive `[HINT]` notices only when searching, inspecting, or comparing affected suppliers 1v1.
- **Atomic JDBC Transactions:** `DbHelper.inTransaction(SqlWork<T>)` guarantees multi-table writes (`deleteSupplier`, `saveClaimWithEvidence`, `saveVerification`, `expireAttestation`) either commit together or roll back cleanly on `SQLException`.
- **Immutable Audit Trail:** `final class VerificationCheck` with `final` fields prevents tampering with historical verifier outcomes.
- **Dual-Stream File I/O:** Character streams handle structured CSV/log text, while byte streams (`byte[4096]`) copy binary proof files (PDFs/images) without corruption.
