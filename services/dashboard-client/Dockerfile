FROM node:22-alpine

WORKDIR /app

COPY package.json ./
COPY packages/shared/package.json ./packages/shared/
COPY services/dashboard-client/package.json ./services/dashboard-client/

RUN npm install --omit=dev --workspace=@iot/shared --workspace=@iot/dashboard-client

COPY packages/shared ./packages/shared
COPY services/dashboard-client ./services/dashboard-client

EXPOSE 3000

CMD ["node", "services/dashboard-client/src/index.js"]
