package com.supify.app;

import com.supify.dao.FileHelper;
import com.supify.model.Claim;
import com.supify.model.Supplier;
import com.supify.model.TrustBand;
import com.supify.model.User;
import com.supify.model.VerificationCheck;
import com.supify.model.VerificationMethod;
import com.supify.service.ExpiryThread;
import com.supify.service.SupifyException;
import com.supify.service.SupifyPlatform;
import java.io.File;
import java.io.FileWriter;
import java.util.List;
import java.util.Map;
import java.util.Set;

// Runs 10 simple checks covering all core Java features + JDBC
public class TestApp {
    private static int passed = 0;
    private static int failed = 0;

    public static void main(String[] args) throws Exception {
        System.out.println("=== Supify Backend Test Suite ===");

        testCrudAndCsvPersistence();
        testSearchAndSort();
        testFourLayerSpine();
        testClaimRenewal();
        testDuplicateClaimCheck();
        testTrustCapping();
        testDaemonDecay();
        testFileHelper();
        testExceptionGuards();
        testJdbcIntegration();
        testRoleLogin();
        testVerifierQueueFilters();
        testCatalogSummary();

        System.out.println("\n=== TEST SUMMARY: " + passed + " PASSED, " + failed + " FAILED ===");
        if (failed > 0) {
            System.exit(1);
        }
    }

    private static void testCrudAndCsvPersistence() throws Exception {
        SupifyPlatform platform = new SupifyPlatform();
        platform.loadSampleData();

        Supplier added = platform.addSupplier("Apex Castings", "Surat", "Castings", 30000, 500, "12 days");
        platform.updateSupplier(added.getId(), "", "Vadodara", "", 35000, 0, "");

        File tempCsv = new File("data/test_startup_crud.csv");
        try {
            FileHelper.exportToCsv(tempCsv, platform.findAll());

            SupifyPlatform restarted = new SupifyPlatform();
            restarted.loadStartupData(tempCsv);
            Supplier reloaded = restarted.findById(added.getId());
            boolean persisted = reloaded != null
                    && "Vadodara".equals(reloaded.getCity())
                    && reloaded.getCapacityPerMonth() == 35000;
            boolean deleted = restarted.deleteSupplier(added.getId());

            check("1. Supplier CRUD & CSV Restart Persistence",
                    added.getId().equals("SUP-6") && persisted && deleted && restarted.count() == 5);
        } finally {
            tempCsv.delete();
        }
    }

    private static void testSearchAndSort() {
        SupifyPlatform platform = new SupifyPlatform();
        platform.loadSampleData();

        List<Supplier> puneVerified = platform.search("Pune", TrustBand.VERIFIED, "capacity");
        List<Supplier> byName = platform.search("", null, "name");
        List<String> categories = platform.getAllCategories();

        check("2. Search & Comparator Sorting",
                puneVerified.size() == 1 && puneVerified.get(0).getId().equals("SUP-2")
                        && byName.size() == 5 && categories.size() == 5);
    }

    private static void testFourLayerSpine() throws Exception {
        SupifyPlatform platform = new SupifyPlatform();
        Supplier sup = new Supplier("SUP-T1", "Alpha Metals", "Mumbai", "Steel", 10000, 100, "7 days");
        platform.save(sup);

        Claim c1 = platform.submitClaim("SUP-T1", "gst", "GST", "IDENTITY", "27AAA", "GST PDF", "PDF", "gst.pdf");
        Claim c2 = platform.submitClaim("SUP-T1", "lic", "License", "LEGAL", "MH-1", "Lic PDF", "PDF", "lic.pdf");

        boolean pendingFirst = "SUBMITTED".equals(c1.getStatus())
                && sup.getTrustBand() == TrustBand.UNVERIFIED
                && platform.getPendingClaims().size() == 2;

        VerificationCheck chk1 = platform.verifyClaim(c1.getId(), "Verifier", VerificationMethod.THIRD_PARTY_API, true, "GST ok", 86400);
        VerificationCheck chk2 = platform.verifyClaim(c2.getId(), "Verifier", VerificationMethod.DOCUMENT_REVIEW, true, "Lic ok", 86400);

        check("3. 4-Layer Spine (Claim -> Evidence -> Check -> Attestation)",
                pendingFirst && "PASS".equals(chk1.getOutcome()) && "PASS".equals(chk2.getOutcome())
                        && sup.getTrustBand() == TrustBand.VERIFIED
                        && c1.getSubmittedAt() != null
                        && platform.getEvidenceForClaim(c1.getId()).size() == 1
                        && platform.getEvidenceForClaim(c1.getId()).get(0).getUploadedAt() != null
                        && platform.getChecksForClaim(c1.getId()).size() == 1
                        && platform.getAttestationsForClaim(c1.getId()).size() == 1);
    }

