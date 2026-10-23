# RBAC: roles and permissions as data

Rules: BR-RBAC-01..08 (see `docs/product/requirements.md`). Principle: **every action is protected by a permission, never by a role name. Roles are data.**

## 1. Model

```mermaid
erDiagram
  Role ||--o{ User : "assigned to"
  Role ||--o{ RolePermission : "grants"
  Permission ||--o{ RolePermission : "granted in"
  Role {
    string id PK
    string name UK
    boolean publicSignup
  }
  Permission {
    string id PK
    string key UK
  }
  RolePermission {
    string roleId PK
    string permissionId PK
  }
```

- `Permission.key` is a dotted string such as `bid.place`. The catalogue of **known** keys lives in code (`PERMISSIONS` in `packages/shared/src/permissions.ts`) so routes and the UI can reference them with type safety. The **assignment** of permissions to roles lives in the database.
- `Role.publicSignup` says whether a person may choose that role on the public sign-up form (`POST /auth/register` rejects a role with `publicSignup = false` or an unknown role with `VALIDATION_FAILED { fields: [{ field: 'role', ... }] }`; `GET /auth/roles` lists the open ones).
- A user has exactly one role (`User.roleId`, `ON DELETE RESTRICT`). `RolePermission` rows are deleted with their role or permission (`ON DELETE CASCADE`).

### Initial data (`PERMISSIONS` and `DEFAULT_ROLES`)

| Permission key | Constant | Used by |
|---|---|---|
| `bid.place` | `BID_PLACE` | `POST /lots/:id/bids` (checked in `BiddingService`) |
| `wallet.view` | `WALLET_VIEW` | `GET /wallet`, `GET /wallet/entries` |
| `wallet.deposit` | `WALLET_DEPOSIT` | `POST /wallet/deposit` |
| `bids.view_own` | `BIDS_VIEW_OWN` | `GET /me/bids` |
| `lot.create` | `LOT_CREATE` | `POST /lots` |
| `lot.cancel` | `LOT_CANCEL` | `POST /lots/:id/cancel` |
| `lot.view_own` | `LOT_VIEW_OWN` | `GET /lots/mine` |
| `catalog.search` | `CATALOG_SEARCH` | `GET /catalog/*` |

| Role | `publicSignup` | Permissions |
|---|---|---|
| `bidder` | true | `bid.place`, `wallet.view`, `wallet.deposit`, `bids.view_own` |
| `auctioneer` | true | `lot.create`, `lot.cancel`, `lot.view_own`, `catalog.search` |
| visitor | n/a (no session, no row) | none: only public routes |

The separation required by the product comes from these sets alone (BR-RBAC-05): the auctioneer has no `bid.place`; the bidder has no `lot.create` / `lot.cancel`.

`RbacService.ensureBaseData()` runs on module init: it **upserts** every permission in `PERMISSIONS`, every role in `DEFAULT_ROLES`, and every default role-permission link. It never deletes anything someone created. Caveat: because it re-creates the default links on every boot, **removing a default permission from a default role through SQL is undone at the next restart**. To change what a built-in role can do, edit `DEFAULT_ROLES` in `packages/shared` (and add a migration for existing databases); custom roles are never touched.

## 2. Guard behavior

Implemented by the global `AuthGuard` (`auth/presentation/auth.guard.ts`) with the decorators in `shared/auth.decorators.ts`:

| Decoration on the route (or controller) | Visitor (no/invalid session) | Signed in without the permission | Signed in with it |
|---|---|---|---|
| none | allowed; `req.user = null` | allowed | allowed |
| `@RequireLogin()` | `401 AUTH_REQUIRED` | allowed | allowed |
| `@RequirePermission(a, b)` | `401 AUTH_REQUIRED` | `403 FORBIDDEN` with `data: { permission: '<first missing key>' }` | allowed (**all** listed keys are required) |

Mechanics:

