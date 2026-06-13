# ---------- build stage ----------
FROM node:24-alpine AS build
WORKDIR /app

# Install deps first for better layer caching
COPY package.json package-lock.json* ./
RUN npm install

# Build the app
COPY . .
RUN npm run build

# ---------- runtime stage ----------
FROM nginx:alpine AS runtime

# SPA + /api proxy config
COPY nginx.conf /etc/nginx/conf.d/default.conf
# Static build output
COPY --from=build /app/dist /usr/share/nginx/html

EXPOSE 80

# nginx:alpine already runs with a sane default; healthcheck hits the SPA root.
HEALTHCHECK --interval=30s --timeout=3s --retries=3 \
  CMD wget -qO- http://localhost:80/ >/dev/null 2>&1 || exit 1

CMD ["nginx", "-g", "daemon off;"]