    private static void testTrustCapping() throws Exception {
        SupifyPlatform platform = new SupifyPlatform();
        Supplier sup = new Supplier("SUP-T2", "Beta Plastics", "Pune", "Polymers", 5000, 50, "5 days");
        platform.save(sup);

        Claim q = platform.submitClaim("SUP-T2", "iso", "ISO", "QUALITY", "ISO-1", "ISO", "PDF", "iso.pdf");
        platform.verifyClaim(q.getId(), "Auditor", VerificationMethod.SITE_VISIT, true, "Good", 86400);
        boolean cappedNoIdentity = sup.getTrustBand() == TrustBand.UNVERIFIED && sup.getTrustScore() <= 0.30;

        Claim id = platform.submitClaim("SUP-T2", "gst", "GST", "IDENTITY", "27BBB", "GST", "PDF", "gst.pdf");
        platform.verifyClaim(id.getId(), "Verifier", VerificationMethod.THIRD_PARTY_API, true, "Ok", 86400);
        boolean cappedNoLegal = sup.getTrustBand() == TrustBand.BASIC && sup.getTrustScore() <= 0.65;

        Claim bad = platform.submitClaim("SUP-T2", "bad", "Fake", "LEGAL", "NONE", "Doc", "PDF", "bad.pdf");
        platform.verifyClaim(bad.getId(), "Verifier", VerificationMethod.DOCUMENT_REVIEW, false, "Mismatch", 86400);

        check("6. Trust Band Capping & Rejection",
                cappedNoIdentity && cappedNoLegal && "REJECTED".equals(bad.getStatus())
                        && platform.getActiveAttestationForClaim(bad.getId()) == null);
    }

    private static void testClaimRenewal() throws Exception {
        SupifyPlatform platform = new SupifyPlatform();
        Supplier sup = new Supplier("SUP-R1", "Renewal Works", "Pune", "Components", 5000, 50, "5 days");
        platform.save(sup);

        Claim old = platform.submitClaim("SUP-R1", "gst", "GST Registration", "IDENTITY",
                "OLD-GST", "Old GST Proof", "PDF", "old.pdf");
        platform.verifyClaim(old.getId(), "Verifier", VerificationMethod.DOCUMENT_REVIEW,
                true, "Original proof checked", 86400);
        Claim renewal = platform.renewClaim(old.getId(), "NEW-GST", "Updated GST Proof", "PDF", "new.pdf");
        boolean linked = old.getId().equals(renewal.getPreviousClaimId())
                && "SUBMITTED".equals(renewal.getStatus())
                && platform.getEvidenceForClaim(renewal.getId()).size() == 1
                && platform.getActiveAttestationForClaim(old.getId()) != null;

        platform.verifyClaim(renewal.getId(), "Verifier", VerificationMethod.THIRD_PARTY_API,
                true, "Renewed proof checked", 90 * 86400);
        check("4. Claim Renewal & Verification History",
                linked && "PASS".equals(platform.getChecksForClaim(renewal.getId()).get(0).getOutcome())
                        && platform.getRenewalCandidates("SUP-R1", 30).isEmpty()
                        && platform.getClaimsForSupplier("SUP-R1").size() == 2);
    }

