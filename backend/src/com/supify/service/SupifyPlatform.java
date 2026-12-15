package com.supify.service;

import com.supify.dao.DbHelper;
import com.supify.dao.FileHelper;
import com.supify.model.Attestation;
import com.supify.model.Claim;
import com.supify.model.Evidence;
import com.supify.model.Supplier;
import com.supify.model.TrustBand;
import com.supify.model.User;
import com.supify.model.VerificationCheck;
import com.supify.model.VerificationMethod;
import java.io.File;
import java.io.IOException;
import java.sql.Connection;
import java.sql.SQLException;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;
import java.util.EnumMap;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

// Shared platform holding suppliers, 4-layer verification records, search, and trust rules
public class SupifyPlatform {
    private final Map<String, Supplier> suppliers = new HashMap<>();
    private final Map<String, Claim> claims = new HashMap<>();
    private final List<Evidence> evidences = new ArrayList<>();
    private final List<VerificationCheck> checks = new ArrayList<>();
    private final Map<String, Attestation> attestations = new HashMap<>();
    private final List<String> alerts = new ArrayList<>();
    private final Map<String, User> users = new HashMap<>();
    private File usersFile;
    private int idCounter = 100;
    private int supplierCounter = 5;
    private boolean dbEnabled = false;

    public SupifyPlatform() {
        // shortcut: hardcoded demo accounts (plaintext); move to a hashed users table before real deployment
        users.put("buyer@gmail.com", new User("testbuyer", "buyer@gmail.com", "buyer1234", "BUYER"));
        users.put("supplier@gmail.com", new User("testsupplier", "supplier@gmail.com", "supplier1234", "SUPPLIER", "SUP-1"));
        users.put("verifier@gmail.com", new User("testverifier", "verifier@gmail.com", "verifier1234", "VERIFIER"));
    }

    public synchronized void loadUsers(File file) {
        this.usersFile = file;
        try {
            for (User u : FileHelper.loadUsers(file)) {
                String email = u.getEmail().toLowerCase();
                if ("supplier@gmail.com".equals(email) && u.getSupplierId() == null) {
                    u.setSupplierId("SUP-1");
                }
                users.put(email, u);
            }
        } catch (IOException ignored) {
        }
    }

    public synchronized void linkUserToSupplier(User user, String supplierId) {
        if (user == null) {
            return;
        }
        user.setSupplierId(supplierId);
        if (usersFile != null) {
            try {
                FileHelper.saveUsers(usersFile, users.values());
            } catch (IOException e) {
                System.err.println("Could not save user link: " + e.getMessage());
            }
        }
    }

    public synchronized User register(String name, String email, String password, String role) throws SupifyException {
        if (name == null || name.trim().isEmpty()) {
            throw new SupifyException("Name cannot be empty.");
        }
        String key = (email == null) ? "" : email.trim().toLowerCase();
        if (!key.endsWith("@gmail.com") || key.length() <= "@gmail.com".length()) {
            throw new SupifyException("Email must be a valid @gmail.com address.");
        }
        if (password == null || password.trim().isEmpty()) {
            throw new SupifyException("Password cannot be empty.");
        }
        String r = (role == null) ? "" : role.trim().toUpperCase();
        if (!"BUYER".equals(r) && !"SUPPLIER".equals(r)) {
            throw new SupifyException("New accounts can only be BUYER or SUPPLIER.");
        }
        if (users.containsKey(key)) {
            throw new SupifyException("Account already exists: " + key);
        }
        User user = new User(name.trim(), key, password, r);
        users.put(key, user);
        if (usersFile != null) {
            try {
                FileHelper.saveUsers(usersFile, users.values());
            } catch (IOException e) {
                users.remove(key);
                throw new SupifyException("Could not save user: " + e.getMessage(), e);
            }
        }
        return user;
    }

    public synchronized User login(String email, String password) throws SupifyException {
        if (email == null || password == null) {
            throw new SupifyException("Email and password are required.");
        }
        User user = users.get(email.trim().toLowerCase());
        if (user == null || !user.getPassword().equals(password)) {
            throw new SupifyException("Invalid email or password.");
        }
        return user;
    }

