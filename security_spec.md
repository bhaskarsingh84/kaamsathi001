# KaamSaathi Security Specification (Payload-First TDD)

## 1. Core Data Invariants
1. **Role & Privilege Isolation**: Users cannot self-assign `role: "admin"` on `/users/{userId}` creation or update; only verified administrators (`/admins/{uid}` or bootstrapped admin email with `email_verified == true`) can grant admin access or approve worker verification.
2. **PII Protection**: `/users/{userId}` (containing `email` and `phone`) is readable only by the document owner or an admin; `/requestResponses` and `/directInquiries` are readable only by the participating customer, target worker, or an admin.
3. **Portfolio Ownership**: `/workerPhotos/{photoId}` can only be created or deleted by the owning worker of `workerId` (`get(/databases/$(database)/documents/workers/$(workerId)).data.ownerUid == request.auth.uid`) or an admin.
4. **Immutable Ownership & Timestamps**: Ownership fields (`uid`, `ownerUid`, `customerUid`, `workerUid`, `createdAt`) cannot be reassigned after creation; `createdAt` and `updatedAt` must match `request.time`.
5. **Path & Size Bounds**: Every document ID matches `^[a-zA-Z0-9_-]+$` (`<= 128` chars), and every string/list field enforces explicit `.size()` bounds.
6. **Request Lifecycle & 1-to-1 Privacy**: Only `open` requests accept new responses or 1-to-1 thread messages (`/requestResponses/{responseId}/messages`); only the owning customer can tag multiple Service Professionals (while keeping status `open`), assign an `open` request to `assigned`, cancel an `open` request, or re-open a `cancelled` request; only the owning customer or assigned Service Professional can transition an `assigned` request to `complete`.
7. **Completed Request Reviews & Professional Replies**: Request-linked reviews require the customer to own the completed request assigned to that Service Professional; only the owning Service Professional (`workers/$(workerId).data.ownerUid == request.auth.uid`) can write `workerReply`, `workerReplyByUid`, and `workerReplyAt` on `/reviews/{reviewId}`.

## 2. Adversarial ("Dirty Dozen") Payloads
1. Unauthenticated read of `/users/{userId}` -> `PERMISSION_DENIED`.
2. Authenticated non-owner read (`get` or `list`) of another user's `/users/{otherUid}` -> `PERMISSION_DENIED`.
3. Self-escalation: new user creating `/users/{uid}` with `role: "admin"` -> `PERMISSION_DENIED`.
4. Profile update shadow field: user updating `/users/{uid}` with `role: "admin"` or `uid: "other"` -> `PERMISSION_DENIED`.
5. Service Professional self-verification: creating `/workers/{workerId}` with `verificationStatus: "verified"` -> `PERMISSION_DENIED`.
6. Service Professional updating `verificationStatus` or `baselineRating` on `/workers/{workerId}` -> `PERMISSION_DENIED`.
7. Attacker attaching a photo to another professional's `workerId` in `/workerPhotos/{photoId}` -> `PERMISSION_DENIED`.
8. Unverified email (`email_verified: false`) spoofing admin email -> `PERMISSION_DENIED`.
9. Non-owner reading `/directInquiries/{inquiryId}`, `/requestResponses/{responseId}`, or `/requestResponses/{responseId}/messages/{messageId}` -> `PERMISSION_DENIED`.
10. Customer creating `/reviews/{reviewId}` with `isHidden: true`, `rating: 99`, or pre-filled `workerReply` -> `PERMISSION_DENIED`.
11. Service Professional cancelling/tagging an `open` request, responding to an `assigned`/`cancelled` request, or replying to another professional's review -> `PERMISSION_DENIED`.
12. Unassigned Service Professional marking an `assigned` request `complete`, or non-admin writing `/auditLogs/{logId}` -> `PERMISSION_DENIED`.