    private static void testDuplicateClaimCheck() throws Exception {
        SupifyPlatform platform = new SupifyPlatform();
        platform.save(new Supplier("SUP-D1", "Delta Parts", "Pune", "Parts", 1000, 10, "5 days"));
        platform.save(new Supplier("SUP-D2", "Echo Parts", "Pune", "Parts", 1000, 10, "5 days"));
        Claim original = platform.submitClaim("SUP-D1", "gst", "GST", "IDENTITY",
                "GST-123", "GST Proof", "PDF", "gst.pdf");

        check("5. Duplicate Claim Check",
                platform.findDuplicateClaim("SUP-D1", "GST", " gst-123 ") == original
                        && platform.findDuplicateClaim("SUP-D1", "GST", "GST-456") == null
                        && platform.findDuplicateClaim("SUP-D2", "GST", "GST-123") == null);
    }

    private static void testDaemonDecay() throws Exception {
        SupifyPlatform platform = new SupifyPlatform();
        Supplier sup = new Supplier("SUP-T3", "Gamma Textiles", "Surat", "Textiles", 20000, 200, "10 days");
        platform.save(sup);

        Claim c = platform.submitClaim("SUP-T3", "gst", "GST", "IDENTITY", "24CCC", "GST", "PDF", "gst.pdf");
        platform.verifyClaim(c.getId(), "Verifier", VerificationMethod.DOCUMENT_REVIEW, true, "Verified", 1);

        ExpiryThread monitor = new ExpiryThread(platform, 200);
        boolean isDaemon = monitor.isDaemon();
        monitor.start();
        Thread.sleep(1500);
        monitor.stopMonitor();

        check("7. Daemon Auto-Decay & Alert",
                isDaemon && "EXPIRED".equals(c.getStatus())
                        && platform.getActiveAttestationForClaim(c.getId()) == null
                        && sup.getTrustBand() == TrustBand.UNVERIFIED
                        && !platform.getAndClearAlerts().isEmpty()
                        && !platform.getExpiryHintsForSupplier("SUP-T3").isEmpty()
                        && platform.getExpiryHintsForSupplier("SUP-OTHER").isEmpty());
    }

    private static void testFileHelper() throws Exception {
        SupifyPlatform platform = new SupifyPlatform();
        platform.loadSampleData();

        File csvFile = new File("data/test_suppliers.csv");
        File logFile = new File("data/test_audit.log");
        File srcProof = new File("data/test_proof.pdf");
        File proofDir = new File("data/test_proofs");
        File copiedProof = new File(proofDir, "test_proof.pdf");
        try {
            FileHelper.exportToCsv(csvFile, platform.findAll());
            try (FileWriter fw = new FileWriter(csvFile, true)) {
                fw.write("BAD,ROW,ONLY,4,COLS\n");
            }
            List<Supplier> imported = FileHelper.importFromCsv(csvFile);
            FileHelper.appendAuditLog(logFile, "test audit entry");
            List<String> lines = FileHelper.readAuditLog(logFile);

            try (FileWriter fw = new FileWriter(srcProof)) {
                fw.write("dummy pdf content");
            }
            File saved = FileHelper.copyProofFile(srcProof, proofDir);

            check("8. CSV Export/Import, Proof Copy & Audit Log (File I/O)",
                    imported.size() == 5 && lines.size() == 1
                            && lines.get(0).contains("test audit entry")
                            && saved.exists() && saved.length() == srcProof.length());
        } finally {
            csvFile.delete();
            logFile.delete();
            srcProof.delete();
            copiedProof.delete();
            proofDir.delete();
        }
    }