    public synchronized boolean isDbEnabled() {
        return dbEnabled;
    }

    private void syncIdCounter(String id) {
        if (id == null) {
            return;
        }
        int dash = id.lastIndexOf('-');
        if (dash >= 0 && dash + 1 < id.length()) {
            try {
                int num = Integer.parseInt(id.substring(dash + 1));
                if (num > idCounter) {
                    idCounter = num;
                }
            } catch (NumberFormatException ignored) {
            }
        }
    }

    public synchronized String nextId(String prefix) {
        idCounter++;
        return prefix + "-" + idCounter;
    }

    public synchronized String nextSupplierId() {
        supplierCounter++;
        return "SUP-" + supplierCounter;
    }

    public synchronized Supplier save(Supplier supplier) {
        suppliers.put(supplier.getId(), supplier);
        if (supplier.getId() != null && supplier.getId().startsWith("SUP-")) {
            try {
                int num = Integer.parseInt(supplier.getId().substring(4));
                if (num > supplierCounter) {
                    supplierCounter = num;
                }
            } catch (NumberFormatException ignored) {
            }
        }
        return supplier;
    }

    public synchronized Supplier findById(String id) {
        return suppliers.get(id);
    }

    public synchronized List<Supplier> findAll() {
        return new ArrayList<>(suppliers.values());
    }

    public synchronized long count() {
        return suppliers.size();
    }

    // Supplier CRUD methods (add, update, delete)
    public synchronized Supplier addSupplier(String name, String city, String category,
                                             int capacityPerMonth, int moq, String leadTime) throws SupifyException {
        if (name == null || name.trim().isEmpty()) {
            throw new SupifyException("Supplier name cannot be empty.");
        }
        if (city == null || city.trim().isEmpty()) {
            throw new SupifyException("City cannot be empty.");
        }
        if (category == null || category.trim().isEmpty()) {
            throw new SupifyException("Category cannot be empty.");
        }
        if (capacityPerMonth <= 0) {
            throw new SupifyException("Monthly capacity must be greater than 0.");
        }
        if (moq <= 0) {
            throw new SupifyException("MOQ must be greater than 0.");
        }

        String cleanLead = (leadTime == null || leadTime.trim().isEmpty()) ? "14 days" : leadTime.trim();
        Supplier supplier = new Supplier(
                nextSupplierId(), name.trim(), city.trim(), category.trim(),
                capacityPerMonth, moq, cleanLead);
        if (dbEnabled) {
            try {
                DbHelper.insertSupplier(supplier);
            } catch (SQLException e) {
                throw new SupifyException("MySQL insert failed: " + e.getMessage(), e);
            }
        }
        return save(supplier);
    }

    public synchronized Supplier updateSupplier(String id, String name, String city, String category,
                                                int capacityPerMonth, int moq, String leadTime) throws SupifyException {
        Supplier s = suppliers.get(id);
        if (s == null) {
            throw new SupifyException("Supplier not found: " + id);
        }
        String newName = (name != null && !name.trim().isEmpty()) ? name.trim() : s.getName();
        String newCity = (city != null && !city.trim().isEmpty()) ? city.trim() : s.getCity();
        String newCat = (category != null && !category.trim().isEmpty()) ? category.trim() : s.getCategory();
        int newCap = (capacityPerMonth > 0) ? capacityPerMonth : s.getCapacityPerMonth();
        int newMoq = (moq > 0) ? moq : s.getMoq();
        String newLead = (leadTime != null && !leadTime.trim().isEmpty()) ? leadTime.trim() : s.getLeadTime();

        if (dbEnabled) {
            try {
                DbHelper.updateSupplier(new Supplier(id, newName, newCity, newCat, newCap, newMoq, newLead));
            } catch (SQLException e) {
                throw new SupifyException("MySQL update failed: " + e.getMessage(), e);
            }
        }
        s.setName(newName);
        s.setCity(newCity);
        s.setCategory(newCat);
        s.setCapacityPerMonth(newCap);
        s.setMoq(newMoq);
        s.setLeadTime(newLead);
        return s;
    }

