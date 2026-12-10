# Konteks build = akar repositori (folder yang memuat .actor/).
FROM apify/actor-node:24 AS builder
COPY --chown=myuser:myuser package.json package-lock.json .npmrc tsconfig.base.json ./
COPY --chown=myuser:myuser packages ./packages
# NODE_ENV=production di image Apify membuat npm ci melewati devDependencies (tsc). --include=dev memaksanya terpasang.
RUN npm ci --include=dev --no-audit --no-fund \
 && npm run build

FROM apify/actor-node:24
COPY --chown=myuser:myuser package.json package-lock.json .npmrc ./
COPY --chown=myuser:myuser packages/sumbercap/package.json ./packages/sumbercap/package.json
COPY --chown=myuser:myuser packages/apify-actor/package.json ./packages/apify-actor/package.json
RUN npm ci --omit=dev --no-audit --no-fund \
 && (npm ls --omit=dev --all || true) | tail -5
COPY --from=builder --chown=myuser:myuser /usr/src/app/packages/sumbercap/dist ./packages/sumbercap/dist
COPY --from=builder --chown=myuser:myuser /usr/src/app/packages/apify-actor/dist ./packages/apify-actor/dist
CMD ["node", "packages/apify-actor/dist/main.js"]
