# Security Specification & Dirty Dozen Payloads

## 1. Data Invariants
1. **Identity Integrity**: Every document under `/users/{userId}` and its subcollections (`courses`, `absences`, `schedule`) belongs strictly to `userId == request.auth.uid` with `request.auth.token.email_verified == true`.
2. **PII Isolation**: User email and profile records at `/users/{userId}` cannot be read, listed, or modified by any other authenticated or unauthenticated user.
3. **Referential Integrity (Master Gate)**: A `Course`, `AbsenceLog`, or `ScheduleSlot` cannot be created unless the parent `/users/{userId}` document exists and is owned by `request.auth.uid`. Furthermore, an `AbsenceLog` or `ScheduleSlot` cannot be created or reassigned unless the referenced `courseId` exists in `/users/{userId}/courses/{courseId}`.
4. **Immutable Ownership & Timestamps**: `uid`, `ownerId`, and `createdAt` cannot be modified after creation. `createdAt` and `updatedAt` must equal `request.time`.
5. **Bounded Sizes & Arrays**: All strings have explicit `.size()` caps, IDs match `^[a-zA-Z0-9_\\-]+$`, and `assessments` is bounded to `<= 15` elements.

## 2. The "Dirty Dozen" Attack Payloads
1. **Unauthenticated Profile Create**: `{ uid: "u1", email: "a@b.com" }` without `request.auth` -> `PERMISSION_DENIED`.
2. **Unverified Email Write**: Authenticated user with `email_verified: false` creating `/users/u1` -> `PERMISSION_DENIED`.
3. **Cross-User PII Read**: User `u2` attempting `get(/users/u1)` -> `PERMISSION_DENIED`.
4. **Collection List Scraping**: User `u2` attempting `list(/users)` or `list(/users/u1/courses)` -> `PERMISSION_DENIED`.
5. **Identity Spoofing on Course Create**: User `u1` creating `/users/u1/courses/c1` with `ownerId: "u2"` -> `PERMISSION_DENIED`.
6. **Shadow Ghost Field Injection**: User `u1` updating `/users/u1` with `{ university: "ODTÜ", isAdmin: true, updatedAt: request.time }` -> `PERMISSION_DENIED`.
7. **ID Poisoning**: Creating `/users/u1/courses/bad$id..1500chars` -> `PERMISSION_DENIED`.
8. **Orphaned Absence Log**: Creating `/users/u1/absences/a1` referencing non-existent `courseId: "missing-course"` -> `PERMISSION_DENIED`.
9. **Client Timestamp Forgery**: Creating a course with `createdAt: "2020-01-01T00:00:00Z"` instead of `request.time` -> `PERMISSION_DENIED`.
10. **Immutable Field Mutation**: Updating `createdAt` or `ownerId` on an existing course -> `PERMISSION_DENIED`.
11. **Unbounded Array / Payload Exhaustion**: Creating a course with 50 assessments or a 5,000-char `note` -> `PERMISSION_DENIED`.
12. **Type Poisoning on Whitelisted Update**: Updating `showWeekend` on `/users/u1` with `"true"` (string instead of boolean) -> `PERMISSION_DENIED`.
