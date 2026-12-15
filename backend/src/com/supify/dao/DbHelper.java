package com.supify.dao;

import com.supify.model.Attestation;
import com.supify.model.Claim;
import com.supify.model.Evidence;
import com.supify.model.Supplier;
import com.supify.model.TrustBand;
import com.supify.model.VerificationCheck;
import com.supify.model.VerificationMethod;
import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;

// Minimal JDBC helper for the 5 existing MySQL tables (supplier, claim, evidence, verification_check, attestation)
public class DbHelper {
    private static final String URL = env("SUPIFY_DB_URL", "jdbc:mysql://localhost:3306/supify");
    private static final String USER = env("SUPIFY_DB_USER", "root");
    private static final String PASS = env("SUPIFY_DB_PASSWORD", "");

    // shortcut: uses DriverManager per call (no pool); fine for single-user CLI, add HikariCP if serving concurrent HTTP traffic
    public static Connection getConnection() throws SQLException {
        DriverManager.setLoginTimeout(3);
        return DriverManager.getConnection(URL, USER, PASS);
    }

    public static boolean isAvailable() {
        try (Connection c = getConnection()) {
            return c.isValid(2);
        } catch (SQLException e) {
            return false;
        }
    }

    // --- Read all 5 tables ---

    public static List<Supplier> findAllSuppliers() throws SQLException {
        List<Supplier> list = new ArrayList<>();
        try (Connection c = getConnection();
             PreparedStatement ps = c.prepareStatement("SELECT * FROM supplier ORDER BY id");
             ResultSet rs = ps.executeQuery()) {
            while (rs.next()) {
                Supplier s = new Supplier(rs.getString("id"), rs.getString("name"), rs.getString("city"),
                        rs.getString("category"), rs.getInt("capacity_per_month"),
                        rs.getInt("moq"), rs.getString("lead_time"));
                s.setTrustBand(TrustBand.valueOf(rs.getString("trust_band")));
                s.setTrustScore(rs.getDouble("trust_score"));
                list.add(s);
            }
        }
        return list;
    }

    public static List<Claim> findAllClaims() throws SQLException {
        List<Claim> list = new ArrayList<>();
        try (Connection c = getConnection();
             PreparedStatement ps = c.prepareStatement("SELECT * FROM claim ORDER BY id");
             ResultSet rs = ps.executeQuery()) {
            while (rs.next()) {
                Claim clm = new Claim(rs.getString("id"), rs.getString("supplier_id"),
                        rs.getString("claim_type_key"), rs.getString("label"),
                        rs.getString("pillar"), rs.getString("asserted_value"));
                clm.setStatus(rs.getString("status"));
                list.add(clm);
            }
        }
        return list;
    }

    public static List<Evidence> findAllEvidence() throws SQLException {
        List<Evidence> list = new ArrayList<>();
        try (Connection c = getConnection();
             PreparedStatement ps = c.prepareStatement("SELECT * FROM evidence ORDER BY id");
             ResultSet rs = ps.executeQuery()) {
            while (rs.next()) {
                list.add(new Evidence(rs.getString("id"), rs.getString("claim_id"),
                        rs.getString("title"), rs.getString("kind"), rs.getString("storage_ref")));
            }
        }
        return list;
    }

    public static List<VerificationCheck> findAllChecks() throws SQLException {
        List<VerificationCheck> list = new ArrayList<>();
        try (Connection c = getConnection();
             PreparedStatement ps = c.prepareStatement("SELECT * FROM verification_check ORDER BY id");
             ResultSet rs = ps.executeQuery()) {
            while (rs.next()) {
                Timestamp ts = rs.getTimestamp("performed_at");
                list.add(new VerificationCheck(rs.getString("id"), rs.getString("claim_id"),
                        VerificationMethod.valueOf(rs.getString("method")), rs.getString("outcome"),
                        rs.getString("performed_by"), rs.getString("rationale"),
                        ts != null ? ts.toLocalDateTime() : LocalDateTime.now()));
            }
        }
        return list;
    }

    public static List<Attestation> findAllAttestations() throws SQLException {
        List<Attestation> list = new ArrayList<>();
        try (Connection c = getConnection();
             PreparedStatement ps = c.prepareStatement("SELECT * FROM attestation ORDER BY id");
             ResultSet rs = ps.executeQuery()) {
            while (rs.next()) {
                Timestamp v = rs.getTimestamp("verified_at");
                Timestamp u = rs.getTimestamp("valid_until");
                list.add(new Attestation(rs.getString("id"), rs.getString("claim_id"),
                        rs.getString("source_check_id"), VerificationMethod.valueOf(rs.getString("method")),
                        v != null ? v.toLocalDateTime() : LocalDateTime.now(),
                        u != null ? u.toLocalDateTime() : null, rs.getString("state")));
            }
        }
        return list;
    }