    public synchronized boolean deleteSupplier(String id) {
        if (!suppliers.containsKey(id)) {
            return false;
        }
        if (dbEnabled) {
            try {
                DbHelper.deleteSupplier(id);
            } catch (SQLException e) {
                System.err.println("MySQL delete failed: " + e.getMessage());
                return false;
            }
        }
        suppliers.remove(id);

        List<String> deadClaimIds = new ArrayList<>();
        for (Claim c : claims.values()) {
            if (c.getSupplierId().equals(id)) {
                deadClaimIds.add(c.getId());
            }
        }
        for (String claimId : deadClaimIds) {
            claims.remove(claimId);
        }
        for (int i = evidences.size() - 1; i >= 0; i--) {
            if (deadClaimIds.contains(evidences.get(i).getClaimId())) {
                evidences.remove(i);
            }
        }
        for (int i = checks.size() - 1; i >= 0; i--) {
            if (deadClaimIds.contains(checks.get(i).getClaimId())) {
                checks.remove(i);
            }
        }

        List<String> deadAttIds = new ArrayList<>();
        for (Attestation a : attestations.values()) {
            if (deadClaimIds.contains(a.getClaimId())) {
                deadAttIds.add(a.getId());
            }
        }
        for (String attId : deadAttIds) {
            attestations.remove(attId);
        }
        return true;
    }

    // Tries MySQL JDBC first; falls back cleanly to CSV/sample data if MySQL is unreachable
    public synchronized String loadStartupDataWithJdbc(File csvFile) {
        try {
            return loadFromDatabase();
        } catch (SQLException e) {
            dbEnabled = false;
            return loadStartupData(csvFile) + " (MySQL offline — using CSV fallback)";
        }
    }

    // Loads all 5 existing MySQL tables using a single connection
    public synchronized String loadFromDatabase() throws SQLException {
        List<Supplier> dbSuppliers;
        List<Claim> dbClaims;
        List<Evidence> dbEvidence;
        List<VerificationCheck> dbChecks;
        List<Attestation> dbAttestations;
        try (Connection conn = DbHelper.getConnection()) {
            dbSuppliers = DbHelper.findAllSuppliers(conn);
            dbClaims = DbHelper.findAllClaims(conn);
            dbEvidence = DbHelper.findAllEvidence(conn);
            dbChecks = DbHelper.findAllChecks(conn);
            dbAttestations = DbHelper.findAllAttestations(conn);
        }

        suppliers.clear();
        claims.clear();
        evidences.clear();
        checks.clear();
        attestations.clear();
        alerts.clear();
        idCounter = 100;
        supplierCounter = 0;

        for (Supplier s : dbSuppliers) {
            save(s);
        }
        for (Claim c : dbClaims) {
            claims.put(c.getId(), c);
            syncIdCounter(c.getId());
        }
        for (Evidence e : dbEvidence) {
            evidences.add(e);
            syncIdCounter(e.getId());
        }
        for (VerificationCheck chk : dbChecks) {
            checks.add(chk);
            syncIdCounter(chk.getId());
        }
        for (Attestation att : dbAttestations) {
            attestations.put(att.getId(), att);
            syncIdCounter(att.getId());
        }

        dbEnabled = true;
        return "Connected to MySQL (JDBC): loaded " + suppliers.size() + " suppliers, "
                + claims.size() + " claims, " + attestations.size() + " attestations.";
    }

