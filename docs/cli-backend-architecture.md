# Supify — CLI Backend Architecture & Java Concepts Quick Read

> **30-Second TL;DR:** The Supify backend CLI (`backend/src/com/supify/`) is a **15-class pure-Java application across 4 packages** (`model`, `dao`, `service`, `app`). It enforces **role-based CLI access** (`BUYER`, `SUPPLIER`, `VERIFIER`), runs all business rules on one `synchronized` shared `SupifyPlatform`, auto-expires overdue trust badges via a background daemon `ExpiryThread`, persists **write-through to MySQL 8.0 via JDBC** with automatic **CSV/File I/O fallback**, and ships with an **11-check automated test suite** (`TestApp.java`).

---

## 1. 4-Package Layered Architecture (15 Java Classes)

```mermaid
flowchart TD
    APP["com.supify.app: Main, TestApp"]
    SVC["com.supify.service: SupifyPlatform, ExpiryThread, SupifyException"]
    DAO["com.supify.dao: DbHelper (JDBC), FileHelper (File I/O)"]
    MODEL["com.supify.model: Supplier, Claim, Evidence, VerificationCheck, Attestation, User, TrustBand, VerificationMethod"]
    MYSQL[("MySQL 8.0 (supify DB: 5 tables)")]
    FILES[("Local Files (backend/data/: suppliers.csv, users.csv, audit.log, proofs/*)")]

    APP --> SVC
    APP --> DAO
    APP --> MODEL
    SVC --> DAO
    SVC --> MODEL
    DAO --> MODEL
    DAO --> MYSQL
    DAO --> FILES
```

### Complete 15-File Inventory

| Package | Class | Responsibility |
| :--- | :--- | :--- |
| `com.supify.model` (8) | `TrustBand` | Enum (`UNVERIFIED(0)`..`AUDITED(3)`) with `getLevel()` |
| | `VerificationMethod` | Enum (`SELF_DECLARED(0.25)`..`SITE_VISIT(1.00)`) with `getScore()` |
| | `Supplier` | Root profile (`final id`, commercial specs, synchronized `trustBand` & `trustScore`) |
| | `Claim` | Layer 1 assertion (`previousClaimId` for renewals, synchronized `status`) |
| | `Evidence` | Layer 2 immutable proof artifact metadata (`id`, `claimId`, `title`, `docType`, `filePath`) |
| | `VerificationCheck` | Layer 3 `final` immutable audit record (`PASS`/`FAIL`, `method`, `verifierName`, `checkedAt`, `note`) |
| | `Attestation` | Layer 4 time-bounded badge (`validUntil`, synchronized `expireIfNeeded()` & `revoke()`, `secondsLeft()`) |
| | `User` | Immutable authenticated account (`name`, `email`, `password`, `role`) |
| `com.supify.dao` (2) | `DbHelper` | MySQL 8.0 JDBC helper (`DriverManager`, `PreparedStatement`, ACID transactions) |
| | `FileHelper` | Dual-stream File I/O (`suppliers.csv`, `users.csv`, append-only `audit.log`, binary proof copy) |
| `com.supify.service` (3) | `SupifyException` | Custom checked exception with message & cause chaining |
| | `SupifyPlatform` | Synchronized core engine: auth, CRUD, search/sort, 4-layer spine, renewal, duplicate check, trust capping, expiry |
| | `ExpiryThread` | Daemon `Thread` polling `checkExpiredAttestations()` every 4s (`volatile running`, `interrupt()`) |
| `com.supify.app` (2) | `Main` | Role-gated interactive CLI menus, login/registration, alert draining, graceful shutdown |
| | `TestApp` | Zero-dependency 11-check automated verification suite |

---

## 2. CLI Startup, Role-Based Auth & Menu Flow (`Main.java`)

```mermaid
flowchart TD
    BOOT["Main.main(): loadUsers(users.csv) -> loadStartupDataWithJdbc(suppliers.csv) -> ExpiryThread.start()"]
    AUTH["Auth Gate: [1] Login | [2] Create Account (@gmail.com, BUYER/SUPPLIER only) | [0] Exit"]
    BUYER["BUYER: Buyer Menu (List, Search/Sort, Inspect Spine, Compare)"]
    SUPPLIER["SUPPLIER: Supplier Menu (Switch, Add/Update/Delete, Submit Claim + Proof Copy, Timers, Renew)"]
    VERIFIER["VERIFIER: Verifier Menu (Pending Claims, Approve/Reject) + Files & Monitor (Threads, CSV, Log, Reset, JDBC)"]
    EXIT["Shutdown: saveCsv() + finally { monitor.stopMonitor() }"]

    BOOT --> AUTH
    AUTH -->|BUYER| BUYER
    AUTH -->|SUPPLIER| SUPPLIER
    AUTH -->|VERIFIER| VERIFIER
    BUYER & SUPPLIER & VERIFIER -->|Logout| AUTH
    BUYER & SUPPLIER & VERIFIER -->|Save & Exit| EXIT
```