    private static void testExceptionGuards() throws Exception {
        SupifyPlatform platform = new SupifyPlatform();
        platform.loadSampleData();
        Claim pending = platform.submitClaim("SUP-1", "test", "Test Claim", "QUALITY", "VAL", "Doc", "PDF", "doc.pdf");

        boolean badSupplier = false;
        boolean missingUpdate = false;
        boolean missingSup = false;
        boolean blankLabel = false;
        boolean missingClaim = false;
        boolean blankNote = false;

        try { platform.addSupplier("  ", "Pune", "Steel", 100, 10, "5 days"); } catch (SupifyException e) { badSupplier = true; }
        try { platform.updateSupplier("NONE", "X", "", "", 0, 0, ""); } catch (SupifyException e) { missingUpdate = true; }
        try { platform.submitClaim("NONE", "k", "Label", "QUALITY", "val", "", "PDF", ""); } catch (SupifyException e) { missingSup = true; }
        try { platform.submitClaim("SUP-1", "k", "   ", "QUALITY", "val", "", "PDF", ""); } catch (SupifyException e) { blankLabel = true; }
        try { platform.verifyClaim("NONE", "Ver", VerificationMethod.DOCUMENT_REVIEW, true, "ok", 60); } catch (SupifyException e) { missingClaim = true; }
        try { platform.verifyClaim(pending.getId(), "Ver", VerificationMethod.DOCUMENT_REVIEW, true, "  ", 60); } catch (SupifyException e) { blankNote = true; }

        check("9. Checked SupifyException Guards",
                badSupplier && missingUpdate && missingSup && blankLabel && missingClaim && blankNote);
    }

    private static void testJdbcIntegration() throws Exception {
        SupifyPlatform platform = new SupifyPlatform();
        File tempCsv = new File("data/test_jdbc_fallback.csv");
        try {
            String msg = platform.loadStartupDataWithJdbc(tempCsv);
            if (platform.isDbEnabled()) {
                Supplier added = platform.addSupplier("JDBC Test Corp", "Pune", "Testing", 1000, 10, "7 days");
                platform.updateSupplier(added.getId(), "", "Mumbai", "", 2000, 0, "");
                Claim c = platform.submitClaim(added.getId(), "gst", "GST", "IDENTITY", "27TEST", "GST PDF", "PDF", "gst.pdf");
                platform.verifyClaim(c.getId(), "Verifier", VerificationMethod.DOCUMENT_REVIEW, true, "OK", 60);
                boolean deleted = platform.deleteSupplier(added.getId());
                check("10. MySQL JDBC Live Round-Trip (5-table schema)", deleted);
            } else {
                check("10. MySQL JDBC Graceful Fallback (MySQL offline)",
                        platform.count() == 5 && msg.contains("fallback"));
            }
        } finally {
            tempCsv.delete();
        }
    }

    private static void testRoleLogin() throws Exception {
        File tempUsers = new File("data/test_users.csv");
        try {
            SupifyPlatform platform = new SupifyPlatform();
            platform.loadUsers(tempUsers);
            User buyer = platform.login("BUYER@gmail.com", "buyer1234");
            User supplier = platform.login("supplier@gmail.com", "supplier1234");
            User verifier = platform.login("verifier@gmail.com", "verifier1234");

            boolean rejectedWrongPass = false;
            boolean rejectedUnknown = false;
            boolean rejectedDuplicate = false;
            boolean rejectedVerifierSignup = false;
            boolean rejectedNonGmail = false;
            try { platform.login("buyer@gmail.com", "wrong"); } catch (SupifyException e) { rejectedWrongPass = true; }
            try { platform.login("nobody@gmail.com", "buyer1234"); } catch (SupifyException e) { rejectedUnknown = true; }

            User created = platform.register("Vishal", "newbuyer@gmail.com", "pass1234", "BUYER");
            User newSup = platform.register("New Sup", "newsup@gmail.com", "pass1234", "SUPPLIER");
            boolean unlinkedInitially = newSup.getSupplierId() == null;
            platform.linkUserToSupplier(newSup, "SUP-99");
            try { platform.register("Vishal", "newbuyer@gmail.com", "pass1234", "BUYER"); } catch (SupifyException e) { rejectedDuplicate = true; }
            try { platform.register("Fake", "fakever@gmail.com", "pass1234", "VERIFIER"); } catch (SupifyException e) { rejectedVerifierSignup = true; }
            try { platform.register("Bob", "bob@yahoo.com", "pass1234", "BUYER"); } catch (SupifyException e) { rejectedNonGmail = true; }

            SupifyPlatform restarted = new SupifyPlatform();
            restarted.loadUsers(tempUsers);
            User relogged = restarted.login("newbuyer@gmail.com", "pass1234");
            User reloggedSup = restarted.login("newsup@gmail.com", "pass1234");

            check("11. Email/Password Login, Create Account & Restart Persistence",
                    "BUYER".equals(buyer.getRole())
                            && "SUPPLIER".equals(supplier.getRole())
                            && "SUP-1".equals(supplier.getSupplierId())
                            && "VERIFIER".equals(verifier.getRole())
                            && "Vishal".equals(relogged.getName())
                            && created.getEmail().equals(relogged.getEmail())
                            && unlinkedInitially
                            && "SUP-99".equals(reloggedSup.getSupplierId())
                            && rejectedWrongPass && rejectedUnknown
                            && rejectedDuplicate && rejectedVerifierSignup && rejectedNonGmail);
        } finally {
            tempUsers.delete();
        }
    }

