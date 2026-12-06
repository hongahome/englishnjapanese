# Security Specification — Shirley's Otter Bilingual AI Speaking Tutor

## 1. Data Invariants
1. **Strict Single-User Isolation**: Every document under `/users/{userId}/...` belongs strictly to `userId`. Only an authenticated, email-verified user whose `request.auth.uid == userId` may read, list, create, update, or delete their own records.
2. **Master Gate Parent Integrity**: A message at `/users/{userId}/sessions/{sessionId}/messages/{messageId}` cannot be created unless its parent session `/users/{userId}/sessions/{sessionId}` exists and belongs to `userId`.
3. **Immutable Ownership & Temporal Integrity**: `userId`, `sessionId`, and `createdAt` are immutable after creation; `createdAt` (on create) and `updatedAt` (on create/update) must strictly equal `request.time`.
4. **Volumetric & Schema Strictness**: All document IDs match `^[a-zA-Z0-9_\-]+$` (`<= 128` chars), every string enforces explicit `.size()` ceilings, every array enforces `.size()` limits, and `hasOnly(...)` blocks shadow fields on create and update.

## 2. The "Dirty Dozen" Adversarial Payloads (Must Return PERMISSION_DENIED)
1. **Cross-User Read**: User B attempts `get` on `/users/userA/preferences/settings`.
2. **Unverified Email Write**: Authenticated user with `email_verified: false` attempts `create` on `/users/userA/sessions/s1`.
3. **Shadow Field Injection (Preferences)**: User A creates preferences with extra ghost field `isAdmin: true`.
4. **UID Spoofing (Session)**: User A creates `/users/userA/sessions/s1` with `userId: "userB"`.
5. **Client-Forged Timestamp**: User A creates session with `createdAt` set to a past client timestamp instead of `request.time`.
6. **ID Poisoning**: User A writes a document ID containing invalid characters or 200-char string (`../evil` or 200 `'a'`s).
7. **Orphaned Message Creation**: User A creates `/users/userA/sessions/nonexistent/messages/m1` when parent session does not exist.
8. **Session Immutability Tampering**: User A updates session attempting to change `createdAt` or `language`.
9. **Oversized Payload (DoW)**: User A sends a 10,000-character `text` field in a message (exceeds `4000` limit).
10. **Unbounded Array Injection**: User A creates a message with `quickHints` containing 50 items (exceeds `4` limit).
11. **Diagnostic Shadow Update Tampering**: User A updates a diagnostic trying to overwrite `inputText` or `explanationZh` instead of only `shadowScore` and `updatedAt`.
12. **Out-of-Range Score Poisoning**: User A updates `shadowScore` to `999` or `"hacked"` instead of `0..100` number.
