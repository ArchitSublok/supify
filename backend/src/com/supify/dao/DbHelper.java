package com.supify.dao;

import com.supify.model.Attestation;
import com.supify.model.Claim;
import com.supify.model.Evidence;
import com.supify.model.Supplier;
import com.supify.model.TrustBand;
import com.supify.model.VerificationCheck;
import com.supify.model.VerificationMethod;
import java.io.File;
import java.io.FileInputStream;
import java.io.IOException;
import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Properties;

// Simple JDBC helper mapping the 5 existing MySQL tables (supplier, claim, evidence, verification_check, attestation)
public class DbHelper {
    private static final String DEFAULT_URL =
            "jdbc:mysql://localhost:3306/supify?useSSL=false&allowPublicKeyRetrieval=true&serverTimezone=UTC";
    private static final String DEFAULT_USER = "root";
    private static final String DEFAULT_PASSWORD = "";
    private static final File CONFIG_FILE = new File("db.properties");

    private static String lastError = "";

    public static Connection getConnection() throws SQLException {
        Properties props = loadConfig();
        String url = resolve(props, "db.url", "SUPIFY_DB_URL", DEFAULT_URL);
        String user = resolve(props, "db.user", "SUPIFY_DB_USER", DEFAULT_USER);
        String password = resolve(props, "db.password", "SUPIFY_DB_PASSWORD", DEFAULT_PASSWORD);

        DriverManager.setLoginTimeout(3);
        return DriverManager.getConnection(url, user, password);
    }

    public static boolean isAvailable() {
        try (Connection conn = getConnection()) {
            if (conn != null && conn.isValid(2)) {
                lastError = "";
                return true;
            }
            lastError = "Connection validation failed.";
            return false;
        } catch (SQLException e) {
            lastError = e.getMessage();
            return false;
        }
    }

    public static String getLastError() {
        return lastError;
    }

    // --- 1. supplier ---

    public static List<Supplier> findAllSuppliers() throws SQLException {
        String sql = "SELECT id, name, city, category, capacity_per_month, moq, lead_time, trust_band, trust_score "
                + "FROM supplier ORDER BY id";
        List<Supplier> list = new ArrayList<>();
        try (Connection conn = getConnection();
             PreparedStatement ps = conn.prepareStatement(sql);
             ResultSet rs = ps.executeQuery()) {
            while (rs.next()) {
                Supplier s = new Supplier(
                        rs.getString("id"),
                        rs.getString("name"),
                        rs.getString("city"),
                        rs.getString("category"),
                        rs.getInt("capacity_per_month"),
                        rs.getInt("moq"),
                        rs.getString("lead_time")
                );
                s.setTrustBand(TrustBand.valueOf(rs.getString("trust_band")));
                s.setTrustScore(rs.getDouble("trust_score"));
                list.add(s);
            }
        }
        return list;
    }

    public static void insertSupplier(Supplier s) throws SQLException {
        String sql = "INSERT INTO supplier "
                + "(id, name, city, category, capacity_per_month, moq, lead_time, trust_band, trust_score) "
                + "VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)";
        try (Connection conn = getConnection();
             PreparedStatement ps = conn.prepareStatement(sql)) {
            ps.setString(1, s.getId());
            ps.setString(2, s.getName());
            ps.setString(3, s.getCity());
            ps.setString(4, s.getCategory());
            ps.setInt(5, s.getCapacityPerMonth());
            ps.setInt(6, s.getMoq());
            ps.setString(7, s.getLeadTime());
            ps.setString(8, s.getTrustBand().name());
            ps.setDouble(9, s.getTrustScore());
            ps.executeUpdate();
        }
    }

    public static void updateSupplier(Supplier s) throws SQLException {
        String sql = "UPDATE supplier SET name = ?, city = ?, category = ?, "
                + "capacity_per_month = ?, moq = ?, lead_time = ? WHERE id = ?";
        try (Connection conn = getConnection();
             PreparedStatement ps = conn.prepareStatement(sql)) {
            ps.setString(1, s.getName());
            ps.setString(2, s.getCity());
            ps.setString(3, s.getCategory());
            ps.setInt(4, s.getCapacityPerMonth());
            ps.setInt(5, s.getMoq());
            ps.setString(6, s.getLeadTime());
            ps.setString(7, s.getId());
            ps.executeUpdate();
        }
    }

    public static void updateSupplierTrust(Supplier s) throws SQLException {
        String sql = "UPDATE supplier SET trust_band = ?, trust_score = ? WHERE id = ?";
        try (Connection conn = getConnection();
             PreparedStatement ps = conn.prepareStatement(sql)) {
            ps.setString(1, s.getTrustBand().name());
            ps.setDouble(2, s.getTrustScore());
            ps.setString(3, s.getId());
            ps.executeUpdate();
        }
    }