    private static void testVerifierQueueFilters() throws Exception {
        SupifyPlatform platform = new SupifyPlatform();
        platform.save(new Supplier("SUP-F1", "Filter One", "Pune", "Steel", 1000, 10, "5 days"));
        platform.save(new Supplier("SUP-F2", "Filter Two", "Surat", "Textiles", 2000, 20, "7 days"));

        Claim c1 = platform.submitClaim("SUP-F1", "gst", "GST", "IDENTITY", "27F1", "GST PDF", "PDF", "f1.pdf");
        Claim c2 = platform.submitClaim("SUP-F1", "iso", "ISO", "QUALITY", "ISO-F1", "ISO PDF", "PDF", "iso.pdf");
        Claim c3 = platform.submitClaim("SUP-F2", "iso", "ISO", "QUALITY", "ISO-F2", "ISO PDF", "PDF", "iso2.pdf");
        platform.verifyClaim(c1.getId(), "Verifier", VerificationMethod.DOCUMENT_REVIEW, true, "Valid", 10);
        Claim renewal = platform.renewClaim(c1.getId(), "27F1-NEW", "New GST PDF", "PDF", "f1_new.pdf");

        List<Claim> all = platform.filterPendingClaims("", "", false);
        List<Claim> bySupplier = platform.filterPendingClaims("sup-f1", null, false);
        List<Claim> byPillar = platform.filterPendingClaims(null, "quality", false);
        List<Claim> renewalsOnly = platform.filterPendingClaims(null, null, true);
        List<Claim> combined = platform.filterPendingClaims("SUP-F1", "IDENTITY", true);
        List<Claim> emptyMatch = platform.filterPendingClaims("SUP-F2", "IDENTITY", false);

        check("12. Verifier Queue Filters (Supplier, Pillar, Renewals)",
                all.size() == 3
                        && bySupplier.size() == 2 && bySupplier.contains(c2) && bySupplier.contains(renewal)
                        && byPillar.size() == 2 && byPillar.contains(c2) && byPillar.contains(c3)
                        && renewalsOnly.size() == 1 && renewalsOnly.get(0).equals(renewal)
                        && combined.size() == 1 && combined.get(0).equals(renewal)
                        && emptyMatch.isEmpty());
    }

    private static void testCatalogSummary() throws Exception {
        SupifyPlatform platform = new SupifyPlatform();
        platform.loadSampleData();
        platform.addSupplier("Pune Extra Co", "Pune", "Fasteners", 5000, 50, "10 days");

        Map<TrustBand, Integer> bandCounts = platform.getTrustBandCounts();
        Set<String> cities = platform.getAllCities();

        check("13. Trust Summary (EnumMap) & Unique Cities (HashSet)",
                bandCounts.get(TrustBand.AUDITED) == 2
                        && bandCounts.get(TrustBand.VERIFIED) == 1
                        && bandCounts.get(TrustBand.BASIC) == 1
                        && bandCounts.get(TrustBand.UNVERIFIED) == 2
                        && platform.count() == 6
                        && cities.size() == 5
                        && cities.contains("Pune"));
    }

    private static void check(String name, boolean condition) {
        if (condition) {
            passed++;
            System.out.println("  [PASS] " + name);
        } else {
            failed++;
            System.err.println("  [FAIL] " + name);
        }
    }
}
