FROM node:24-alpine AS build
WORKDIR /app
RUN corepack enable
COPY package.json pnpm-lock.yaml ./
RUN pnpm install --frozen-lockfile
COPY . .
ARG VITE_API_URL
ARG VITE_API_ORIGIN
ARG VITE_REVERB_APP_KEY
ARG VITE_REVERB_HOST
ARG VITE_REVERB_PORT=443
ARG VITE_REVERB_SCHEME=https
ARG VITE_SENTRY_DSN
ARG VITE_GRAFANA_URL
ARG VITE_ORDER_MAX_ITEMS=20
ARG VITE_ORDER_MAX_QUANTITY=10
ARG VITE_CURRENCY_DISPLAY=minor
RUN pnpm build && node --input-type=module -e "import fs from 'node:fs'; import z from 'node:zlib'; for (const f of fs.readdirSync('dist/assets')) if (/\.(js|css)$/.test(f)) {const p='dist/assets/'+f; fs.writeFileSync(p+'.br', z.brotliCompressSync(fs.readFileSync(p)));}"
FROM nginxinc/nginx-unprivileged:stable-alpine
COPY nginx.conf /etc/nginx/templates/default.conf.template
COPY --from=build /app/dist /usr/share/nginx/html
ENV API_ORIGIN=http://localhost:8000 WS_ORIGIN=ws://localhost:8000 SENTRY_ORIGIN=""
EXPOSE 8080