    public static boolean deleteSupplier(String supplierId) throws SQLException {
        String deleteAttestations = "DELETE FROM attestation WHERE claim_id IN "
                + "(SELECT id FROM claim WHERE supplier_id = ?)";
        String deleteSupplier = "DELETE FROM supplier WHERE id = ?";
        try (Connection conn = getConnection()) {
            conn.setAutoCommit(false);
            try (PreparedStatement psAtt = conn.prepareStatement(deleteAttestations);
                 PreparedStatement psSup = conn.prepareStatement(deleteSupplier)) {
                psAtt.setString(1, supplierId);
                psAtt.executeUpdate();

                psSup.setString(1, supplierId);
                int rows = psSup.executeUpdate();
                conn.commit();
                return rows > 0;
            } catch (SQLException e) {
                conn.rollback();
                throw e;
            }
        }
    }

    // --- 2. claim ---

    public static List<Claim> findAllClaims() throws SQLException {
        String sql = "SELECT id, supplier_id, claim_type_key, label, pillar, asserted_value, status "
                + "FROM claim ORDER BY id";
        List<Claim> list = new ArrayList<>();
        try (Connection conn = getConnection();
             PreparedStatement ps = conn.prepareStatement(sql);
             ResultSet rs = ps.executeQuery()) {
            while (rs.next()) {
                Claim c = new Claim(
                        rs.getString("id"),
                        rs.getString("supplier_id"),
                        rs.getString("claim_type_key"),
                        rs.getString("label"),
                        rs.getString("pillar"),
                        rs.getString("asserted_value")
                );
                c.setStatus(rs.getString("status"));
                list.add(c);
            }
        }
        return list;
    }

    public static void insertClaim(Claim c) throws SQLException {
        String sql = "INSERT INTO claim (id, supplier_id, claim_type_key, label, pillar, asserted_value, status) "
                + "VALUES (?, ?, ?, ?, ?, ?, ?)";
        try (Connection conn = getConnection();
             PreparedStatement ps = conn.prepareStatement(sql)) {
            ps.setString(1, c.getId());
            ps.setString(2, c.getSupplierId());
            ps.setString(3, c.getClaimTypeKey());
            ps.setString(4, c.getLabel());
            ps.setString(5, c.getPillar());
            ps.setString(6, c.getValue());
            ps.setString(7, c.getStatus());
            ps.executeUpdate();
        }
    }

    public static void updateClaimStatus(String claimId, String status) throws SQLException {
        String sql = "UPDATE claim SET status = ? WHERE id = ?";
        try (Connection conn = getConnection();
             PreparedStatement ps = conn.prepareStatement(sql)) {
            ps.setString(1, status);
            ps.setString(2, claimId);
            ps.executeUpdate();
        }
    }

    // --- 3. evidence ---

    public static List<Evidence> findAllEvidence() throws SQLException {
        String sql = "SELECT id, claim_id, title, kind, storage_ref FROM evidence ORDER BY id";
        List<Evidence> list = new ArrayList<>();
        try (Connection conn = getConnection();
             PreparedStatement ps = conn.prepareStatement(sql);
             ResultSet rs = ps.executeQuery()) {
            while (rs.next()) {
                list.add(new Evidence(
                        rs.getString("id"),
                        rs.getString("claim_id"),
                        rs.getString("title"),
                        rs.getString("kind"),
                        rs.getString("storage_ref")
                ));
            }
        }
        return list;
    }

    public static void insertEvidence(Evidence e) throws SQLException {
        String sql = "INSERT INTO evidence (id, claim_id, title, kind, storage_ref) VALUES (?, ?, ?, ?, ?)";
        try (Connection conn = getConnection();
             PreparedStatement ps = conn.prepareStatement(sql)) {
            ps.setString(1, e.getId());
            ps.setString(2, e.getClaimId());
            ps.setString(3, e.getTitle());
            ps.setString(4, e.getDocType());
            ps.setString(5, e.getFilePath());
            ps.executeUpdate();
        }
    }

    // --- 4. verification_check ---

