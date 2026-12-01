# Security Specification — CatatPengeluaran Firestore Rules

## 1. Data Invariants
1. **Identity Isolation (`users/{userId}`)**: A user profile document MUST match `request.auth.uid == userId`, enforce `role == 'user'` on self-registration (never self-escalate to `'admin'`), keep `id`, `email`, `role`, and `createdAt` immutable for non-admin users, and isolate PII (`email`) exclusively to `isOwner(userId)` or `isAdmin()`.
2. **Email Verification Gate**: All standard user write operations require `request.auth != null && request.auth.token.email_verified == true`.
3. **Username Uniqueness Without PII (`usernames/{username}`)**: A username reservation MUST only hold `{ username, userId, createdAt }` (zero PII), require `userId == request.auth.uid` on create, prevent overwrite on `create` via `!exists(...)`, forbid updates, and allow delete only by owner or admin.
4. **Expense Ownership & Integrity (`expenses/{expenseId}`)**: An expense record cannot exist without an existing parent `users/{request.auth.uid}` profile (`exists()` check on create), MUST match `incoming().userId == request.auth.uid` and `incoming().id == expenseId`, validate positive integer `jumlah > 0 && jumlah <= 1000000000000`, YYYY-MM-DD `tanggal`, bounded string lengths, and keep `id`, `userId`, `createdAt` immutable on updates.
5. **Admin-Only Shared Category Control (`categories/{categoryId}`)**: Only verified Administrators (`isAdmin()`) can create, update, or delete shared system categories; signed-in verified users can read active categories (`resource.data.isActive == true`).
6. **Zero-Leak List Queries**: Every `allow list` rule MUST evaluate `resource.data` directly (no blanket `if isSignedIn();` and no `get()`/`exists()` inside `allow list`).

## 2. The "Dirty Dozen" Payloads (Expected: PERMISSION_DENIED)
1. **Unauthenticated Read/Write**: Unauthenticated client attempts `get /users/u1` or `create /expenses/exp-1`.
2. **Privilege Escalation (Self-Assigned Admin)**: User creates `/users/u1` with `{ role: "admin" }`.
3. **Role Mutation on Update**: User updates own `/users/u1` changing `role` from `"user"` to `"admin"`.
4. **Shadow Field Injection ("Ghost Field")**: User creates `/expenses/exp-1` including extra key `isApproved: true` or `adminOverride: true`.
5. **Cross-User PII Read**: Authenticated User A attempts `get /users/userB` or `list /users`.
6. **Cross-User Expense Spoofing**: User A creates `/expenses/exp-2` setting `userId: "userB"`.
7. **Orphaned Expense Creation**: Authenticated user without a `/users/{uid}` profile attempts `create /expenses/exp-3`.
8. **Invalid ID Poisoning**: User attempts `create /expenses/../../bad_id_longer_than_128_chars...` or characters failing `^[a-zA-Z0-9_\\-]+$`.
9. **Value & Type Poisoning**: User sends `jumlah: -5000`, `jumlah: "25000"` (string), or `keterangan` exceeding 200 characters.
10. **Client Timestamp Tampering**: User sends `createdAt: "2020-01-01T00:00:00Z"` or `updatedAt` != `request.time`.
11. **Unverified Email Spoofing**: Attacker with `email: "awahashifa@gmail.com"` and `email_verified: false` attempts admin read/write.
12. **Unauthorized Category Tampering**: Regular non-admin user attempts `create` or `delete` on `/categories/cat-custom-1`.
