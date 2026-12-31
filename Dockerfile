FROM node:24-alpine AS builder
WORKDIR /app
RUN corepack enable && corepack prepare pnpm@10.30.3 --activate
COPY package.json pnpm-lock.yaml ./
RUN pnpm install --frozen-lockfile
COPY . .
ARG PUBLIC_UMAMI_URL=""
ARG PUBLIC_UMAMI_WEBSITE_ID=""
ENV PUBLIC_UMAMI_URL=${PUBLIC_UMAMI_URL}
ENV PUBLIC_UMAMI_WEBSITE_ID=${PUBLIC_UMAMI_WEBSITE_ID}
RUN pnpm verify:lock && pnpm build

FROM node:24-alpine AS runtime
WORKDIR /app
ARG APP_VERSION=0.1.0
ENV APP_VERSION=${APP_VERSION}
ENV NODE_ENV=production
ENV PORT=3000
COPY --from=builder /app/dist ./dist
COPY --from=builder /app/server ./server
COPY --from=builder /app/content/shorts.json ./content/shorts.json
COPY --from=builder /app/app.json ./app.json
COPY --from=builder /app/package.json ./package.json
EXPOSE 3000
CMD ["node", "server/index.mjs"]
