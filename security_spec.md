# Security Specification — Tournament Kartu RBAC & Firestore Rules

## 1. Data Invariants
1. **Zero Self-Assigned Privileges**: No user can write to `/admins/{uid}` unless they are already an active Super Admin or the bootstrapped verified Super Admin (`andrerais98@gmail.com` with `email_verified == true`).
2. **PII Isolation**: `/users/{userId}` contains private emails and cannot be read (`get` or `list`) by other authenticated users; only `isOwner(userId)` or `isSuperAdmin()` may access it.
3. **Immutable Ownership & Timestamps**: `uid`, `createdBy`, `actorUid`, `grantedBy`, and `createdAt` can never change after creation, and `createdAt`/`updatedAt` must strictly equal `request.time`.
4. **Terminal State Locking**: Once a tournament reaches `status == 'completed'`, regular Admins cannot modify it further; only a Super Admin can override or reopen it.
5. **Immutable Audit Trail**: `/audit_logs/{logId}` entries can never be updated or deleted once written.
6. **Strict Schema Enforcement**: Every write rejects unknown shadow fields (`hasOnly`) and oversized strings (`size() <= maxLength`), and path IDs match `^[a-zA-Z0-9_\-]+$`.

## 2. The "Dirty Dozen" Payloads (Expected: PERMISSION_DENIED)
1. **Self-Elevation to Super Admin**: Non-admin authenticated user creates `/admins/{theirUid}` with `role: "super_admin", active: true`.
2. **Email Spoofing Without Verification**: User with `email: "andrerais98@gmail.com"` and `email_verified: false` attempts to list `/admins` or write `/tournaments/t1`.
3. **Shadow Field Injection on User Profile**: Authenticated user creates `/users/{uid}` with extra field `isAdmin: true` or `role: "super_admin"`.
4. **Cross-User PII Read**: Regular authenticated user attempts `get` on `/users/{otherUid}`.
5. **Blanket Collection Scraping**: Non-super-admin runs unconstrained `list` on `/users`, `/admins`, or `/audit_logs` belonging to another user.
6. **ID Poisoning Attack**: Admin attempts to create `/tournaments/<200-char-invalid-id-with-spaces>`.
7. **Timestamp Forgery**: Admin creates `/tournaments/t1` with a client-fabricated `createdAt` not equal to `request.time`.
8. **Ownership Spoofing**: Admin creates `/tournaments/t1` with `createdBy: "victim-uid"` instead of `request.auth.uid`.
9. **Terminal State Violation**: Regular Admin attempts to update `/tournaments/t1` where existing `status == "completed"`.
10. **Value Poisoning on Update**: Admin updates `/tournaments/t1` with `registeredPlayers: 999` exceeding `maxPlayers: 64` or `name` exceeding 100 chars.
11. **Audit Log Tampering**: Any user (even Super Admin) attempts `update` or `delete` on `/audit_logs/log1`.
12. **Immutable Field Mutation**: User attempts to update `/users/{uid}` modifying `createdAt` or `uid`.
