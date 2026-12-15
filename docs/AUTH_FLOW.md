# ResolveX Authentication & RBAC Architecture

## 1. Roles & Account Provisioning

ResolveX enforces three explicit product roles defined in `server/src/config/roles.js` and `client/src/utils/constants.js`:

- **`CITIZEN`**: Publicly self-registered via `POST /api/auth/register`.
- **`DEPARTMENT_ADMIN`**: Never created via public registration. Provisioned through the controlled seed script (`npm --prefix server run seed:admin`) using environment variables (`SEED_ADMIN_*`).
- **`FIELD_WORKER`**: Provisioned by an authenticated `DEPARTMENT_ADMIN` via `POST /api/admin/field-workers`.

Attempting to pass `role: "DEPARTMENT_ADMIN"` or `role: "FIELD_WORKER"` to `POST /api/auth/register` returns `403 Forbidden`.

---

## 2. User Data Model (`server/src/models/User.model.js`)

| Field | Type | Constraints / Behavior |
|---|---|---|
| `fullName` | `String` | Required, trimmed, 2–100 chars |
| `email` | `String` | Required, unique, trimmed, normalized lowercase |
| `passwordHash` | `String` | Required, `select: false`, stripped from `toJSON` / `toObject` |
| `role` | `String` | Enum `CITIZEN`, `DEPARTMENT_ADMIN`, `FIELD_WORKER` |
| `phone` | `String` | Optional, trimmed |
| `departmentId` | `ObjectId` | Optional reference to `Department` |
| `skills` | `[String]` | Optional list of worker capabilities |
| `isAvailable` | `Boolean` | Default `true` |
| `isActive` | `Boolean` | Default `true` (inactive accounts are blocked with `403`) |
| `createdAt`, `updatedAt` | `Date` | Managed automatically via Mongoose `timestamps: true` |

---

## 3. Token Strategy & Meaningful Logout

1. **Password Hashing**: Passwords are validated via Zod (minimum 8 characters, at least 1 uppercase letter, 1 lowercase letter, and 1 digit) and hashed using `bcryptjs` (`BCRYPT_SALT_ROUNDS`, default `12`).
2. **JWT Generation**: On registration or login, the backend issues a signed JWT containing:
   - `sub`: User MongoDB `_id`
   - `role`: User role
   - `jti`: Unique UUID v4 token identifier
   - `exp`: Expiration configured via `JWT_EXPIRES_IN`
3. **Authentication (`authenticate` middleware)**:
   - Parses `Authorization: Bearer <token>`
   - Verifies JWT signature & expiry via `jsonwebtoken`
   - Queries `RevokedToken` by `jti` to reject logged-out tokens (`401`)
   - Loads `User` by `sub` and checks `isActive` (`403` if deactivated)
4. **Logout (`POST /api/auth/logout`)**:
   - Protected by `authenticate`
   - Stores `{ jti, userId, expiresAt }` in the `RevokedToken` collection, which uses a MongoDB TTL index (`expires: 0`) so revoked entries automatically expire when the token's natural lifetime ends.
5. **Role-Based Authorization (`authorize(...roles)`)**:
   - Runs after `authenticate` and verifies `req.user.role` is included in `allowedRoles`, returning `403 Forbidden` otherwise.

---

## 4. API Endpoints

| Method | Path | Middleware | Purpose |
|---|---|---|---|
| `POST` | `/api/auth/register` | `authRateLimiter`, `validate(registerSchema)` | Citizen registration |
| `POST` | `/api/auth/login` | `authRateLimiter`, `validate(loginSchema)` | Email/password login |
| `GET` | `/api/auth/me` | `authenticate` | Return current authenticated user |
| `POST` | `/api/auth/logout` | `authenticate` | Revoke active JWT (`jti`) |
| `GET` | `/api/admin/users` | `authenticate`, `authorize('DEPARTMENT_ADMIN')` | List users (admin only) |
| `POST` | `/api/admin/field-workers` | `authenticate`, `authorize('DEPARTMENT_ADMIN')` | Provision field worker (admin only) |

---

## 5. Frontend Auth Flow

- **Auth State (`client/src/context/AuthContext.jsx`)**: Persists the JWT in `localStorage` (`resolvex_token`), syncs the Axios `Authorization` header interceptor, hydrates `user` on startup via `GET /api/auth/me`, and clears invalid/expired sessions automatically.
- **Route Guards (`client/src/components/auth/ProtectedRoute.jsx`)**:
  - `ProtectedRoute`: Redirects unauthenticated visitors to `/login` (preserving intended destination) and redirects mismatched roles to `/unauthorized`.
  - `PublicOnlyRoute`: Redirects already-authenticated users on `/login` or `/register` to their role home (`/citizen`, `/admin`, or `/worker`).
