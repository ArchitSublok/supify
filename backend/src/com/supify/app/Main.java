package com.supify.app;

import com.supify.dao.FileHelper;
import com.supify.model.Attestation;
import com.supify.model.Claim;
import com.supify.model.Evidence;
import com.supify.model.Supplier;
import com.supify.model.TrustBand;
import com.supify.model.User;
import com.supify.model.VerificationCheck;
import com.supify.model.VerificationMethod;
import com.supify.service.ExpiryThread;
import com.supify.service.SupifyException;
import com.supify.service.SupifyPlatform;
import java.io.File;
import java.io.IOException;
import java.sql.SQLException;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Map;
import java.util.Scanner;
import java.util.Set;

// Main entry point and user-friendly console menus for Supify
public class Main {
    private static final File CSV_FILE = new File("data/suppliers.csv");
    private static final File USERS_FILE = new File("data/users.csv");
    private static final File LOG_FILE = new File("data/audit.log");
    private static final DateTimeFormatter TS_FMT = DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm:ss");

    public static void main(String[] args) {
        SupifyPlatform platform = new SupifyPlatform();
        platform.loadUsers(USERS_FILE);
        System.out.println("\n" + platform.loadStartupDataWithJdbc(CSV_FILE));

        ExpiryThread monitor = new ExpiryThread(platform);
        monitor.start();

        try (Scanner sc = new Scanner(System.in)) {
            User currentUser = null;
            boolean running = true;
            while (running) {
                if (currentUser == null) {
                    currentUser = loginPrompt(sc, platform);
                    if (currentUser == null) {
                        saveCsv(platform);
                        break;
                    }
                    logAction("Login: " + currentUser.getEmail() + " (" + currentUser.getRole() + ")");
                }

                String role = currentUser.getRole();
                printHeader("SUPIFY :: " + role + " (" + currentUser.getName() + ")");
                if ("BUYER".equals(role)) {
                    System.out.println("  [1] Buyer Menu       (Browse, Search, Inspect, Compare)");
                    System.out.println("  [2] Logout / Switch User");
                } else if ("SUPPLIER".equals(role)) {
                    System.out.println("  [1] Supplier Menu    (My Profile, Claims, History, Timers, Renewals)");
                    System.out.println("  [2] Logout / Switch User");
                } else if ("VERIFIER".equals(role)) {
                    System.out.println("  [1] Verifier Menu    (Review Pending Claims, Approve/Reject)");
                    System.out.println("  [2] Files & Monitor  (Expiry Thread, MySQL JDBC, CSV, Audit Log)");
                    System.out.println("  [3] Logout / Switch User");
                }
                System.out.println("  [0] Save & Exit");

                int choice = readInt(sc, "Select option", -1);
                if (choice == -2) {
                    break;
                }
                if (choice == 0) {
                    running = false;
                    saveCsv(platform);
                    monitor.stopMonitor();
                    System.out.println("\nSaved catalog to " + CSV_FILE.getPath() + ". Goodbye!");
                } else if ("BUYER".equals(role) && choice == 1) {
                    buyerMenu(sc, platform);
                } else if ("SUPPLIER".equals(role) && choice == 1) {
                    supplierMenu(sc, platform, currentUser);
                } else if ("VERIFIER".equals(role) && choice == 1) {
                    verifierMenu(sc, platform);
                } else if ("VERIFIER".equals(role) && choice == 2) {
                    adminMenu(sc, platform, monitor);
                } else if ((!"VERIFIER".equals(role) && choice == 2)
                        || ("VERIFIER".equals(role) && choice == 3)) {
                    System.out.println("  Logged out: " + currentUser.getName());
                    currentUser = null;
                } else {
                    System.out.println("  Invalid option.");
                }
            }
        } finally {
            monitor.stopMonitor();
        }
    }