    // Loads saved CSV suppliers on startup (or seeds sample data on first run)
    public synchronized String loadStartupData(File csvFile) {
        if (csvFile == null || !csvFile.exists()) {
            loadSampleData();
            if (csvFile != null) {
                try {
                    FileHelper.exportToCsv(csvFile, findAll());
                } catch (IOException ignored) {
                }
            }
            return "Loaded " + count() + " sample suppliers (new catalog created).";
        }

        try {
            List<Supplier> saved = FileHelper.importFromCsv(csvFile);
            loadSampleData();

            List<String> savedIds = new ArrayList<>();
            for (Supplier s : saved) {
                savedIds.add(s.getId());
            }

            for (Supplier existing : findAll()) {
                if (!savedIds.contains(existing.getId())) {
                    deleteSupplier(existing.getId());
                }
            }

            for (Supplier s : saved) {
                save(s);
                if (!getClaimsForSupplier(s.getId()).isEmpty()) {
                    recalculateTrust(s.getId());
                }
            }
            return "Loaded " + count() + " suppliers from " + csvFile.getPath() + ".";
        } catch (IOException e) {
            loadSampleData();
            return "CSV read failed (" + e.getMessage() + "). Loaded " + count() + " sample suppliers.";
        }
    }

    // Resets memory and CSV back to the 5 default sample suppliers
    public synchronized void resetToSampleData(File csvFile) {
        dbEnabled = false;
        suppliers.clear();
        claims.clear();
        evidences.clear();
        checks.clear();
        attestations.clear();
        alerts.clear();
        idCounter = 100;
        supplierCounter = 5;

        loadSampleData();
        if (csvFile != null) {
            try {
                FileHelper.exportToCsv(csvFile, findAll());
            } catch (IOException ignored) {
            }
        }
    }

    public synchronized List<Claim> getClaimsForSupplier(String supplierId) {
        List<Claim> result = new ArrayList<>();
        for (Claim c : claims.values()) {
            if (c.getSupplierId().equals(supplierId)) {
                result.add(c);
            }
        }
        return result;
    }

    public synchronized List<Claim> getPendingClaims() {
        List<Claim> result = new ArrayList<>();
        for (Claim c : claims.values()) {
            if ("SUBMITTED".equals(c.getStatus())) {
                result.add(c);
            }
        }
        return result;
    }

    // Filters pending claims by supplier, pillar, and renewal status
    public synchronized List<Claim> filterPendingClaims(String supplierId, String pillar, boolean renewalsOnly) {
        List<Claim> result = new ArrayList<>();
        for (Claim c : getPendingClaims()) {
            boolean matchesSupplier = supplierId == null || supplierId.trim().isEmpty()
                    || c.getSupplierId().equalsIgnoreCase(supplierId.trim());
            boolean matchesPillar = pillar == null || pillar.trim().isEmpty()
                    || c.getPillar().equalsIgnoreCase(pillar.trim());
            boolean matchesRenewal = !renewalsOnly || c.getPreviousClaimId() != null;

            if (matchesSupplier && matchesPillar && matchesRenewal) {
                result.add(c);
            }
        }
        return result;
    }

    public synchronized List<Evidence> getEvidenceForClaim(String claimId) {
        List<Evidence> result = new ArrayList<>();
        for (Evidence e : evidences) {
            if (e.getClaimId().equals(claimId)) {
                result.add(e);
            }
        }
        return result;
    }

    public synchronized List<VerificationCheck> getChecksForClaim(String claimId) {
        List<VerificationCheck> result = new ArrayList<>();
        for (VerificationCheck c : checks) {
            if (c.getClaimId().equals(claimId)) {
                result.add(c);
            }
        }
        return result;
    }

    public synchronized Attestation getActiveAttestationForClaim(String claimId) {
        for (Attestation a : attestations.values()) {
            if (a.getClaimId().equals(claimId) && "ACTIVE".equals(a.getState())) {
                return a;
            }
        }
        return null;
    }

    public synchronized List<Attestation> getAttestationsForClaim(String claimId) {
        List<Attestation> result = new ArrayList<>();
        for (Attestation a : attestations.values()) {
            if (a.getClaimId().equals(claimId)) {
                result.add(a);
            }
        }
        result.sort((a, b) -> a.getVerifiedAt().compareTo(b.getVerifiedAt()));
        return result;
    }

