# Stage 1: build React
FROM node:22-alpine AS build

WORKDIR /app

COPY frontend/package.json frontend/package-lock.json ./
RUN --mount=type=cache,id=teamroom-npm-cache,target=/root/.npm,sharing=locked npm ci \
    --no-update-notifier \
    --no-fund \
    --fetch-retries=5 \
    --fetch-retry-mintimeout=20000 \
    --fetch-retry-maxtimeout=120000 \
    --fetch-timeout=300000

ENV NPM_CONFIG_UPDATE_NOTIFIER=false

COPY frontend/ .
RUN npm run build

# Stage 2: run Nginx
FROM nginx:1.27-alpine

RUN apk add --no-cache openssl

COPY nginx/nginx.conf /etc/nginx/conf.d/default.conf
COPY nginx/generate-certificate.sh /docker-entrypoint.d/10-generate-teamroom-cert.sh
RUN chmod +x /docker-entrypoint.d/10-generate-teamroom-cert.sh
COPY --from=build /app/dist /usr/share/nginx/html

EXPOSE 80 443

ENTRYPOINT ["/docker-entrypoint.sh"]

CMD ["nginx", "-g", "daemon off;"]
