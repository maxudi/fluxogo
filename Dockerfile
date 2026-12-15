FROM node:20-alpine

WORKDIR /app

ENV TZ=America/Sao_Paulo
ENV DATA_DIR=/app/data

COPY package.json package-lock.json ./
RUN npm ci --omit=dev

COPY server.js index.html admin.html robots.txt sitemap.xml ./
COPY lib/ ./lib/
COPY assets/ ./assets/

RUN mkdir -p /app/data/uploads

VOLUME ["/app/data"]

EXPOSE 3000

CMD ["node", "server.js"]