    public synchronized List<Claim> getRenewalCandidates(String supplierId, int days) {
        List<Claim> result = new ArrayList<>();
        LocalDateTime cutoff = LocalDateTime.now().plusDays(Math.max(0, days));
        for (Claim claim : getClaimsForSupplier(supplierId)) {
            Attestation latest = null;
            for (Attestation att : attestations.values()) {
                if (claim.getId().equals(att.getClaimId())
                        && (latest == null || att.getVerifiedAt().isAfter(latest.getVerifiedAt()))) {
                    latest = att;
                }
            }
            if (latest == null || "REVOKED".equals(latest.getState())) {
                continue;
            }
            boolean renewed = false;
            for (Claim candidate : claims.values()) {
                if (claim.getId().equals(candidate.getPreviousClaimId())
                        && !"REJECTED".equals(candidate.getStatus())) {
                    renewed = true;
                    break;
                }
            }
            if (!renewed && ("EXPIRED".equals(latest.getState())
                    || !latest.getValidUntil().isAfter(cutoff))) {
                result.add(claim);
            }
        }
        return result;
    }

    public synchronized Claim renewClaim(String claimId, String value, String docTitle,
                                         String docType, String filePath) throws SupifyException {
        Claim previous = claims.get(claimId);
        if (previous == null) {
            throw new SupifyException("Claim not found: " + claimId);
        }
        if (!getRenewalCandidates(previous.getSupplierId(), 30).contains(previous)) {
            throw new SupifyException("Claim is not expiring within 30 days or has already been renewed.");
        }
        if (value == null || value.trim().isEmpty()) {
            throw new SupifyException("Updated claim value cannot be empty.");
        }
        if (docTitle == null || docTitle.trim().isEmpty()) {
            throw new SupifyException("Updated proof title cannot be empty.");
        }

        Claim renewal = new Claim(nextId("CLM"), previous.getSupplierId(), previous.getClaimTypeKey(),
                previous.getLabel(), previous.getPillar(), value.trim(), previous.getId());
        Evidence evidence = new Evidence(nextId("EVD"), renewal.getId(), docTitle.trim(), docType, filePath);
        if (dbEnabled) {
            try {
                DbHelper.saveClaimWithEvidence(renewal, evidence);
            } catch (SQLException e) {
                throw new SupifyException("MySQL renewal insert failed: " + e.getMessage(), e);
            }
        }
        claims.put(renewal.getId(), renewal);
        evidences.add(evidence);
        return renewal;
    }

