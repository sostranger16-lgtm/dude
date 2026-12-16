# Security Specification — Smart Student Profile Dashboard

## 1. Data Invariants
1. Every document under `/students/{userId}` and its subcollections (`skills`, `courses`, `academics`, `projects`, `interviews`, `careerChats`) belongs exclusively to `userId == request.auth.uid` with `email_verified == true`.
2. Every subcollection document must have `ownerId == userId == request.auth.uid`, validated on create and immutable on update.
3. No collection allows unauthenticated or cross-user listing of PII (`email`, `phone`). `/publicProfiles/{userId}` contains zero PII and disables `list` (`allow list: if false`).
4. All string fields enforce explicit `min`/`max` `.size()` constraints, and all IDs match `^[a-zA-Z0-9_\-]+$` (`<= 128` chars).
5. All `createdAt` / `updatedAt` timestamps must match `request.time` on creation, `createdAt` is immutable on update, and `updatedAt` must equal `request.time` on update.

## 2. The "Dirty Dozen" Adversarial Payloads
1. Cross-user profile read (`GET /students/otherUserUid` as `aliceUid`) -> `PERMISSION_DENIED`.
2. Unverified email write (`CREATE /students/aliceUid` with `email_verified: false`) -> `PERMISSION_DENIED`.
3. Shadow field injection on profile (`CREATE /students/aliceUid` with extra `isAdmin: true`) -> `PERMISSION_DENIED`.
4. Identity spoofing on subcollection (`CREATE /students/aliceUid/skills/s1` with `ownerId: "bobUid"`) -> `PERMISSION_DENIED`.
5. Oversized ID poisoning (`CREATE /students/aliceUid/skills/<200-char-id>`) -> `PERMISSION_DENIED`.
6. Client-forged timestamp (`CREATE /students/aliceUid/skills/s1` with past `createdAt`) -> `PERMISSION_DENIED`.
7. Mutating `createdAt` or `ownerId` (`UPDATE /students/aliceUid/skills/s1` changing `ownerId`) -> `PERMISSION_DENIED`.
8. Invalid enum on skill category (`CREATE /students/aliceUid/skills/s1` with `category: "admin"`) -> `PERMISSION_DENIED`.
9. Out-of-bounds proficiency (`CREATE /students/aliceUid/skills/s1` with `proficiency: 999`) -> `PERMISSION_DENIED`.
10. Unbounded array injection (`CREATE /students/aliceUid` with 30 `interests` items) -> `PERMISSION_DENIED`.
11. Public profile PII leak (`CREATE /publicProfiles/aliceUid` with `email: "a@b.com"`) -> `PERMISSION_DENIED`.
12. Collection scraping (`LIST /publicProfiles` or `LIST /students`) -> `PERMISSION_DENIED`.