    private static User loginPrompt(Scanner sc, SupifyPlatform platform) {
        while (true) {
            printHeader("SUPIFY");
            System.out.println("  [1] Login");
            System.out.println("  [2] Create Account");
            System.out.println("  [0] Exit");

            int ch = readInt(sc, "Select [0-2]", -1);
            if (ch == -2 || ch == 0) {
                return null;
            }
            if (ch == 1) {
                String email = readLine(sc, "Email");
                if (email == null) return null;
                String password = readLine(sc, "Password");
                if (password == null) return null;
                try {
                    User user = platform.login(email, password);
                    System.out.println("  Welcome, " + user.getName() + " (" + user.getRole() + ")");
                    return user;
                } catch (SupifyException e) {
                    System.out.println("  [ERROR] " + e.getMessage());
                }
            } else if (ch == 2) {
                String name = readLine(sc, "Name");
                if (name == null) return null;
                String email = readLine(sc, "Email");
                if (email == null) return null;
                String password = readLine(sc, "Password");
                if (password == null) return null;
                int r = readInt(sc, "Role [1=Buyer, 2=Supplier]", 1);
                if (r == -2) return null;
                if (r != 1 && r != 2) {
                    System.out.println("  Invalid role.");
                    continue;
                }
                String role = (r == 2) ? "SUPPLIER" : "BUYER";
                try {
                    User user = platform.register(name, email, password, role);
                    System.out.println("  Welcome, " + user.getName() + " (" + user.getRole() + ")");
                    return user;
                } catch (SupifyException e) {
                    System.out.println("  [ERROR] " + e.getMessage());
                }
            } else {
                System.out.println("  Invalid option.");
            }
        }
    }

    private static void buyerMenu(Scanner sc, SupifyPlatform platform) {
        while (true) {
            printHeader("BUYER MENU");
            System.out.println("  [1] List All Suppliers");
            System.out.println("  [2] Search & Sort Suppliers");
            System.out.println("  [3] Inspect Supplier & Claims");
            System.out.println("  [4] Compare Two Suppliers");
            System.out.println("  [5] Trust & Catalog Summary");
            System.out.println("  [0] Back");

            int ch = readInt(sc, "Choice [0-5]", -1);
            if (ch == -2 || ch == 0) {
                break;
            }
            if (ch == 1) {
                printSuppliers(platform.search("", null, "score"));
            } else if (ch == 2) {
                String kw = readLine(sc, "Keyword / city / category (ENTER for all)");
                if (kw == null) break;
                int s = readInt(sc, "Sort [1=Score, 2=Capacity, 3=Name]", 1);
                if (s == -2) break;
                String sort = "score";
                if (s == 2) sort = "capacity";
                else if (s == 3) sort = "name";
                List<Supplier> matches = platform.search(kw, null, sort);
                printSuppliers(matches);
                showExpiryHints(platform, matches);
            } else if (ch == 3) {
                inspectSupplier(sc, platform);
            } else if (ch == 4) {
                Supplier a = pickSupplier(sc, platform, "First supplier");
                if (a == null) continue;
                Supplier b = pickSupplier(sc, platform, "Second supplier");
                if (b == null) continue;
                System.out.println("\n--- Comparison ---");
                System.out.println("  " + a);
                System.out.println("  Cap: " + a.getCapacityPerMonth() + "/mo | MOQ: " + a.getMoq() + " | Lead: " + a.getLeadTime());
                System.out.println("  " + b);
                System.out.println("  Cap: " + b.getCapacityPerMonth() + "/mo | MOQ: " + b.getMoq() + " | Lead: " + b.getLeadTime());
                List<Supplier> compared = new ArrayList<>();
                compared.add(a);
                compared.add(b);
                showExpiryHints(platform, compared);
            } else if (ch == 5) {
                printCatalogSummary(platform);
            } else {
                System.out.println("  Invalid option.");
            }
        }
    }

    private static void printCatalogSummary(SupifyPlatform platform) {
        System.out.println("\n--- Trust & Catalog Summary ---");
        System.out.println("  Total Suppliers : " + platform.count());
        System.out.println("  Pending Claims  : " + platform.getPendingClaims().size());

        Map<TrustBand, Integer> bandCounts = platform.getTrustBandCounts();
        System.out.println("  Suppliers by Trust Band:");
        for (TrustBand band : TrustBand.values()) {
            System.out.println("    - " + band + ": " + bandCounts.get(band));
        }

        Set<String> cities = platform.getAllCities();
        System.out.println("  Unique Cities (" + cities.size() + "): " + cities);
        System.out.println("  Categories    (" + platform.getAllCategories().size() + "): " + platform.getAllCategories());
    }