    // Loads 5 sample suppliers, claims, proof files, and a 30s demo timer
    public void loadSampleData() {
        save(new Supplier("SUP-1", "Aravind Fasteners Pvt Ltd", "Coimbatore", "Fasteners", 50000, 1000, "14 days"));
        save(new Supplier("SUP-2", "Monarch Industrial Assemblies", "Pune", "Sheet Metal", 12000, 200, "21 days"));
        save(new Supplier("SUP-3", "Kavach Safety Systems", "Ahmedabad", "Safety Equipment", 25000, 500, "10 days"));
        save(new Supplier("SUP-4", "Suryodaya Solar Tech", "Jaipur", "Solar Structures", 80000, 2500, "18 days"));
        save(new Supplier("SUP-5", "Bharat Forgings Co", "Rajkot", "Forgings", 15000, 300, "15 days"));

        try {
            Claim c1 = submitClaim("SUP-1", "gst", "GSTIN Active", "IDENTITY", "33AABCA1234F1Z8", "GST Cert", "PDF", "gst.pdf");
            Claim c2 = submitClaim("SUP-1", "incorp", "MCA Corporate Filing", "LEGAL", "CIN-U2899TN", "COI Cert", "PDF", "coi.pdf");
            Claim c3 = submitClaim("SUP-1", "iso_9001", "ISO 9001 Quality", "QUALITY", "QA-98421", "ISO PDF", "PDF", "iso.pdf");
            Claim c4 = submitClaim("SUP-1", "capacity_cap", "50T/mo Cold Heading Capacity", "CAPABILITY", "50000 kg/mo", "Factory Report", "SITE_REPORT", "site.pdf");

            verifyClaim(c1.getId(), "API-Adapter", VerificationMethod.THIRD_PARTY_API, true, "GST portal active", 86400);
            verifyClaim(c2.getId(), "Verifier-01", VerificationMethod.DOCUMENT_REVIEW, true, "MCA verified", 86400);
            verifyClaim(c3.getId(), "Auditor-01", VerificationMethod.HUMAN_AUDIT, true, "ISO audit passed", 86400);
            verifyClaim(c4.getId(), "Auditor-Chennai", VerificationMethod.SITE_VISIT, true, "Inspected 4 headers", 30);

            Claim c5 = submitClaim("SUP-2", "gst", "GSTIN Active", "IDENTITY", "27AABCM9911K1Z1", "GST Cert", "PDF", "m_gst.pdf");
            Claim c6 = submitClaim("SUP-2", "incorp", "Factory License", "LEGAL", "MH-FAC-441", "License PDF", "PDF", "m_lic.pdf");
            Claim c7 = submitClaim("SUP-2", "quality_audit", "AS9100 Audit", "QUALITY", "AS9100D", "Audit Report", "SITE_REPORT", "m_as.pdf");
            verifyClaim(c5.getId(), "API-Adapter", VerificationMethod.THIRD_PARTY_API, true, "GST active", 86400);
            verifyClaim(c6.getId(), "Auditor-02", VerificationMethod.HUMAN_AUDIT, true, "Factory license valid", 86400);
            verifyClaim(c7.getId(), "Auditor-Pune", VerificationMethod.SITE_VISIT, true, "On-site audit passed", 86400);
            submitClaim("SUP-2", "iso_14001", "ISO 14001 Environmental", "COMPLIANCE", "ENV-2026", "ISO 14001 PDF", "PDF", "iso14001.pdf");

            Claim c8 = submitClaim("SUP-3", "gst", "GSTIN Active", "IDENTITY", "24AABCK1102M1Z3", "GST PDF", "PDF", "k_gst.pdf");
            Claim c9 = submitClaim("SUP-3", "legal_reg", "Trade License", "LEGAL", "GJ-2026-88", "License PDF", "PDF", "k_lic.pdf");
            verifyClaim(c8.getId(), "Verifier-01", VerificationMethod.DOCUMENT_REVIEW, true, "GST verified", 86400);
            verifyClaim(c9.getId(), "Verifier-01", VerificationMethod.THIRD_PARTY_API, true, "Trade registry matched", 86400);

            Claim c10 = submitClaim("SUP-4", "gst", "GSTIN Active", "IDENTITY", "08AABCS8821D1Z9", "GST PDF", "PDF", "s_gst.pdf");
            verifyClaim(c10.getId(), "Verifier-01", VerificationMethod.DOCUMENT_REVIEW, true, "GST valid", 86400);

            submitClaim("SUP-5", "self_cap", "15T Forging Claim", "QUALITY", "Self Declared", "Brochure", "PDF", "b_brochure.pdf");
        } catch (SupifyException e) {
            System.err.println("Seed error: " + e.getMessage());
        }
    }

    // Searches and sorts suppliers using a loop and lambda Comparator
    public List<Supplier> search(String keyword, TrustBand minBand, String sortBy) {
        String q = (keyword == null) ? "" : keyword.trim().toLowerCase();
        List<Supplier> result = new ArrayList<>();

        for (Supplier s : findAll()) {
            boolean matchesKeyword = q.isEmpty()
                    || s.getName().toLowerCase().contains(q)
                    || s.getCity().toLowerCase().contains(q)
                    || s.getCategory().toLowerCase().contains(q);
            boolean matchesBand = minBand == null || s.getTrustBand().getLevel() >= minBand.getLevel();
            if (matchesKeyword && matchesBand) {
                result.add(s);
            }
        }

        result.sort(getComparator(sortBy));
        return result;
    }

    public List<String> getAllCategories() {
        List<String> categories = new ArrayList<>();
        for (Supplier s : findAll()) {
            if (!categories.contains(s.getCategory())) {
                categories.add(s.getCategory());
            }
        }
        Collections.sort(categories);
        return categories;
    }

