FROM node:22-alpine

WORKDIR /app

COPY package.json ./
COPY packages/shared/package.json ./packages/shared/
COPY services/sensor-api/package.json ./services/sensor-api/

RUN npm install --omit=dev --workspace=@iot/shared --workspace=@iot/sensor-api

COPY packages/shared ./packages/shared
COPY services/sensor-api ./services/sensor-api

EXPOSE 3001

CMD ["node", "services/sensor-api/src/index.js"]