1. `req.user` is rebuilt on **every** request from the `session` cookie: JWT verification, then `userFromId` loads the user, the role name and the role's permission keys from the database. Consequence: permission changes made in the database apply to the next request; no re-login needed.
2. Metadata is read with `reflector.getAllAndOverride` over `[handler, class]`: a decorator on the method overrides one on the controller.
3. The guard answers `FORBIDDEN` with `data.permission`, so the UI message can name the forbidden action (BR-RBAC-07).
4. `GET /auth/me` returns `{ user: { id, displayName, role, permissions } | null }`: this is how clients learn what to show.
5. Non-HTTP contexts (WebSocket) skip the guard; the socket handshake validates the session itself (`AuthService.userFromToken`), and `lot:join` needs no permission because lot data is public.

### The one special case: bidding

`POST /lots/:id/bids` uses `@RequireLogin()` and the service then checks `bid.place`:

| Caller | Result |
|---|---|
| Visitor | `401 AUTH_REQUIRED` (the web sends the person to login and back to the lot with the amount preserved) |
| Role holding `bid.place` | proceeds |
| Any role holding `lot.create` but not `bid.place` (the default `auctioneer`, or a custom role) | `403 BID_AUCTIONEER_NOT_ALLOWED` |
| Any other role without `bid.place` | `403 FORBIDDEN { permission: 'bid.place' }` |

The friendlier error code is chosen by permission (`lot.create` without `bid.place`), so no role name is read anywhere in the code (deviation D3 in [architecture.md](architecture.md) is resolved).

## 3. How to add a permission

Example: `lot.edit_own` (hypothetical).

1. **Declare the key** in `packages/shared/src/permissions.ts`:
   ```ts
   export const PERMISSIONS = { /* ... */ LOT_EDIT_OWN: 'lot.edit_own' } as const;
   ```
   Run `npm run build:shared`.
2. **Protect the route** (no role names anywhere):
   ```ts
   @Patch(':id') @RequirePermission(PERMISSIONS.LOT_EDIT_OWN)
   edit(@CurrentUser() user: AuthUser, ...) { ... }
   ```
3. **Grant it to roles.**
   - Built-in role: add the key to the role in `DEFAULT_ROLES`. `ensureBaseData()` creates the permission and the link at the next boot, on any database.
   - Role created as data (see below) or an existing deployed database you do not want to restart: SQL.
     ```sql
     -- ids are TEXT and generated by Prisma on the client side: supply one
     INSERT INTO "Permission" (id, key) VALUES (gen_random_uuid()::text, 'lot.edit_own')
       ON CONFLICT (key) DO NOTHING;

     INSERT INTO "RolePermission" ("roleId", "permissionId")
     SELECT r.id, p.id FROM "Role" r, "Permission" p
     WHERE r.name = 'auctioneer' AND p.key = 'lot.edit_own'
     ON CONFLICT DO NOTHING;
     ```
4. **UI:** read `permissions` from `GET /auth/me` and show or hide the control by key (never by role name). The server still checks (BR-RBAC-06). Front-end specifics are in the later front-end pass.
5. **Tests:** at least (a) visitor gets 401, (b) a role without the key gets 403 with `data.permission`, (c) a role with the key succeeds. Use `signup(t, 'bidder' | 'auctioneer')`, or insert a custom role and user directly (example below).

## 4. How to add a role

Roles are data, so no code change is required (BR-RBAC-03, BR-RBAC-08: no admin screen for now; initial data or script).

### SQL

```sql
-- 1) the role (publicSignup = true lets people choose it at sign-up)
INSERT INTO "Role" (id, name, "publicSignup")
VALUES (gen_random_uuid()::text, 'moderator', false);

-- 2) its permissions (keys must already exist in "Permission")
INSERT INTO "RolePermission" ("roleId", "permissionId")
SELECT r.id, p.id
FROM "Role" r JOIN "Permission" p ON p.key IN ('lot.view_own', 'catalog.search')
WHERE r.name = 'moderator';

-- 3) check
SELECT r.name, array_agg(p.key ORDER BY p.key) AS permissions
FROM "Role" r
LEFT JOIN "RolePermission" rp ON rp."roleId" = r.id
LEFT JOIN "Permission" p ON p.id = rp."permissionId"
GROUP BY r.name ORDER BY r.name;
```

To move a user to the new role:

