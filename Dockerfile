FROM node:20-alpine

WORKDIR /app

RUN npm init -y && npm install express nodemailer --omit=dev

COPY server.js index.html robots.txt sitemap.xml ./
COPY assets/ ./assets/

EXPOSE 3000

CMD ["node", "server.js"]