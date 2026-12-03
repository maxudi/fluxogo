FROM node:20-alpine

WORKDIR /app

COPY package.json ./
RUN npm init -y && npm install express nodemailer --omit=dev

COPY server.js index.html ./
COPY assets/ ./assets/

EXPOSE 3000

CMD ["node", "server.js"]