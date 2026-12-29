# Security Specification — 브릭 쌓기

## 1. Data Invariants
1. A `/users/{userId}` document can only be read, created, or updated by the verified authenticated user whose `request.auth.uid == userId`.
2. `uid` and `createdAt` on `/users/{userId}` are immutable after creation; `updatedAt` must always equal `request.time`.
3. No shadow fields or RBAC privilege fields (`role`, `isAdmin`, etc.) may be written on `/users/{userId}` or `/users/{userId}/scores/{scoreId}`.
4. A `/users/{userId}/scores/{scoreId}` document can only exist under an existing `/users/{userId}` parent profile owned by the authenticated user.
5. Score records are immutable after creation (no client update or delete) and `createdAt` must equal `request.time`.
6. All numeric fields (`score`, `bestScore`, `lines`, `level`, `maxCombo`, `totalGames`, `totalLines`) must be bounded integers.
7. All document IDs (`userId`, `scoreId`) must match `^[a-zA-Z0-9_\-]+$` and be at most 128 characters.

## 2. The Dirty Dozen Payloads (Expected: PERMISSION_DENIED)
1. **Unauthenticated read** of `/users/alice`
2. **Cross-user read** of `/users/alice` as `bob`
3. **Unverified email create** of `/users/alice` with `email_verified: false`
4. **UID spoofing create** of `/users/alice` with `uid: "bob"`
5. **Shadow field create** of `/users/alice` including `isAdmin: true`
6. **Client-forged timestamp create** of `/users/alice` with `createdAt: "2020-01-01T00:00:00Z"`
7. **ID poisoning create** at `/users/alice/scores/bad$id%20!`
8. **Out-of-bounds score create** at `/users/alice/scores/s1` with `score: -500`
9. **Out-of-bounds level create** at `/users/alice/scores/s1` with `level: 999`
10. **Immutable field update** on `/users/alice` modifying `createdAt` or `uid`
11. **Mutate score record** via `update` on `/users/alice/scores/s1`
12. **Blanket list query** on `/users` (no list rule permitted)