    // Counts suppliers in each TrustBand using EnumMap
    public synchronized Map<TrustBand, Integer> getTrustBandCounts() {
        Map<TrustBand, Integer> counts = new EnumMap<>(TrustBand.class);
        for (TrustBand band : TrustBand.values()) {
            counts.put(band, 0);
        }
        for (Supplier s : suppliers.values()) {
            TrustBand band = s.getTrustBand();
            counts.put(band, counts.get(band) + 1);
        }
        return counts;
    }

    // Collects unique supplier cities using HashSet (automatically avoids duplicates)
    public synchronized Set<String> getAllCities() {
        Set<String> cities = new HashSet<>();
        for (Supplier s : suppliers.values()) {
            cities.add(s.getCity());
        }
        return cities;
    }

    private Comparator<Supplier> getComparator(String sortBy) {
        if ("capacity".equalsIgnoreCase(sortBy)) {
            return (a, b) -> Integer.compare(b.getCapacityPerMonth(), a.getCapacityPerMonth());
        }
        if ("name".equalsIgnoreCase(sortBy)) {
            return (a, b) -> a.getName().compareToIgnoreCase(b.getName());
        }
        return (a, b) -> Double.compare(b.getTrustScore(), a.getTrustScore());
    }

    public synchronized Claim findDuplicateClaim(String supplierId, String claimTypeKey, String value) {
        for (Claim claim : claims.values()) {
            if (supplierId.equals(claim.getSupplierId())
                    && claimTypeKey.equalsIgnoreCase(claim.getClaimTypeKey())
                    && value.trim().equalsIgnoreCase(claim.getValue().trim())) {
                return claim;
            }
        }
        return null;
    }

    // Supplier action: creates a SUBMITTED claim and optional evidence (no attestation)
    public synchronized Claim submitClaim(String supplierId, String claimTypeKey, String label, String pillar,
                                          String value, String docTitle, String docType, String filePath) throws SupifyException {
        if (findById(supplierId) == null) {
            throw new SupifyException("Supplier not found: " + supplierId);
        }
        if (label == null || label.trim().isEmpty()) {
            throw new SupifyException("Claim label cannot be empty.");
        }

        Claim claim = new Claim(nextId("CLM"), supplierId, claimTypeKey, label, pillar, value);
        Evidence evidence = null;
        if (docTitle != null && !docTitle.trim().isEmpty()) {
            evidence = new Evidence(nextId("EVD"), claim.getId(), docTitle, docType, filePath);
        }

        if (dbEnabled) {
            try {
                DbHelper.saveClaimWithEvidence(claim, evidence);
            } catch (SQLException e) {
                throw new SupifyException("MySQL claim insert failed: " + e.getMessage(), e);
            }
        }

        claims.put(claim.getId(), claim);
        if (evidence != null) {
            evidences.add(evidence);
        }
        return claim;
    }

    // Verifier action: records VerificationCheck, creates Attestation if approved, updates trust
    public synchronized VerificationCheck verifyClaim(String claimId, String verifierName,
                                                      VerificationMethod method, boolean approved,
                                                      String note, int validSeconds) throws SupifyException {
        Claim claim = claims.get(claimId);
        if (claim == null) {
            throw new SupifyException("Claim not found: " + claimId);
        }
        if (note == null || note.trim().isEmpty()) {
            throw new SupifyException("Verifier note is required.");
        }

        String outcome = approved ? "PASS" : "FAIL";
        VerificationCheck check = new VerificationCheck(
                nextId("CHK"), claimId, method, outcome, verifierName, note);
        Attestation attestation = approved
                ? new Attestation(nextId("ATT"), claimId, check.getId(), method, validSeconds)
                : null;
        String newStatus = approved ? "VERIFIED" : "REJECTED";

        if (dbEnabled) {
            try {
                DbHelper.saveVerification(check, attestation, verifierName, newStatus);
            } catch (SQLException e) {
                throw new SupifyException("MySQL verification save failed: " + e.getMessage(), e);
            }
        }

        checks.add(check);
        if (attestation != null) {
            attestations.put(attestation.getId(), attestation);
        }
        claim.setStatus(newStatus);

        recalculateTrust(claim.getSupplierId());
        return check;
    }

