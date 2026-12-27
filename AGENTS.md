# Agent instructions

## Stack

- Node.js/TypeScript Express 4 backend using CommonJS compilation.
- Prisma ORM with MySQL.
- Joi validation, bcrypt password hashing, JWT/cookie authentication, Helmet, CORS, compression, and rate limiting.

## Working areas

- `apps/api/src/app.ts`: application bootstrap and global middleware.
- `apps/api/src/routes.ts`: route mounting and Swagger UI configuration.
- `apps/api/src/controllers/`: Express router and request-handler implementation.
- `apps/api/src/middlewares/`: authentication and authorization middleware.
- `apps/api/src/validation/`: Joi schemas.
- `apps/api/src/interfaces/`: request and JWT data types.
- `apps/api/src/utils/prisma.ts`: shared Prisma client singleton.
- `apps/api/prisma/schema.prisma`: MySQL data model.
- `apps/api/prisma/migrations/`: migration history.
- `apps/api/config/development.ts` and `apps/api/config/production.ts`: environment-backed configuration.
- `apps/web/src/`: Vue 3 frontend application.

## Commands

```powershell
npm install
npm exec --workspace=apps/api -- prisma generate
npm run dev
npm run build
npm start
npm exec --workspace=apps/api -- prisma migrate dev
npm exec --workspace=apps/api -- prisma migrate deploy
npm run lint
npm run typecheck
npm test
```

The API uses Vitest and Supertest for smoke tests. The web workspace does not currently have a configured test runner.

## Runtime state

Create `apps/api/.env` for `DATABASE_URL`, `PORT`, `SECRET_KEY`, `RATE_LIMIT_WINDOWMS`, `RATE_LIMIT_MAX`, and `JWT_EXPIRED`. Create root `.env` only for Docker MySQL variables. Environment files are gitignored.

Before changes:

- Check `apps/api/prisma/schema.prisma` and migrations when modifying persistence.
- Preserve strict TypeScript settings and CommonJS module behavior.
- Route feature handlers through `apps/api/src/routes.ts` and mount feature routers under `/api/`.
- Use `apps/api/src/utils/prisma.ts` instead of constructing another Prisma client.
- Use Joi validation before mutation handlers and existing `{ error }` / `{ message }` response patterns.
- Use `RequestModified` for handlers that consume `req.user`.
- Read authentication from the `Authorization` cookie or bearer header; protect routes with `isAuthenticated` when required.
- Preserve soft-delete behavior: deleted records use `deleted_at` and `deleted_by_id`.
