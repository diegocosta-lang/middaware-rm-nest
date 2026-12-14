# Build
FROM node:24-alpine AS builder
WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci

COPY nest-cli.json tsconfig.json tsconfig.build.json ./
COPY src ./src
RUN npm run build && npm prune --omit=dev

# Runtime (Cloud Run)
FROM node:24-alpine
WORKDIR /app

# node:24-alpine já tem usuário/grupo node (uid/gid 1000)
COPY --from=builder --chown=node:node /app/package.json /app/package-lock.json ./
COPY --from=builder --chown=node:node /app/node_modules ./node_modules
COPY --from=builder --chown=node:node /app/dist ./dist

USER node

ENV PORT=8080
EXPOSE 8080

CMD ["node", "dist/main.js"]
