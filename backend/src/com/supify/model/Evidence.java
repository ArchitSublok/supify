package com.supify.model;

import java.time.LocalDateTime;

// Layer 2: proof document uploaded for a claim
public class Evidence {
    private final String id;
    private final String claimId;
    private final String title;
    private final String docType;
    private final String filePath;
    private final LocalDateTime uploadedAt;

    public Evidence(String id, String claimId, String title, String docType, String filePath) {
        this(id, claimId, title, docType, filePath, LocalDateTime.now());
    }

    public Evidence(String id, String claimId, String title, String docType, String filePath,
                    LocalDateTime uploadedAt) {
        this.id = id;
        this.claimId = claimId;
        this.title = title;
        this.docType = docType;
        this.filePath = filePath;
        this.uploadedAt = (uploadedAt != null) ? uploadedAt : LocalDateTime.now();
    }

    public String getId() { return id; }
    public String getClaimId() { return claimId; }
    public String getTitle() { return title; }
    public String getDocType() { return docType; }
    public String getFilePath() { return filePath; }
    public LocalDateTime getUploadedAt() { return uploadedAt; }

    @Override
    public String toString() {
        return id + " [" + docType + "] " + title + " (" + filePath + ")";
    }
}