    // --- Write operations ---

    public static void insertSupplier(Supplier s) throws SQLException {
        exec("INSERT INTO supplier (id, name, city, category, capacity_per_month, moq, lead_time, trust_band, trust_score) VALUES (?,?,?,?,?,?,?,?,?)",
                s.getId(), s.getName(), s.getCity(), s.getCategory(), s.getCapacityPerMonth(),
                s.getMoq(), s.getLeadTime(), s.getTrustBand().name(), s.getTrustScore());
    }

    public static void updateSupplier(Supplier s) throws SQLException {
        exec("UPDATE supplier SET name=?, city=?, category=?, capacity_per_month=?, moq=?, lead_time=? WHERE id=?",
                s.getName(), s.getCity(), s.getCategory(), s.getCapacityPerMonth(),
                s.getMoq(), s.getLeadTime(), s.getId());
    }

    public static void updateSupplierTrust(Supplier s) throws SQLException {
        exec("UPDATE supplier SET trust_band=?, trust_score=? WHERE id=?",
                s.getTrustBand().name(), s.getTrustScore(), s.getId());
    }

    public static boolean deleteSupplier(String supplierId) throws SQLException {
        // Delete attestations first because attestation.source_check_id has ON DELETE RESTRICT
        try (Connection c = getConnection()) {
            c.setAutoCommit(false);
            try (PreparedStatement p1 = c.prepareStatement(
                         "DELETE FROM attestation WHERE claim_id IN (SELECT id FROM claim WHERE supplier_id=?)");
                 PreparedStatement p2 = c.prepareStatement("DELETE FROM supplier WHERE id=?")) {
                p1.setString(1, supplierId);
                p1.executeUpdate();
                p2.setString(1, supplierId);
                int rows = p2.executeUpdate();
                c.commit();
                return rows > 0;
            } catch (SQLException e) {
                c.rollback();
                throw e;
            }
        }
    }

    public static void insertClaim(Claim c) throws SQLException {
        exec("INSERT INTO claim (id, supplier_id, claim_type_key, label, pillar, asserted_value, status) VALUES (?,?,?,?,?,?,?)",
                c.getId(), c.getSupplierId(), c.getClaimTypeKey(), c.getLabel(),
                c.getPillar(), c.getValue(), c.getStatus());
    }

    public static void updateClaimStatus(String claimId, String status) throws SQLException {
        exec("UPDATE claim SET status=? WHERE id=?", status, claimId);
    }

    public static void insertEvidence(Evidence e) throws SQLException {
        exec("INSERT INTO evidence (id, claim_id, title, kind, storage_ref) VALUES (?,?,?,?,?)",
                e.getId(), e.getClaimId(), e.getTitle(), e.getDocType(), e.getFilePath());
    }

    public static void insertCheck(VerificationCheck chk) throws SQLException {
        exec("INSERT INTO verification_check (id, claim_id, method, outcome, performed_by, rationale, performed_at) VALUES (?,?,?,?,?,?,?)",
                chk.getId(), chk.getClaimId(), chk.getMethod().name(), chk.getOutcome(),
                chk.getVerifierName(), chk.getNote(), Timestamp.valueOf(chk.getCheckedAt()));
    }

    public static void insertAttestation(Attestation a, String issuedBy) throws SQLException {
        exec("INSERT INTO attestation (id, claim_id, source_check_id, method, verified_at, valid_until, state, issued_by) VALUES (?,?,?,?,?,?,?,?)",
                a.getId(), a.getClaimId(), a.getCheckId(), a.getMethod().name(),
                Timestamp.valueOf(a.getVerifiedAt()),
                a.getValidUntil() != null ? Timestamp.valueOf(a.getValidUntil()) : null,
                a.getState(), issuedBy != null ? issuedBy : "Verifier-01");
    }

    public static void updateAttestationState(String attestationId, String state) throws SQLException {
        exec("UPDATE attestation SET state=? WHERE id=?", state, attestationId);
    }

    private static void exec(String sql, Object... params) throws SQLException {
        try (Connection c = getConnection(); PreparedStatement ps = c.prepareStatement(sql)) {
            for (int i = 0; i < params.length; i++) {
                ps.setObject(i + 1, params[i]);
            }
            ps.executeUpdate();
        }
    }

    private static String env(String key, String fallback) {
        String val = System.getenv(key);
        return (val == null || val.trim().isEmpty()) ? fallback : val.trim();
    }
}
