# Agent instructions

## Stack

- Node.js/TypeScript Express 4 backend using CommonJS compilation.
- Prisma ORM with MySQL.
- Zod validation (schemas + inferred TypeScript types), bcrypt password hashing, JWT/cookie authentication, Helmet, CORS, compression, and rate limiting.

## Working areas

- `apps/api/src/app.ts`: application bootstrap and global middleware.
- `apps/api/src/routes.ts`: route mounting and Swagger UI configuration.
- `apps/api/src/controllers/`: Express routers and thin request handlers (validate -> call service -> respond).
- `apps/api/src/services/`: business rules and multi-step database work (no `req`/`res`).
- `apps/api/src/middlewares/`: authentication and authorization middleware.
- `apps/api/src/validation/`: Zod schemas and inferred input types (`common.ts` holds shared helpers).
- `apps/api/src/interfaces/`: request and JWT data types.
- `apps/api/src/utils/`: shared helpers (`prisma.ts`, `async-handler.ts`, `app-error.ts`, `validate.ts`, `pagination.ts`, `sanitize-user.ts`, `auth-token.ts`).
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
npm run format
npm run format:check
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
- Use Zod validation before mutation handlers and existing `{ error }` / `{ message }` response patterns.
- Use `RequestModified` for handlers that consume `req.user`.
- Read authentication from the `Authorization` cookie or bearer header; protect routes with `isAuthenticated` when required.
- Preserve soft-delete behavior: deleted records use `deleted_at` and `deleted_by_id`.

## Controller conventions

Every route handler reads top-to-bottom as three steps: validate input, call a service (or a short Prisma query), send the response.

Template:

```ts
// PATCH /api/products/:id -> update only the fields that were sent.
productsRouter.patch(
  '/:id',
  isAdmin,
  asyncHandler(async (req, res) => {
    // 1. Validate input.
    const body = validate(productPatchValidation, req.body);

    // 2. Check the record exists.
    const existing = await prisma.product.findFirst({
      where: { id: req.params.id, deleted_at: null },
      select: { id: true },
    });
    if (!existing) throw new AppError(404, 'Record not found');

    // 3. Update and respond.
    const product = await prisma.product.update({
      where: { id: req.params.id },
      data: buildProductUpdateData(body),
    });
    res.json({ data: product });
  }),
);
```

Rules:

- Wrap every async route handler in `asyncHandler(...)`; never write `try/catch/next(error)` in controllers.
- Keep business rules, transactions, and stock logic in `apps/api/src/services/`. Small read-only queries may stay in the controller.
- Throw `AppError(statusCode, message)` for expected failures; never build `{ error }` responses by hand.
- Success shape: `{ data }`; lists: `{ data, pagination }`; errors: `{ error: string }` (produced by `error-handler.ts`).
- Status codes: 200 read/update, 201 create, 204 delete, 400 bad input, 401 auth, 404 missing, 409 conflict.
- Apply Zod schemas only through `validate(schema, req.body)`; the body type is inferred from the schema (no manual `validate<Type>`). Schemas live in `apps/api/src/validation/`, never inline in controllers.
- Use `parsePagination(req.query)` instead of manual page/pageSize parsing.
- Use `RequestModified` for `req.user`; use `toUserProfile` / `removeSensitiveFields` for user responses.
- Use guard clauses and early throws; avoid nested ternaries. Extract filter/update builders into named helper functions.
- Put constants (groups of movement types, reverse-type maps) in named `const`s with comments explaining the rule.
- Comment the route (method + URL + purpose) and any non-obvious "why"; use numbered step comments for multi-step handlers.
- No `any`; declare body interfaces near the top of the controller.
- Soft delete is `deleted_at` + `deleted_by_id` via `prisma.*.update`, never `delete`.
