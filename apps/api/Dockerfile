FROM node:22-alpine

WORKDIR /app

COPY package.json package-lock.json ./
COPY apps/api/package.json apps/api/package.json
COPY apps/web/package.json apps/web/package.json

RUN npm ci

COPY apps/api apps/api

RUN npm exec --workspace=apps/api -- prisma generate \
    && npm run build --workspace=apps/api

WORKDIR /app/apps/api
ENV NODE_ENV=production
ENV PORT=9000

EXPOSE 9000

CMD ["node", "dist/app.js"]
