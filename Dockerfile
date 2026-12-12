# The Launchpad contract: one container that serves HTTP on $PORT (8080).
# Node 24 runs TypeScript directly, so there's no build step.

FROM node:24-slim
WORKDIR /app
ENV NODE_ENV=production PORT=8080

COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force

COPY src ./src
COPY public ./public

# Practice Planning Center (https://github.com/Celebration-Dev-Connect/pco-practice-api)
COPY --from=ghcr.io/celebration-dev-connect/pco-practice-api:1 /pco /pco
COPY pco-data /pco/data

USER node
EXPOSE 8080
CMD ["/pco/with-pco", "node", "src/server.ts"]
