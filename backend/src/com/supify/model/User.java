package com.supify.model;

// Simple authenticated user with name, email, password, role, and optional 1:1 supplierId
public class User {
    private final String name;
    private final String email;
    private final String password;
    private final String role;
    private String supplierId;

    public User(String name, String email, String password, String role) {
        this(name, email, password, role, null);
    }

    public User(String name, String email, String password, String role, String supplierId) {
        this.name = name;
        this.email = email;
        this.password = password;
        this.role = role;
        this.supplierId = (supplierId != null && !supplierId.trim().isEmpty()) ? supplierId.trim() : null;
    }

    public String getName() { return name; }
    public String getEmail() { return email; }
    public String getPassword() { return password; }
    public String getRole() { return role; }
    public String getSupplierId() { return supplierId; }

    public void setSupplierId(String supplierId) {
        this.supplierId = (supplierId != null && !supplierId.trim().isEmpty()) ? supplierId.trim() : null;
    }
}
