# syntax=docker/dockerfile:1

# ----- build stage -----
FROM node:24-alpine AS build
WORKDIR /app

COPY package.json ./
# No lockfile committed for the skeleton; install then build.
RUN npm install
COPY tsconfig.json ./
COPY src ./src
RUN npm run build

# Prune to production dependencies for the runtime image.
RUN npm prune --omit=dev

# ----- runtime stage -----
FROM node:24-alpine AS runtime
WORKDIR /app
ENV NODE_ENV=production \
    PORT=8084 \
    KAFKA_BROKERS=kafka:9092

COPY --from=build /app/package.json ./package.json
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist

# node:alpine ships a non-root "node" user (uid 1000).
USER node
EXPOSE 8084

CMD ["node", "dist/index.js"]