    private static void supplierMenu(Scanner sc, SupifyPlatform platform, User currentUser) {
        while (true) {
            String myId = currentUser.getSupplierId();
            Supplier mine = (myId == null) ? null : platform.findById(myId);
            if (mine == null && myId != null) {
                platform.linkUserToSupplier(currentUser, null);
            }
            if (mine != null) {
                showExpiryHints(platform, Collections.singletonList(mine));
            }
            String title = (mine != null)
                    ? "SUPPLIER MENU (" + mine.getId() + " - " + mine.getName() + ")"
                    : "SUPPLIER MENU (No Profile Linked Yet)";
            printHeader(title);
            System.out.println("  [1] " + (mine == null ? "Create My Supplier Profile" : "View My Supplier Profile"));
            System.out.println("  [2] Update Profile & Submit Claim");
            System.out.println("  [3] View Active Expiry Timers");
            System.out.println("  [4] Renew Expiring / Expired Claim");
            System.out.println("  [5] View My Submissions & History");
            System.out.println("  [6] Delete My Supplier Profile");
            System.out.println("  [0] Back");

            int ch = readInt(sc, "Choice [0-6]", -1);
            if (ch == -2 || ch == 0) {
                break;
            }
            if (ch == 1) {
                if (mine == null) {
                    String name = readLine(sc, "Supplier name");
                    if (name == null) break;
                    String city = readLine(sc, "City");
                    if (city == null) break;
                    String category = readLine(sc, "Category");
                    if (category == null) break;
                    int cap = readInt(sc, "Monthly capacity (units)", -1);
                    if (cap == -2) break;
                    int moq = readInt(sc, "Minimum order qty (MOQ)", -1);
                    if (moq == -2) break;
                    String lead = readLine(sc, "Lead time [14 days]");
                    if (lead == null) break;
                    try {
                        Supplier created = platform.addSupplier(name, city, category, cap, moq, lead);
                        platform.linkUserToSupplier(currentUser, created.getId());
                        saveCsv(platform);
                        logAction("Created supplier profile " + created.getId() + " (" + created.getName()
                                + ") for " + currentUser.getEmail());
                        System.out.println("  Created and linked " + created.getId() + ": " + created.getName()
                                + " (saved to " + CSV_FILE.getPath() + ").");
                    } catch (SupifyException e) {
                        System.out.println("  [ERROR] " + e.getMessage());
                    }
                } else {
                    List<Claim> myClaims = platform.getClaimsForSupplier(mine.getId());
                    int activeAtts = 0;
                    for (Claim c : myClaims) {
                        if (platform.getActiveAttestationForClaim(c.getId()) != null) {
                            activeAtts++;
                        }
                    }
                    System.out.println("\n--- My Supplier Profile ---");
                    System.out.println("  " + mine);
                    System.out.println("  Capacity : " + mine.getCapacityPerMonth() + "/mo | MOQ: "
                            + mine.getMoq() + " | Lead: " + mine.getLeadTime());
                    System.out.println("  Claims   : " + myClaims.size() + " submitted (" + activeAtts + " active attestations)");
                }
            } else if (ch == 2) {
                if (mine == null) {
                    System.out.println("  Please create your supplier profile via [1] first.");
                    continue;
                }
                updateProfileAndSubmitClaim(sc, platform, mine);
            } else if (ch == 3) {
                if (mine == null) {
                    System.out.println("  Please create your supplier profile via [1] first.");
                    continue;
                }
                System.out.println("\n  Active Timers for " + mine.getId() + ":");
                int count = 0;
                for (Claim c : platform.getClaimsForSupplier(mine.getId())) {
                    Attestation a = platform.getActiveAttestationForClaim(c.getId());
                    if (a != null) {
                        System.out.println("  - " + c.getLabel() + " -> " + a.getState()
                                + " via " + a.getMethod() + " (verified " + formatTime(a)
                                + ", valid until " + formatTimestamp(a.getValidUntil())
                                + ", " + a.secondsLeft() + "s left)");
                        count++;
                    }
                }
                if (count == 0) {
                    System.out.println("  (No active attestations found.)");
                }
            } else if (ch == 4) {
                if (mine == null) {
                    System.out.println("  Please create your supplier profile via [1] first.");
                    continue;
                }
                renewClaim(sc, platform, mine);
            } else if (ch == 5) {
                if (mine == null) {
                    System.out.println("  Please create your supplier profile via [1] first.");
                    continue;
                }
                viewMySubmissions(platform, mine);
            } else if (ch == 6) {
                if (mine == null) {
                    System.out.println("  No supplier profile to delete.");
                    continue;
                }
                String confirm = readLine(sc, "Delete your profile " + mine.getId() + " (" + mine.getName() + ")? (Y/N) [N]");
                if (confirm == null) break;
                if (confirm.equalsIgnoreCase("Y")) {
                    if (platform.deleteSupplier(mine.getId())) {
                        platform.linkUserToSupplier(currentUser, null);
                        saveCsv(platform);
                        logAction("Deleted own supplier profile " + mine.getId() + " (" + mine.getName() + ")");
                        System.out.println("  Deleted your supplier profile " + mine.getId() + ".");
                    }
                } else {
                    System.out.println("  Delete cancelled.");
                }
            } else {
                System.out.println("  Invalid option.");
            }
        }
    }

