# Security Specification — Aion Perfumes Firestore Rules

## 1. Data Invariants

1. **PII Isolation on Orders (`/orders/{orderId}`)**: Customer orders contain PII (`customerName`, `customerPhone`, `customerAddress`, `customerNotes`). Only verified administrators (`isAdmin()`) may `get`, `list`, `update`, or `delete` orders. Public storefront visitors may exclusively `create` a new order.
2. **Initial Order Integrity**: Publicly created orders MUST start with `status == 'nuevo'`, `adminNotes == ''`, non-empty validated `items` (1–50 items), non-negative monetary totals, valid folio pattern `^[A-Z0-9-]+$`, and server timestamps `createdAt == request.time && updatedAt == request.time`.
3. **Immutable Order Fields**: `createdAt` and `folio` cannot be modified after order creation.
4. **Admin-Only Catalog Mutations**: `storeConfig`, `aromas`, `bottles`, `bodyCare`, and `promoCodes` are publicly readable for storefront rendering, but mutations (`create`, `update`, `delete`) require verified admin identity (`isAdmin()`).
5. **Verified Identity Guard**: Admin email check strictly requires `request.auth.token.email_verified == true`. Unverified tokens are always rejected.
6. **Denial-of-Wallet Bounds**: Every string field enforces strict `.size()` upper bounds, every array enforces `.size()` limits, and all single-document path IDs must pass `isValidId()`.

## 2. The "Dirty Dozen" Adversarial Payloads

1. **Order PII Scraping (Unauthenticated `list` on `/orders`)** -> Must return `PERMISSION_DENIED`.
2. **Order PII Snooping (Non-admin authenticated `get` on `/orders/{id}`)** -> Must return `PERMISSION_DENIED`.
3. **Order Status Spoofing on Create (`status: "entregado"` by customer)** -> Must return `PERMISSION_DENIED`.
4. **Shadow Field Injection on Order Create (`isPaid: true` ghost key)** -> Must return `PERMISSION_DENIED`.
5. **Client Timestamp Forgery (`createdAt: "2020-01-01"`)** -> Must return `PERMISSION_DENIED`.
6. **Empty/Oversized Items Array (`items: []` or 51 items)** -> Must return `PERMISSION_DENIED`.
7. **ID Poisoning (`/orders/../../../admin` or 200-char ID)** -> Must return `PERMISSION_DENIED`.
8. **Admin Email Spoofing (`email: "cronos6xlab@gmail.com"`, `email_verified: false`)** -> Must return `PERMISSION_DENIED`.
9. **Unauthorized Price Tampering (Non-admin write to `/storeConfig/main`)** -> Must return `PERMISSION_DENIED`.
10. **Unauthorized Aroma Deletion (Non-admin `delete` on `/aromas/D0302NA`)** -> Must return `PERMISSION_DENIED`.
11. **Self-Assigned Admin Escalation (Non-admin `create` on `/admins/{uid}`)** -> Must return `PERMISSION_DENIED`.
12. **Immutable Field Mutation (Admin attempting to overwrite `createdAt` on `/orders/{id}`)** -> Must return `PERMISSION_DENIED`.