### Default Demo Accounts (`SupifyPlatform` Constructor)

| Role | Email | Password | Menus Unlocked |
| :--- | :--- | :--- | :--- |
| `BUYER` | `buyer@gmail.com` | `buyer1234` | Buyer Menu (Browse, Search/Sort, Inspect 4-Layer Spine, Compare) |
| `SUPPLIER` | `supplier@gmail.com` | `supplier1234` | Supplier Menu (CRUD, Submit Claim + Duplicate Check + Proof Copy, Expiry Timers, Claim Renewal) |
| `VERIFIER` | `verifier@gmail.com` | `verifier1234` | Verifier Menu (Review Pending, Approve/Reject) + Files & Monitor Menu (Threads, CSV, Audit Log, Reset, JDBC Reload) |

*(Self-registration via `[2] Create Account` enforces `@gmail.com` email format, blocks duplicate emails, rejects `VERIFIER` self-signup, and persists new accounts to `data/users.csv` via `FileHelper.saveUsers()`.)*

---

## 3. Core Backend Mechanics

### 4-Layer Verification Spine & Trust Capping (`SupifyPlatform.recalculateTrust`)
1. **Supplier submits claim + evidence** -> `Claim` (`status = "SUBMITTED"`) + `Evidence`; no trust increase yet.
   - `findDuplicateClaim()` warns before submitting a duplicate `(supplierId, claimTypeKey, value)`.
   - `renewClaim()` creates a new `SUBMITTED` claim linked via `previousClaimId` for claims expiring within 30 days or already expired.
2. **Verifier reviews claim** -> creates immutable `VerificationCheck` (`PASS`/`FAIL`), issues `Attestation` with TTL on `PASS`, updates `Claim.status` (`VERIFIED`/`REJECTED`), and calls `recalculateTrust()`.
3. **Trust formula & caps** (uses only `ACTIVE` attestations):
   - `avgScore = min(1.0, sum(method.getScore()) / max(3, activeCount))`
   - No active `IDENTITY` pillar -> `TrustBand.UNVERIFIED` (score capped `<= 0.30`)
   - Active `IDENTITY`, missing `LEGAL` -> `TrustBand.BASIC` (score capped `<= 0.65`)
   - Active `IDENTITY` + `LEGAL` + (`HUMAN_AUDIT` or `SITE_VISIT`) + `avgScore >= 0.85` -> `TrustBand.AUDITED`
   - Active `IDENTITY` + `LEGAL` otherwise -> `TrustBand.VERIFIED`

### Multithreading & Synchronization (`ExpiryThread` + `SupifyPlatform`)
- **`main` (non-daemon)** handles CLI I/O; **`ExpiryThread` (`setDaemon(true)`)** polls `platform.checkExpiredAttestations()` every `4000 ms` (`200 ms` in `TestApp`).
- `SupifyPlatform` synchronizes all state mutators/readers on its intrinsic monitor lock (reentrant: `checkExpiredAttestations()` calls `recalculateTrust()` under the same lock). `search()` takes a defensive snapshot via `synchronized findAll()`.
- `ExpiryThread` appends expiry alerts to `alerts`; `main` drains them atomically via `getAndClearAlerts()` before each menu header so background output never garbles user input.
- Sample data seeds `SUP-1`'s `50T/mo Cold Heading Capacity` claim with a **30-second TTL** so live decay can be watched in the CLI.

---

## 4. Java Concept-to-Code Mapping

