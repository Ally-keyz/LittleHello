# Build context is the repository root:
#   docker build -f apps/api/Dockerfile -t littlehello-api .
FROM node:20-alpine AS build
WORKDIR /app
RUN corepack enable
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY packages/shared/package.json packages/shared/
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
RUN pnpm install --frozen-lockfile
COPY tsconfig.base.json ./
COPY packages/shared packages/shared
COPY apps/api apps/api
RUN pnpm --filter @littlehello/shared build && pnpm --filter @littlehello/api build

FROM node:20-alpine AS runtime
ENV NODE_ENV=production
# Listen on all interfaces so container port mapping / hosting proxies work.
ENV API_HOST=0.0.0.0
# FFmpeg renders the server-side final mix (voice + melody with ducking).
RUN apk add --no-cache ffmpeg
WORKDIR /app
COPY --from=build /app /app
EXPOSE 3001
USER node
CMD ["node", "apps/api/dist/server.js"]
