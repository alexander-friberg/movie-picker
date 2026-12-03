# syntax=docker/dockerfile:1

# 1. Install dependencies with Bun, exactly as locked.
FROM oven/bun:1.4.5 AS deps
WORKDIR /app
COPY package.json bun.lock ./
RUN bun install --frozen-lockfile

# 2. Build the standalone Next.js server.
FROM oven/bun:1.4.5 AS build
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN bun run build

# 3. Run it on a small Node image as a non-root user.
FROM node:26-slim AS runtime
WORKDIR /app
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    PORT=3000 \
    HOSTNAME=0.0.0.0
COPY --from=build --chown=node:node /app/.next/standalone ./
COPY --from=build --chown=node:node /app/.next/static ./.next/static
# After the copies, so a new commit SHA doesn't invalidate the layers above.
ARG GIT_SHA=dev
ENV APP_VERSION=$GIT_SHA
USER node
EXPOSE 3000
CMD ["node", "server.js"]
