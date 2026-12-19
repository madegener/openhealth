FROM node:24-bookworm-slim AS site
ENV NEXT_TELEMETRY_DISABLED=1
WORKDIR /src/website
COPY website/package*.json ./
RUN npm ci --no-audit --no-fund
COPY website/ ./
ARG OPENHEALTH_REPOSITORY_URL=https://github.com/whatifthisworks/openhealth
ENV OPENHEALTH_DOCS_URL=https://docs.openhealth.whatifthis.works/ \
    OPENHEALTH_DEMO_URL=https://demo.openhealth.whatifthis.works/
RUN OPENHEALTH_STANDALONE=1 npm run build

FROM node:24-bookworm-slim AS website
WORKDIR /app
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 HOSTNAME=0.0.0.0 PORT=3000
COPY --from=site --chown=node:node /src/website/.next/standalone ./
COPY --from=site --chown=node:node /src/website/.next/static ./.next/static
COPY --from=site --chown=node:node /src/website/public ./public
RUN install -d -o node -g node -m 0700 /var/lib/openhealth-survey
USER node
CMD ["node", "server.js"]

FROM node:24-bookworm-slim AS demo
WORKDIR /src
COPY package*.json ./
RUN npm ci --no-audit --no-fund
COPY tsconfig.json vite.config.ts ./
COPY shared/ shared/
COPY modules/ modules/
COPY web/ web/
RUN npm run build:demo && npm run build:design-system

FROM node:24-bookworm-slim AS docs
ENV NEXT_TELEMETRY_DISABLED=1
WORKDIR /src
RUN apt-get update && apt-get install -y --no-install-recommends zip unzip && rm -rf /var/lib/apt/lists/*
COPY package*.json ./
COPY developer-docs/package*.json developer-docs/
RUN npm ci --no-audit --no-fund && npm ci --prefix developer-docs --no-audit --no-fund
COPY LICENSE tsconfig.json ./
COPY scripts/ scripts/
COPY packages/ packages/
COPY docs/ docs/
COPY modules/ modules/
COPY server/ server/
COPY shared/ shared/
COPY developer-docs/ developer-docs/
WORKDIR /src/developer-docs
RUN npm run build && npm run check

FROM caddy:2.11.9-alpine AS gateway
COPY --from=docs /src/developer-docs/out /srv/docs
COPY --from=demo /src/dist/public-demo/index.html /src/dist/public-demo/openhealth.svg /srv/demo/
COPY --from=demo /src/dist/public-demo/assets /srv/demo/assets
COPY --from=demo /src/dist/design-system /srv/design-system
COPY deploy/Caddyfile /etc/caddy/Caddyfile
