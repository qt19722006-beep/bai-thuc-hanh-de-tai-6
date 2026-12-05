FROM node:22-alpine

WORKDIR /app

COPY package.json ./
COPY packages/shared/package.json ./packages/shared/
COPY services/sensor-simulator/package.json ./services/sensor-simulator/

RUN npm install --omit=dev --workspace=@iot/shared --workspace=@iot/sensor-simulator

COPY packages/shared ./packages/shared
COPY services/sensor-simulator ./services/sensor-simulator

CMD ["node", "services/sensor-simulator/src/index.js"]