    private static void updateProfileAndSubmitClaim(Scanner sc, SupifyPlatform platform, Supplier mine) {
        while (true) {
            System.out.println("\n--- Update Profile & Submit Claim (" + mine.getId() + " - " + mine.getName() + ") ---");
            System.out.println("  [1] Edit Profile Details (Name, City, Category, Capacity, MOQ, Lead Time)");
            System.out.println("  [2] Submit Claim + Proof Document");
            System.out.println("  [0] Back");

            int sub = readInt(sc, "Choice [0-2]", -1);
            if (sub == -2 || sub == 0) {
                break;
            }
            if (sub == 1) {
                String name = readLine(sc, "Name [" + mine.getName() + "] (ENTER to keep)");
                if (name == null) break;
                String city = readLine(sc, "City [" + mine.getCity() + "] (ENTER to keep)");
                if (city == null) break;
                String cat = readLine(sc, "Category [" + mine.getCategory() + "] (ENTER to keep)");
                if (cat == null) break;
                int cap = readIntOrKeep(sc, "Capacity [" + mine.getCapacityPerMonth() + "] (ENTER to keep)");
                if (cap == -2) break;
                int moq = readIntOrKeep(sc, "MOQ [" + mine.getMoq() + "] (ENTER to keep)");
                if (moq == -2) break;
                String lead = readLine(sc, "Lead time [" + mine.getLeadTime() + "] (ENTER to keep)");
                if (lead == null) break;
                try {
                    Supplier updated = platform.updateSupplier(mine.getId(), name, city, cat, cap, moq, lead);
                    saveCsv(platform);
                    logAction("Updated supplier " + updated.getId() + " (" + updated.getName() + ")");
                    System.out.println("  Updated: " + updated);
                } catch (SupifyException e) {
                    System.out.println("  [ERROR] " + e.getMessage());
                }
            } else if (sub == 2) {
                String label = readLine(sc, "Claim title (e.g. ISO 14001)");
                if (label == null) break;
                String pillar = readLine(sc, "Pillar [IDENTITY / LEGAL / QUALITY / CAPABILITY]");
                if (pillar == null) break;
                pillar = pillar.toUpperCase();
                if (pillar.isEmpty()) pillar = "QUALITY";
                String val = readLine(sc, "Certificate / value");
                if (val == null) break;
                String claimTypeKey = label.toLowerCase().replace(" ", "_");
                Claim duplicate = platform.findDuplicateClaim(mine.getId(), claimTypeKey, val);
                if (duplicate != null) {
                    System.out.println("  [WARN] This matches existing claim " + duplicate.getId()
                            + " (" + duplicate.getLabel() + ").");
                    String proceed = readLine(sc, "Submit another copy anyway? (Y/N) [N]");
                    if (proceed == null) break;
                    if (!proceed.equalsIgnoreCase("Y")) {
                        System.out.println("  Claim submission cancelled.");
                        continue;
                    }
                }
                String inputPath = readLine(sc, "Proof file path (e.g. C:\\cert.pdf, or ENTER for default)");
                if (inputPath == null) break;
                inputPath = inputPath.replace("\"", "").trim();

                String storedPath = "docs/" + label + ".pdf";
                if (!inputPath.isEmpty()) {
                    File proofFile = new File(inputPath);
                    if (proofFile.exists() && proofFile.isFile()) {
                        try {
                            File copied = FileHelper.copyProofFile(proofFile, new File("data/proofs"));
                            storedPath = copied.getPath();
                            System.out.println("  Copied proof file to " + storedPath);
                        } catch (IOException e) {
                            storedPath = inputPath;
                            System.out.println("  [WARN] Could not copy file (" + e.getMessage() + "); saved path as reference.");
                        }
                    } else {
                        storedPath = inputPath;
                        System.out.println("  Note: file not found on disk; saved path as reference.");
                    }
                }
                try {
                    Claim c = platform.submitClaim(mine.getId(), claimTypeKey,
                            label, pillar, val, label + " Proof", "PDF", storedPath);
                    logAction("Submitted claim " + c.getId() + " for " + mine.getId() + " (" + storedPath + ")");
                    System.out.println("  Submitted " + c.getId() + " at " + formatTimestamp(c.getSubmittedAt())
                            + " with proof (" + storedPath + ") for verifier review.");
                } catch (SupifyException e) {
                    System.out.println("  [ERROR] " + e.getMessage());
                }
            } else {
                System.out.println("  Invalid option.");
            }
        }
    }