    // Recalculates trust band and score using only active attestations
    public synchronized void recalculateTrust(String supplierId) {
        Supplier supplier = suppliers.get(supplierId);
        if (supplier == null) {
            return;
        }

        double total = 0.0;
        int activeCount = 0;
        boolean hasIdentity = false;
        boolean hasLegal = false;
        boolean hasAudit = false;

        for (Claim claim : getClaimsForSupplier(supplierId)) {
            Attestation att = getActiveAttestationForClaim(claim.getId());
            if (att != null) {
                total += att.getMethod().getScore();
                activeCount++;

                if ("IDENTITY".equalsIgnoreCase(claim.getPillar())) {
                    hasIdentity = true;
                }
                if ("LEGAL".equalsIgnoreCase(claim.getPillar())) {
                    hasLegal = true;
                }
                String methodName = att.getMethod().name();
                if ("HUMAN_AUDIT".equals(methodName) || "SITE_VISIT".equals(methodName)) {
                    hasAudit = true;
                }
            }
        }

        double avgScore = 0.0;
        if (activeCount > 0) {
            avgScore = Math.min(1.0, total / Math.max(3, activeCount));
        }

        TrustBand band;
        if (!hasIdentity) {
            band = TrustBand.UNVERIFIED;
            avgScore = Math.min(avgScore, 0.30);
        } else if (!hasLegal) {
            band = TrustBand.BASIC;
            avgScore = Math.min(avgScore, 0.65);
        } else if (hasAudit && avgScore >= 0.85) {
            band = TrustBand.AUDITED;
        } else {
            band = TrustBand.VERIFIED;
        }

        supplier.setTrustBand(band);
        supplier.setTrustScore(avgScore);
        if (dbEnabled) {
            try {
                DbHelper.updateSupplierTrust(supplier);
            } catch (SQLException e) {
                System.err.println("MySQL trust update failed: " + e.getMessage());
            }
        }
    }

    // Expires overdue badges, updates claim status, recalculates trust, and saves alerts
    public synchronized void checkExpiredAttestations() {
        for (Attestation att : attestations.values()) {
            if (att.expireIfNeeded()) {
                Claim claim = claims.get(att.getClaimId());
                if (claim != null) {
                    claim.setStatus("EXPIRED");
                    if (dbEnabled) {
                        try {
                            DbHelper.expireAttestation(att.getId(), claim.getId());
                        } catch (SQLException e) {
                            System.err.println("MySQL expiry update failed: " + e.getMessage());
                        }
                    }
                    recalculateTrust(claim.getSupplierId());
                    alerts.add("Attestation " + att.getId() + " expired for '"
                            + claim.getLabel() + "' (" + claim.getSupplierId() + ")");
                }
            }
        }
    }

    public synchronized List<String> getAndClearAlerts() {
        List<String> copy = new ArrayList<>(alerts);
        alerts.clear();
        return copy;
    }

    public synchronized List<String> getExpiryHintsForSupplier(String supplierId) {
        List<String> hints = new ArrayList<>();
        if (supplierId == null) {
            return hints;
        }
        for (Attestation att : attestations.values()) {
            if (!"EXPIRED".equals(att.getState())) {
                continue;
            }
            Claim claim = claims.get(att.getClaimId());
            if (claim != null && supplierId.equals(claim.getSupplierId())) {
                hints.add("Attestation " + att.getId() + " expired for '"
                        + claim.getLabel() + "' (" + claim.getSupplierId() + ")");
            }
        }
        return hints;
    }

    public synchronized List<String> getExpiryHintsForSuppliers(List<Supplier> targets) {
        List<String> hints = new ArrayList<>();
        if (targets == null) {
            return hints;
        }
        List<String> seenIds = new ArrayList<>();
        for (Supplier s : targets) {
            if (s != null && !seenIds.contains(s.getId())) {
                seenIds.add(s.getId());
                hints.addAll(getExpiryHintsForSupplier(s.getId()));
            }
        }
        return hints;
    }
}
