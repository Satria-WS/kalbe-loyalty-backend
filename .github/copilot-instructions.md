# Copilot instructions

## Project shape

- This is an Express 4 REST backend written in strict TypeScript; CommonJS output is written to `dist/`.
- `src/app.ts` creates the Express app, installs security/compression/cors/rate-limit/cookie middleware, and calls `initRoutes(app)`.
- `src/routes.ts` owns top-level route and Swagger setup. Mount feature routers under `/api/`.
- `src/controllers/` contains Express routers and handler logic.
- `src/middlewares/` contains request authentication and authorization guards.
- `src/validation/` contains Joi request schemas.
- `src/interfaces/` contains request and JWT data types.
- `src/utils/prisma.ts` is the shared Prisma client singleton.
- `prisma/schema.prisma` is the source of truth for the MySQL data model; migrations live under `prisma/migrations/`.

## Build and run

The repository has no test runner configured: `npm test` currently exits with an error, and no test files or test framework are present.

```powershell
npm install
npx prisma generate
npm run dev
npm run build
npm start
npx prisma migrate dev
npx prisma migrate deploy
npx eslint "src/**/*.ts" "config/**/*.ts"
```

- `npm run dev` uses nodemon and executes `src/app.ts`.
- `npm run build` runs `tsc`; it currently fails on existing Express 5 type incompatibilities in `src/controllers/auth.controller.ts` and `src/routes.ts`, plus a JWT secret typing issue.
- `npm start` serves `dist/app.js` after a successful build.
- Swagger UI is mounted at `/api-docs`; the configured source is `swagger.yml`, which is not currently present.

No single-test command exists because there is no test suite. After introducing a test framework, add a real package script and document the exact file/name filtering command here.

## Environment and configuration

Create a local `.env`; it is intentionally excluded by `.gitignore`. Runtime code uses:

- `DATABASE_URL` for Prisma/MySQL.
- `PORT`
- `SECRET_KEY`
- `RATE_LIMIT_WINDOWMS`
- `RATE_LIMIT_MAX`
- `JWT_EXPIRED`

Environment-aware values are in `config/development.ts` and `config/production.ts`, with `config` used through `config.get(...)`.

## Repository conventions

- Controllers export a named Express `Router` (for example `authRouter`) and attach handlers directly; route registration is centralized in `src/routes.ts`.
- Keep Joi validation at the start of mutating handlers and return HTTP 400 with `{ error }` on validation failures.
- Use Prisma through `src/utils/prisma.ts`; do not create additional `PrismaClient` instances in handlers.
- Authentication is cookie-or-bearer based. `Authorization` is read from the cookie or `Authorization: Bearer <token>` header. `authMiddleware` resolves the user and attaches it as `req.user`; `isAuthenticated` rejects unauthenticated requests.
- Use the `RequestModified` interface for handlers that depend on `req.user`.
- The auth controller hashes passwords with bcrypt, returns selected public fields, and uses `Authorization` as the JWT cookie name.
- Soft-deletion fields use `deleted_at`/`deleted_by_id`; lookups that should exclude deleted records explicitly add `deleted_at: null`.
- Prisma relation writes use nested `connect` syntax, as in role assignment during registration.
- Production responses in existing handlers are plain strings or `{ error }`/`{ message }` JSON objects rather than a shared response helper.
- `prisma/schema.prisma` includes MySQL models for users, roles, companies, products, tiers, categories, packing, suppliers, and product transactions.

## Known integration state

- `authRouter` is implemented in `src/controllers/auth.controller.ts` but is not currently mounted in `src/routes.ts`; `/api/login`, `/api/register`, `/api/me`, and the other auth handlers are therefore not active until it is mounted.
- The root route in `src/controllers/index.controller.ts` is mounted at `/api/`.