    private static void viewMySubmissions(SupifyPlatform platform, Supplier supplier) {
        List<Claim> claims = platform.getClaimsForSupplier(supplier.getId());
        if (claims.isEmpty()) {
            System.out.println("\n  (No claims submitted yet for " + supplier.getId() + ".)");
            return;
        }
        claims.sort((a, b) -> {
            int cmp = b.getSubmittedAt().compareTo(a.getSubmittedAt());
            return (cmp != 0) ? cmp : b.getId().compareTo(a.getId());
        });
        System.out.println("\n--- My Submissions & Verification History (" + supplier.getId() + " - " + supplier.getName() + ") ---");
        for (Claim c : claims) {
            String renewalTag = (c.getPreviousClaimId() == null) ? "" : " | Renewal of: " + c.getPreviousClaimId();
            System.out.println("  - " + c.getId() + " | [" + c.getPillar() + "] " + c.getLabel()
                    + " = " + c.getValue() + " | Status: " + c.getStatus());
            System.out.println("      Submitted : " + formatTimestamp(c.getSubmittedAt()) + renewalTag);

            List<Evidence> evs = platform.getEvidenceForClaim(c.getId());
            if (evs.isEmpty()) {
                System.out.println("      Proof     : [None attached]");
            } else {
                for (Evidence e : evs) {
                    System.out.println("      Proof     : " + e + " | Uploaded: " + formatTimestamp(e.getUploadedAt()));
                }
            }

            List<VerificationCheck> chks = platform.getChecksForClaim(c.getId());
            if (chks.isEmpty()) {
                System.out.println("      Check     : [Pending verifier review]");
            } else {
                for (VerificationCheck chk : chks) {
                    System.out.println("      Check     : " + chk.getId() + " | " + chk.getOutcome()
                            + " via " + chk.getMethod() + " by " + chk.getVerifierName()
                            + " | Checked: " + formatTimestamp(chk.getCheckedAt())
                            + " | Note: " + chk.getNote());
                }
            }

            List<Attestation> atts = platform.getAttestationsForClaim(c.getId());
            if (atts.isEmpty()) {
                System.out.println("      Attest    : [No attestation issued yet]");
            } else {
                for (Attestation a : atts) {
                    String extra = "ACTIVE".equals(a.getState()) ? (" (" + a.secondsLeft() + "s left)") : "";
                    System.out.println("      Attest    : " + a.getId() + " [" + a.getState() + "] via " + a.getMethod()
                            + " | Verified: " + formatTimestamp(a.getVerifiedAt())
                            + " | Valid Until: " + formatTimestamp(a.getValidUntil()) + extra);
                }
            }
        }
    }

