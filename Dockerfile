FROM node:26.15.1-slim@sha256:a74d637856659a6f5bb7e8e815a0c9c0be1901711ae0d0279c1e8a53e8d0c27e AS base

FROM base AS runtime-base
ENV NODE_ENV=production
ENV HOSTNAME=0.0.0.0
ENV PORT=3000
# Node 24 grows the young generation to 128 MiB, which costs ~100 MiB of RSS
# under load. 16 MiB semi-spaces match Node 22 at the same throughput.
ENV NODE_OPTIONS=--max-semi-space-size=16
# Limit glibc malloc arenas on node-slim so concurrent SSR bursts don't retain
# hundreds of megabytes of freed native memory.
ENV MALLOC_ARENA_MAX=2
RUN groupadd --system --gid 1001 nodejs \
    && useradd --system --uid 1001 --gid nodejs nodejs
WORKDIR /app
EXPOSE 3000
CMD ["node", "server.js"]

FROM base AS tooling
ENV PNPM_HOME="/pnpm"
ENV PATH="$PNPM_HOME:$PATH"
# pnpm 12 is a native binary; Renovate moves this image with packageManager
COPY --from=ghcr.io/pnpm/pnpm:12.16.1@sha256:33081d3d2c96ba582d316cfd630f0f43961d9c60ff919b50edd1835a1462976b /opt/pnpm /opt/pnpm
RUN for bin in pnpm pn pnpx pnx; do ln -s "/opt/pnpm/$bin" "/usr/local/bin/$bin"; done
# renovate: datasource=npm depName=turbo
ARG TURBO_VERSION=2.11.17
RUN npm install --global turbo@${TURBO_VERSION}
WORKDIR /app

FROM tooling AS pruner
COPY . .
RUN turbo prune web --docker

FROM tooling AS builder
# Install only the app's dependencies; source changes can reuse this layer.
COPY --from=pruner /app/out/json/ .
COPY --from=pruner /app/out/pnpm-lock.yaml ./pnpm-lock.yaml
COPY --from=pruner /app/out/pnpm-workspace.yaml ./pnpm-workspace.yaml
RUN --mount=type=cache,id=pnpm,target=/pnpm/store \
    pnpm install --frozen-lockfile --store-dir=/pnpm/store
COPY --from=pruner /app/out/full/ .

# Commit metadata must not invalidate the dependency installation.
ARG GIT_COMMIT_SHA=development
ENV GIT_COMMIT_SHA=$GIT_COMMIT_SHA
ENV SKIP_ENV_VALIDATION=true
ENV NEXT_OUTPUT=standalone
RUN turbo build --filter=web...

# Packages a standalone build produced on a matching glibc Linux host (used by CI).
FROM runtime-base AS prebuilt
ARG GIT_COMMIT_SHA=development
ENV GIT_COMMIT_SHA=$GIT_COMMIT_SHA
COPY --chown=nodejs:nodejs standalone ./
COPY --chown=nodejs:nodejs static ./apps/web/.next/static
COPY --chown=nodejs:nodejs public ./apps/web/public
USER nodejs
WORKDIR /app/apps/web

FROM runtime-base AS runner
ARG GIT_COMMIT_SHA=development
ENV GIT_COMMIT_SHA=$GIT_COMMIT_SHA
# Next.js traces runtime dependencies, avoiding a second production install.
COPY --from=builder --chown=nodejs:nodejs /app/apps/web/.next/standalone ./
COPY --from=builder --chown=nodejs:nodejs /app/apps/web/.next/static ./apps/web/.next/static
COPY --from=builder --chown=nodejs:nodejs /app/apps/web/public ./apps/web/public
USER nodejs
WORKDIR /app/apps/web
