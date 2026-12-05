FROM node:22-alpine

WORKDIR /app

COPY package.json ./
COPY packages/shared/package.json ./packages/shared/
COPY services/monitor-worker/package.json ./services/monitor-worker/

RUN npm install --omit=dev --workspace=@iot/shared --workspace=@iot/monitor-worker

COPY packages/shared ./packages/shared
COPY services/monitor-worker ./services/monitor-worker

CMD ["node", "services/monitor-worker/src/index.js"]