    private static void renewClaim(Scanner sc, SupifyPlatform platform, Supplier supplier) {
        List<Claim> due = platform.getRenewalCandidates(supplier.getId(), 30);
        if (due.isEmpty()) {
            System.out.println("  No claims are expiring within 30 days or past expiry.");
            return;
        }
        System.out.println("\n  Claims due for renewal:");
        for (int i = 0; i < due.size(); i++) {
            Claim claim = due.get(i);
            Attestation attestation = platform.getActiveAttestationForClaim(claim.getId());
            String expiry = attestation == null ? "expired" : "expires " + attestation.getValidUntil();
            System.out.println("  [" + (i + 1) + "] " + claim.getId() + " | " + claim.getLabel() + " | " + expiry);
        }
        int selection = readInt(sc, "Select claim to renew", 1);
        if (selection == -2) return;
        if (selection < 1 || selection > due.size()) {
            System.out.println("  Invalid claim number.");
            return;
        }

        Claim previous = due.get(selection - 1);
        String value = readLine(sc, "Updated certificate / value");
        if (value == null) return;
        String proofTitle = readLine(sc, "Updated proof title");
        if (proofTitle == null) return;
        String inputPath = readLine(sc, "Updated proof file path (ENTER to save a reference)");
        if (inputPath == null) return;
        inputPath = inputPath.replace("\"", "").trim();

        String storedPath = "docs/" + previous.getClaimTypeKey() + "_renewal.pdf";
        if (!inputPath.isEmpty()) {
            File proofFile = new File(inputPath);
            if (proofFile.exists() && proofFile.isFile()) {
                try {
                    File copied = FileHelper.copyProofFile(proofFile, new File("data/proofs"));
                    storedPath = copied.getPath();
                    System.out.println("  Copied proof file to " + storedPath);
                } catch (IOException e) {
                    storedPath = inputPath;
                    System.out.println("  [WARN] Could not copy file (" + e.getMessage() + "); saved path as reference.");
                }
            } else {
                storedPath = inputPath;
                System.out.println("  Note: file not found on disk; saved path as reference.");
            }
        }

        try {
            Claim renewal = platform.renewClaim(previous.getId(), value, proofTitle, "PDF", storedPath);
            logAction("Submitted renewal " + renewal.getId() + " for " + previous.getId()
                    + " (" + supplier.getId() + ")");
            System.out.println("  Submitted " + renewal.getId() + " as a renewal of " + previous.getId()
                    + " with updated proof. It is waiting for verifier review.");
        } catch (SupifyException e) {
            System.out.println("  [ERROR] " + e.getMessage());
        }
    }

    private static void verifierMenu(Scanner sc, SupifyPlatform platform) {
        while (true) {
            showAlerts(platform);
            printHeader("VERIFIER MENU");
            System.out.println("  [1] View Pending Claims (All)");
            System.out.println("  [2] Filter Pending Claims (Supplier / Pillar / Renewals)");
            System.out.println("  [3] Approve or Reject Claim");
            System.out.println("  [0] Back");

            int ch = readInt(sc, "Choice [0-3]", -1);
            if (ch == -2 || ch == 0) {
                break;
            }
            if (ch == 1) {
                printPendingClaims(platform, platform.getPendingClaims());
            } else if (ch == 2) {
                String supId = readLine(sc, "Supplier ID (ENTER for all)");
                if (supId == null) break;
                String pillar = readLine(sc, "Pillar [IDENTITY/LEGAL/QUALITY/CAPABILITY] (ENTER for all)");
                if (pillar == null) break;
                String renewalAns = readLine(sc, "Renewals only? (Y/N) [N]");
                if (renewalAns == null) break;

                boolean renewalsOnly = renewalAns.equalsIgnoreCase("Y");
                List<Claim> filtered = platform.filterPendingClaims(supId, pillar, renewalsOnly);
                printPendingClaims(platform, filtered);
            } else if (ch == 3) {
                reviewClaim(sc, platform, platform.getPendingClaims());
            } else {
                System.out.println("  Invalid option.");
            }
        }
    }

    private static void printPendingClaims(SupifyPlatform platform, List<Claim> pending) {
        if (pending.isEmpty()) {
            System.out.println("  No matching pending claims.");
            return;
        }
        for (Claim c : pending) {
            System.out.println("  - " + c + " | Supplier: " + c.getSupplierId());
            for (Evidence e : platform.getEvidenceForClaim(c.getId())) {
                System.out.println("      Proof: " + e);
            }
        }
    }

