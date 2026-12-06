# Diya API: production image (build from the repo root):
#   docker build -f apps/server/Dockerfile -t diya-server .
FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
# all workspace manifests so the lockfile matches; only the server's deps get installed
COPY apps/server/package.json apps/server/
COPY apps/mobile/package.json apps/mobile/
COPY apps/web/package.json apps/web/
COPY packages/core/package.json packages/core/
RUN npm ci --workspace server --include-workspace-root=false --ignore-scripts
COPY apps/server apps/server
RUN npm run build -w server && npm prune --omit=dev --workspace server

FROM node:22-alpine
ENV NODE_ENV=production
WORKDIR /app
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/apps/server/dist ./dist
COPY --from=build /app/apps/server/migrations ./migrations
COPY apps/server/package.json ./
USER node
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=5s CMD wget -qO- http://127.0.0.1:8080/health || exit 1
CMD ["node", "dist/index.js"]
