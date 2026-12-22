# Security Spec — Arifwala Ride App & Admin Panel (Firestore)

## 1. Data Invariants
1. **Admin Authority:** Only the bootstrapped verified owner email (`amir81467153@gmail.com` with `email_verified == true`) or a UID present in `/admins/{uid}` may read/write global company finances, approve driver/customer KYC, or modify `/appConfig/adminSettings`.
2. **PII Isolation:** `/driverProfiles/{driverId}` and `/customerProfiles/{customerId}` contain phone, email, and CNIC numbers and are readable ONLY by the document owner (`request.auth.uid == id`) or an admin (`isAdmin()`). No blanket reads exist.
3. **Self-Verification Blocked:** Drivers cannot set `registrationStatus: 'verified'`, and customers cannot set `status: 'verified'` or `'otp_sent'` on create or update — only admins can approve KYC.
4. **Immutable Ledger & Timestamps:** `/companyLedger/{entryId}` and `/rides/{rideId}` require `createdAt == request.time`, valid positive bounded numeric amounts, and matching `driverId`/`ownerId == request.auth.uid`. Non-admins cannot mutate or delete ledger or completed ride records.
5. **No Shadow Fields / Size Bounds:** Every collection enforces `keys().hasAll(...)` + `keys().hasOnly(...)`, strict string `.size()` limits, bounded array `.size()`, and regex-validated document IDs (`isValidId`).

## 2. The "Dirty Dozen" Attack Payloads
1. **Unauthenticated read of `/driverProfiles/{uid}`** → `PERMISSION_DENIED`
2. **Unverified email spoofing admin email `amir81467153@gmail.com` (`email_verified: false`) writing `/appConfig/adminSettings`** → `PERMISSION_DENIED`
3. **Driver creating own profile with `registrationStatus: 'verified'`** → `PERMISSION_DENIED`
4. **Driver updating own profile with shadow field `{ isAdmin: true }`** → `PERMISSION_DENIED`
5. **Customer updating own profile to `status: 'verified'`** → `PERMISSION_DENIED`
6. **Non-owner reading another user's `/customerProfiles/{otherUid}`** → `PERMISSION_DENIED`
7. **Non-admin listing entire `/companyLedger` without `driverId == uid` filter** → `PERMISSION_DENIED`
8. **Driver forging `/companyLedger/{id}` with `driverId: otherUid`** → `PERMISSION_DENIED`
9. **Client writing negative `commissionAmount: -500` in `/companyLedger`** → `PERMISSION_DENIED`
10. **Client providing forged past timestamp `createdAt` instead of `request.time`** → `PERMISSION_DENIED`
11. **Driver injecting 20-item `intercityCities` array (> max 5)** → `PERMISSION_DENIED`
12. **Path ID poisoning with invalid characters (`../../evil` or 200-char ID)** → `PERMISSION_DENIED`