| Java Syllabus Concept | Exact Implementation in Supify | Class & Method / Lines |
| :--- | :--- | :--- |
| **OOP & Encapsulation** | `private` fields, validated mutators, clean getters, `toString()` overrides | `com.supify.model.*` (`Supplier`, `Claim`, `Evidence`, `Attestation`) |
| **Constructor Overloading & `this(...)` Chaining** | Overloaded constructors delegating via `this(...)` | `Claim` (L14–L29), `VerificationCheck` (L15–L30), `Attestation` (L16–L32), `ExpiryThread` (L9–L18) |
| **Immutability & `final` Keyword** | `public final class VerificationCheck` + `private final` fields (audit records cannot be altered) | `VerificationCheck.java` (L6–L13), `Evidence.java`, `User.java` |
| **Rich `enum` with Fields & Methods** | Weighted verification ladder & ordered trust levels | `TrustBand.java` (L4–L18), `VerificationMethod.java` (L4–L19) |
| **Collections & Generics (`<>`)** | `HashMap<String, ...>`, `ArrayList<...>`, `Collection<User>`, `Collections.sort` | `SupifyPlatform.java` (L27–L33, L554–L563) |
| **Functional Interfaces & Lambdas (`Comparator`)** | Dynamic sort comparators (`score`, `capacity`, `name`) and ID sort lambdas | `SupifyPlatform.getComparator()` (L565–L573), `Main.java` (L612, L622) |
| **Custom Checked Exception & Chaining** | `SupifyException extends Exception` with `(String)` and `(String, Throwable)` constructors wrapping `SQLException`/`IOException` | `SupifyException.java` (L4–L12), `SupifyPlatform.java` (L81, L181, L606) |
| **Try-With-Resources & `finally`** | Auto-closing `Scanner`, `Connection`, `PreparedStatement`, `ResultSet`, and I/O streams; `finally { monitor.stopMonitor(); }` | `Main.java` (L35, L89–L91), `DbHelper.java`, `FileHelper.java` |
| **File I/O: Character Streams** | `BufferedReader`/`BufferedWriter` + `FileReader`/`FileWriter` for `suppliers.csv`, `users.csv`, and append-mode (`true`) `audit.log` | `FileHelper.java` (L22–L102, L122–L151) |
| **File I/O: Byte Streams** | `FileInputStream`/`FileOutputStream` with `byte[4096]` buffer copying binary proof files into `data/proofs/` | `FileHelper.copyProofFile()` (L105–L119) |
| **Multithreading & Synchronization** | `extends Thread`, `setDaemon(true)`, `volatile boolean running`, `Thread.sleep`, `interrupt()`, `InterruptedException`, `synchronized` methods, `Thread.currentThread()` | `ExpiryThread.java` (L4–L42), `SupifyPlatform.java`, `Attestation.java` (L40–L56), `Claim.java` (L38–L42), `Supplier.java` (L45–L46) |
| **JDBC & ACID Transactions** | `DriverManager.getConnection`, `PreparedStatement`, `ResultSet`, `Timestamp`, `setAutoCommit(false)`, `commit()`, `rollback()` | `DbHelper.java` (L27–L213) |

---

## 5. Automated Test Suite (`TestApp.java` — 11 Checks)

| # | Test Method | Concepts Verified |
| :-: | :--- | :--- |
| 1 | `testCrudAndCsvPersistence` | Supplier add/update/delete + CSV export & restart reload |
| 2 | `testSearchAndSort` | Keyword/band filtering, lambda `Comparator` sorting, category listing |
| 3 | `testFourLayerSpine` | `Claim -> Evidence -> VerificationCheck -> Attestation` progression & authority split |
| 4 | `testClaimRenewal` | Expiring claim renewal linking `previousClaimId` & re-verification |
| 5 | `testDuplicateClaimCheck` | Case/whitespace-insensitive duplicate detection scoped per supplier |
| 6 | `testTrustCapping` | Pillar caps (`UNVERIFIED <= 0.30`, `BASIC <= 0.65`) & `FAIL` rejection |
| 7 | `testDaemonDecay` | `ExpiryThread` daemon flag, 1s TTL auto-expiry, trust drop, alert queue |
| 8 | `testFileHelper` | CSV export/import (skipping malformed rows), append audit log, binary proof copy |
| 9 | `testExceptionGuards` | 6 checked `SupifyException` validation & lookup guards |
| 10 | `testJdbcIntegration` | Live MySQL 5-table round-trip when online, or graceful CSV fallback when offline |
| 11 | `testRoleLogin` | Demo login, `@gmail.com` validation, verifier self-signup block, `users.csv` restart persistence |

---

## 6. Build & Run Commands

```bat
cd backend
run.bat      :: Compiles into bin\ and launches Main (with lib\* on classpath)
test.bat     :: Compiles into bin\ and runs all 11 checks in TestApp
```

Manual compilation & execution:
```bat
cd backend
javac -d bin -sourcepath src src\com\supify\app\Main.java src\com\supify\app\TestApp.java
java -cp "bin;lib/*" com.supify.app.Main
java -cp "bin;lib/*" com.supify.app.TestApp
```

---

## 7. 60-Second Viva Quick-Read

- **Why is `VerificationCheck` a `final` class with `final` fields?** Audit records must be immutable once a verifier submits them—no subclass or setter can tamper with past outcomes.
- **Why `volatile boolean running` + `interrupt()` in `ExpiryThread`?** `volatile` ensures cross-thread visibility when `main` sets `running = false`, and `interrupt()` wakes `ExpiryThread` out of `Thread.sleep(4000)` immediately on exit.
- **Why both character streams and byte streams in `FileHelper`?** Text files (`suppliers.csv`, `users.csv`, `audit.log`) use buffered character streams (`BufferedReader`/`BufferedWriter`), whereas binary proof uploads (PDFs/images) require raw byte streams (`FileInputStream`/`FileOutputStream`) to avoid corrupting bytes.
- **Why can't new accounts register as `VERIFIER`?** Enforces the authority split: buyers and suppliers can self-register (`@gmail.com`), while verifier accounts are pre-provisioned so suppliers cannot approve their own claims.
- **How does `SupifyPlatform` stay thread-safe during `search()`?** `findAll()` is `synchronized` and returns a defensive `ArrayList` copy, so `search()` iterates and sorts safely even if `ExpiryThread` runs concurrently.