    private static void adminMenu(Scanner sc, SupifyPlatform platform, ExpiryThread monitor) {
        while (true) {
            showAlerts(platform);
            printHeader("FILES & MONITOR MENU");
            System.out.println("  [1] Background Thread Status");
            System.out.println("  [2] Save & Reload CSV Now");
            System.out.println("  [3] View Audit Log");
            System.out.println("  [4] Reset to 5 Default Sample Suppliers (CSV)");
            System.out.println("  [5] MySQL JDBC Status & Reload");
            System.out.println("  [0] Back");

            int ch = readInt(sc, "Choice [0-5]", -1);
            if (ch == -2 || ch == 0) {
                break;
            }
            if (ch == 1) {
                monitor.printThreadInfo();
            } else if (ch == 2) {
                try {
                    FileHelper.exportToCsv(CSV_FILE, platform.findAll());
                    List<Supplier> imported = FileHelper.importFromCsv(CSV_FILE);
                    List<String> names = new ArrayList<>();
                    for (Supplier s : imported) {
                        names.add(s.getName());
                    }
                    System.out.println("  Saved & reloaded " + imported.size() + " suppliers from "
                            + CSV_FILE.getPath() + ": " + names);
                } catch (IOException e) {
                    System.out.println("  [ERROR] CSV error: " + e.getMessage());
                }
            } else if (ch == 3) {
                try {
                    List<String> lines = FileHelper.readAuditLog(LOG_FILE);
                    System.out.println("\n--- " + LOG_FILE.getPath() + " ---");
                    if (lines.isEmpty()) {
                        System.out.println("  (Audit log is empty yet.)");
                    } else {
                        for (String line : lines) {
                            System.out.println("  " + line);
                        }
                    }
                } catch (IOException e) {
                    System.out.println("  [ERROR] Audit log error: " + e.getMessage());
                }
            } else if (ch == 4) {
                String confirm = readLine(sc, "Reset all suppliers to default 5? (Y/N) [N]");
                if (confirm == null) break;
                if (confirm.equalsIgnoreCase("Y")) {
                    platform.resetToSampleData(CSV_FILE);
                    logAction("Reset catalog to 5 default sample suppliers.");
                    System.out.println("  Reset complete. Catalog restored to 5 default suppliers.");
                } else {
                    System.out.println("  Reset cancelled.");
                }
            } else if (ch == 5) {
                try {
                    System.out.println("  " + platform.loadFromDatabase());
                    logAction("Reloaded catalog from MySQL (JDBC).");
                } catch (SQLException e) {
                    System.out.println("  MySQL JDBC not connected: " + e.getMessage());
                }
            } else {
                System.out.println("  Invalid option.");
            }
        }
    }

    private static void inspectSupplier(Scanner sc, SupifyPlatform platform) {
        Supplier s = pickSupplier(sc, platform, "Select supplier");
        if (s == null) return;

        System.out.println("\n  " + s + " | Cap: " + s.getCapacityPerMonth()
                + "/mo | MOQ: " + s.getMoq() + " | Lead: " + s.getLeadTime());
        showExpiryHints(platform, Collections.singletonList(s));
        List<Claim> claims = platform.getClaimsForSupplier(s.getId());
        if (claims.isEmpty()) {
            System.out.println("  [UNVERIFIED - No claims submitted yet]");
            return;
        }
        for (Claim c : claims) {
            System.out.println("  - " + c);
            for (Evidence e : platform.getEvidenceForClaim(c.getId())) {
                System.out.println("      Evidence : " + e);
            }
            for (VerificationCheck chk : platform.getChecksForClaim(c.getId())) {
                System.out.println("      Check    : " + chk);
            }
            Attestation a = platform.getActiveAttestationForClaim(c.getId());
            if (a != null) {
                System.out.println("      Attest   : " + a.getId() + " [" + a.getState()
                        + " via " + a.getMethod() + ", verified " + formatTime(a)
                        + ", " + a.secondsLeft() + "s left]");
            } else {
                System.out.println("      Attest   : [NO ACTIVE ATTESTATION - Claim status: " + c.getStatus() + "]");
            }
        }
    }

    private static void reviewClaim(Scanner sc, SupifyPlatform platform, List<Claim> pending) {
        if (pending.isEmpty()) {
            System.out.println("  No pending claims.");
            return;
        }
        System.out.println();
        for (int i = 0; i < pending.size(); i++) {
            Claim c = pending.get(i);
            System.out.println("  [" + (i + 1) + "] " + c.getId() + " | " + c.getSupplierId() + " | " + c.getLabel());
        }
        int sel = readInt(sc, "Select claim", 1);
        if (sel == -2) return;
        int idx = sel - 1;
        if (idx < 0 || idx >= pending.size()) {
            System.out.println("  Invalid claim number.");
            return;
        }
        Claim target = pending.get(idx);

        int m = readInt(sc, "Method [1=DOC, 2=API, 3=AUDIT, 4=SITE]", 1);
        if (m == -2) return;
        VerificationMethod method = VerificationMethod.DOCUMENT_REVIEW;
        if (m == 2) method = VerificationMethod.THIRD_PARTY_API;
        else if (m == 3) method = VerificationMethod.HUMAN_AUDIT;
        else if (m == 4) method = VerificationMethod.SITE_VISIT;

        String ans = readLine(sc, "Approve? (Y/N) [Y]");
        if (ans == null) return;
        boolean approved = ans.isEmpty() || ans.equalsIgnoreCase("Y");

        String note = readLine(sc, "Note (ENTER for default)");
        if (note == null) return;
        if (note.isEmpty()) note = "Reviewed uploaded proof.";

        try {
            VerificationCheck check = platform.verifyClaim(target.getId(), "Verifier-01", method, approved, note, 86400);
            saveCsv(platform);
            logAction("Verified " + target.getId() + " -> " + check.getOutcome() + " (" + method + ")");
            System.out.println("  Saved: " + check);
            Supplier updated = platform.findById(target.getSupplierId());
            if (updated != null) {
                System.out.println("  Updated: " + updated);
            }
        } catch (SupifyException e) {
            System.out.println("  [ERROR] " + e.getMessage());
        }
    }

