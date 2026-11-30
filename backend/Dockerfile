FROM node:22-alpine

WORKDIR /app

COPY package*.json ./
RUN --mount=type=cache,id=teamroom-npm-cache,target=/root/.npm,sharing=locked npm ci \
    --no-update-notifier \
    --no-fund \
    --fetch-retries=5 \
    --fetch-retry-mintimeout=20000 \
    --fetch-retry-maxtimeout=120000 \
    --fetch-timeout=300000

ENV NPM_CONFIG_UPDATE_NOTIFIER=false

COPY . .

RUN mkdir -p src/generated/prisma \
    && DATABASE_URL="postgresql://dummy:dummy@localhost:5432/dummy" npx prisma generate

RUN npm run build

EXPOSE 3000

CMD ["sh", "-c", "npx prisma migrate deploy && npm run start && npm run seed"]
