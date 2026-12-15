FROM node:22.15.1-bookworm-slim AS build
RUN corepack enable && corepack prepare pnpm@10.29.3 --activate
WORKDIR /app
COPY . .
RUN pnpm install --frozen-lockfile && pnpm build && node scripts/build-server.mjs

FROM node:22.15.1-bookworm-slim AS runtime
WORKDIR /app
COPY --from=build /app/dist/server.mjs ./dist/server.mjs
COPY --from=build /app/apps/web/dist ./apps/web/dist
RUN mkdir -p /app/.data && chown -R node:node /app
USER node
ENV HOST=0.0.0.0 PORT=3011 AGENT_RELAY_STATE_FILE=/app/.data/state.json AGENT_RELAY_WEB_DIR=/app/apps/web/dist AGENT_RELAY_RUNTIME_CWD=/app
EXPOSE 3011
CMD ["node", "dist/server.mjs"]
