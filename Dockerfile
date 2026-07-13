FROM node:20-alpine

WORKDIR /app

COPY index/package*.json ./

RUN npm ci --only=production

COPY index/ .

EXPOSE 3000

CMD ["node", "server.js"]