    private static Supplier pickSupplier(Scanner sc, SupifyPlatform platform, String label) {
        List<Supplier> all = platform.findAll();
        if (all.isEmpty()) {
            System.out.println("  No suppliers in catalog yet.");
            return null;
        }
        all.sort((a, b) -> a.getId().compareTo(b.getId()));
        System.out.println();
        for (int i = 0; i < all.size(); i++) {
            Supplier s = all.get(i);
            System.out.println("  [" + (i + 1) + "] " + s.getId() + " | " + s.getName() + " (" + s.getTrustBand() + ")");
        }
        int sel = readInt(sc, label, 1);
        if (sel == -2) return null;
        int idx = sel - 1;
        if (idx >= 0 && idx < all.size()) {
            return all.get(idx);
        }
        System.out.println("  Invalid selection.");
        return null;
    }

    private static void printSuppliers(List<Supplier> list) {
        if (list.isEmpty()) {
            System.out.println("  No matching suppliers.");
            return;
        }
        System.out.println("\n  # | ID | SUPPLIER | CITY | CATEGORY | BAND (SCORE)");
        System.out.println("  ------------------------------------------------------------------------");
        for (int i = 0; i < list.size(); i++) {
            System.out.println("  " + (i + 1) + " | " + list.get(i));
        }
    }

    private static void printHeader(String title) {
        System.out.println("\n========================================================================");
        System.out.println("  " + title);
        System.out.println("========================================================================");
    }

    private static void showAlerts(SupifyPlatform platform) {
        for (String alert : platform.getAndClearAlerts()) {
            System.out.println("\n  [ALERT] " + alert);
        }
    }

    private static void showExpiryHints(SupifyPlatform platform, List<Supplier> targets) {
        List<String> hints = platform.getExpiryHintsForSuppliers(targets);
        if (!hints.isEmpty()) {
            System.out.println();
            for (String hint : hints) {
                System.out.println("  [HINT] " + hint);
            }
        }
    }

    private static void saveCsv(SupifyPlatform platform) {
        try {
            FileHelper.exportToCsv(CSV_FILE, platform.findAll());
        } catch (IOException e) {
            System.out.println("  [ERROR] Could not save CSV: " + e.getMessage());
        }
    }

    private static void logAction(String message) {
        try {
            FileHelper.appendAuditLog(LOG_FILE, message);
        } catch (IOException e) {
            System.out.println("  [ERROR] Could not write log: " + e.getMessage());
        }
    }

    private static String formatTime(Attestation a) {
        return formatTimestamp(a.getVerifiedAt());
    }

    private static String formatTimestamp(LocalDateTime dt) {
        return (dt == null) ? "N/A" : dt.format(TS_FMT);
    }

    private static String readLine(Scanner sc, String prompt) {
        System.out.print(prompt + ": ");
        System.out.flush();
        if (!sc.hasNextLine()) {
            return null;
        }
        return sc.nextLine().trim();
    }

    private static int readInt(Scanner sc, String prompt, int defaultVal) {
        if (defaultVal >= 0) {
            System.out.print(prompt + " [" + defaultVal + "]: ");
        } else {
            System.out.print(prompt + ": ");
        }
        System.out.flush();
        if (!sc.hasNextLine()) {
            return -2;
        }
        String input = sc.nextLine().trim();
        if (input.isEmpty()) {
            return defaultVal;
        }
        try {
            return Integer.parseInt(input);
        } catch (NumberFormatException e) {
            return -1;
        }
    }

    private static int readIntOrKeep(Scanner sc, String prompt) {
        String input = readLine(sc, prompt);
        if (input == null) {
            return -2;
        }
        if (input.isEmpty()) {
            return 0;
        }
        try {
            int val = Integer.parseInt(input);
            if (val > 0) {
                return val;
            }
        } catch (NumberFormatException ignored) {
        }
        System.out.println("  Invalid positive number; keeping existing value.");
        return 0;
    }
}