    public static List<VerificationCheck> findAllChecks() throws SQLException {
        String sql = "SELECT id, claim_id, method, outcome, performed_by, rationale, performed_at "
                + "FROM verification_check ORDER BY id";
        List<VerificationCheck> list = new ArrayList<>();
        try (Connection conn = getConnection();
             PreparedStatement ps = conn.prepareStatement(sql);
             ResultSet rs = ps.executeQuery()) {
            while (rs.next()) {
                Timestamp ts = rs.getTimestamp("performed_at");
                LocalDateTime checkedAt = (ts != null) ? ts.toLocalDateTime() : LocalDateTime.now();
                list.add(new VerificationCheck(
                        rs.getString("id"),
                        rs.getString("claim_id"),
                        VerificationMethod.valueOf(rs.getString("method")),
                        rs.getString("outcome"),
                        rs.getString("performed_by"),
                        rs.getString("rationale"),
                        checkedAt
                ));
            }
        }
        return list;
    }

    public static void insertCheck(VerificationCheck chk) throws SQLException {
        String sql = "INSERT INTO verification_check "
                + "(id, claim_id, method, outcome, performed_by, rationale, performed_at) "
                + "VALUES (?, ?, ?, ?, ?, ?, ?)";
        try (Connection conn = getConnection();
             PreparedStatement ps = conn.prepareStatement(sql)) {
            ps.setString(1, chk.getId());
            ps.setString(2, chk.getClaimId());
            ps.setString(3, chk.getMethod().name());
            ps.setString(4, chk.getOutcome());
            ps.setString(5, chk.getVerifierName());
            ps.setString(6, chk.getNote());
            ps.setTimestamp(7, Timestamp.valueOf(chk.getCheckedAt()));
            ps.executeUpdate();
        }
    }

    // --- 5. attestation ---

    public static List<Attestation> findAllAttestations() throws SQLException {
        String sql = "SELECT id, claim_id, source_check_id, method, verified_at, valid_until, state "
                + "FROM attestation ORDER BY id";
        List<Attestation> list = new ArrayList<>();
        try (Connection conn = getConnection();
             PreparedStatement ps = conn.prepareStatement(sql);
             ResultSet rs = ps.executeQuery()) {
            while (rs.next()) {
                Timestamp verifiedTs = rs.getTimestamp("verified_at");
                Timestamp validUntilTs = rs.getTimestamp("valid_until");
                list.add(new Attestation(
                        rs.getString("id"),
                        rs.getString("claim_id"),
                        rs.getString("source_check_id"),
                        VerificationMethod.valueOf(rs.getString("method")),
                        (verifiedTs != null) ? verifiedTs.toLocalDateTime() : LocalDateTime.now(),
                        (validUntilTs != null) ? validUntilTs.toLocalDateTime() : null,
                        rs.getString("state")
                ));
            }
        }
        return list;
    }

    public static void insertAttestation(Attestation att, String issuedBy) throws SQLException {
        String sql = "INSERT INTO attestation "
                + "(id, claim_id, source_check_id, method, verified_at, valid_until, state, issued_by) "
                + "VALUES (?, ?, ?, ?, ?, ?, ?, ?)";
        try (Connection conn = getConnection();
             PreparedStatement ps = conn.prepareStatement(sql)) {
            ps.setString(1, att.getId());
            ps.setString(2, att.getClaimId());
            ps.setString(3, att.getCheckId());
            ps.setString(4, att.getMethod().name());
            ps.setTimestamp(5, Timestamp.valueOf(att.getVerifiedAt()));
            if (att.getValidUntil() != null) {
                ps.setTimestamp(6, Timestamp.valueOf(att.getValidUntil()));
            } else {
                ps.setNull(6, java.sql.Types.TIMESTAMP);
            }
            ps.setString(7, att.getState());
            ps.setString(8, (issuedBy == null || issuedBy.trim().isEmpty()) ? "Verifier-01" : issuedBy);
            ps.executeUpdate();
        }
    }

    public static void updateAttestationState(String attestationId, String state) throws SQLException {
        String sql = "UPDATE attestation SET state = ? WHERE id = ?";
        try (Connection conn = getConnection();
             PreparedStatement ps = conn.prepareStatement(sql)) {
            ps.setString(1, state);
            ps.setString(2, attestationId);
            ps.executeUpdate();
        }
    }

    // --- Config helpers ---

    private static Properties loadConfig() {
        Properties props = new Properties();
        if (CONFIG_FILE.exists() && CONFIG_FILE.isFile()) {
            try (FileInputStream in = new FileInputStream(CONFIG_FILE)) {
                props.load(in);
            } catch (IOException ignored) {
            }
        }
        return props;
    }

    private static String resolve(Properties props, String propKey, String envKey, String fallback) {
        String env = System.getenv(envKey);
        if (env != null && !env.trim().isEmpty()) {
            return env.trim();
        }
        String prop = props.getProperty(propKey);
        if (prop != null) {
            return prop.trim();
        }
        return fallback;
    }
}
