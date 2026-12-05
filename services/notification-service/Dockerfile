FROM node:22-alpine

WORKDIR /app

COPY package.json ./
COPY packages/shared/package.json ./packages/shared/
COPY services/notification-service/package.json ./services/notification-service/

RUN npm install --omit=dev --workspace=@iot/shared --workspace=@iot/notification-service

COPY packages/shared ./packages/shared
COPY services/notification-service ./services/notification-service

EXPOSE 4001

CMD ["node", "services/notification-service/src/index.js"]