```sql
UPDATE "User" SET "roleId" = (SELECT id FROM "Role" WHERE name = 'moderator') WHERE email = 'someone@example.com';
```

(Takes effect on the user's next request; the cached `PublicUser` in an open browser tab updates on the next `/auth/me`.)

### Seed script (TypeScript, idempotent)

```ts
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();
async function main() {
  const role = await prisma.role.upsert({
    where: { name: 'moderator' },
    update: {},
    create: { name: 'moderator', publicSignup: false },
  });
  for (const key of ['lot.view_own', 'catalog.search']) {
    const permission = await prisma.permission.upsert({ where: { key }, update: {}, create: { key } });
    await prisma.rolePermission.upsert({
      where: { roleId_permissionId: { roleId: role.id, permissionId: permission.id } },
      update: {},
      create: { roleId: role.id, permissionId: permission.id },
    });
  }
}
main().finally(() => prisma.$disconnect());
```

Prisma fills in the `id` for you; this is the preferred way when the role should survive `POST /api/test/reset` (put it in `seedScenario`, since reset truncates every table and then calls `ensureBaseData()` + `seedScenario()`).

### Making a role selectable at sign-up

```sql
UPDATE "Role" SET "publicSignup" = true WHERE name = 'moderator';
```

`GET /auth/roles` returns it immediately; the sign-up form is built from that response.

## 5. Notes and limits

- A role without any permission is valid (it behaves like a signed-in visitor).
- A user cannot hold two roles at once; model "both" as a new role with the union of permissions.
- Permission keys that exist in the database but in no route are harmless.
- Pseudonyms, audit and receipts are public and need no permission (BR-AUD-01, BR-SETTLE-06).
- The auctioneer does not hold `wallet.view` / `wallet.deposit`; the money they receive is shown through `GET /lots/mine` (`totalReceivedCents`). A ledger view for auctioneers (BR-WALLET-07 mentions the seller credit appearing in a statement) would need `wallet.view` granted to `auctioneer`, i.e. one `INSERT INTO "RolePermission"`; no code change.

## 6. Tests

| What | Where |
|---|---|
| Sign-up gives the right permissions; unknown role refused; `/auth/roles` | `auth/__tests__/auth.spec.ts` |
| A role + permissions created purely as DB rows get the permissions on `/auth/me` and guard enforcement (`FORBIDDEN` with `data.permission`); a grant to an existing role applies on the next request; a new permission row shows up; `publicSignup = false` is hidden and rejected at sign-up, `true` opens it; no admin / role-management / password-recovery route exists | `auth/__tests__/auth.spec.ts` (BR-RBAC-03/04/08, BR-USER-04) |
| A custom role with `lot.create` and without `bid.place` gets `BID_AUCTIONEER_NOT_ALLOWED` (by permission, not by role name) | `auctions/__tests__/bidding.spec.ts` |
| `FORBIDDEN` with `data.permission` on catalog | `catalog/__tests__/catalog.spec.ts` |
| Wallet routes: visitor 401, auctioneer 403 | `payments/__tests__/payments.spec.ts` |
| Create/cancel lot: bidder 403 `FORBIDDEN`, visitor 401 | `auctions/__tests__/lots-create.spec.ts`, `lots-cancel.spec.ts` |
| Seller panel: bidder 403 | `auctions/__tests__/lots-seller-panel.spec.ts` |
| My bids: visitor 401, auctioneer 403 | `auctions/__tests__/settlement-receipts.spec.ts` |
| Bid: visitor `AUTH_REQUIRED`, auctioneer `BID_AUCTIONEER_NOT_ALLOWED`, other role without `bid.place` `FORBIDDEN` | `auctions/__tests__/bidding.spec.ts` |
| Socket handshake needs a session | `realtime/__tests__/realtime.spec.ts` |
| Base roles exist after boot | `test/smoke.spec.ts` |

Adding tests for a custom role: create the role and a user with `prisma` (as in the SQL above) and obtain a session through `POST /api/auth/login` with a supertest agent; or `signup(t, 'bidder')` and then `prisma.user.update({ data: { roleId } })`, since permissions are read per request.
