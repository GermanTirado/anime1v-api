
FROM ghcr.io/puppeteer/puppeteer:24.43.1

ENV PUPPETEER_SKIP_DOWNLOAD=true
ENV NODE_ENV=production
ENV PORT=3100

WORKDIR /app

COPY --chown=pptruser:pptruser package*.json ./

RUN npm ci --omit=dev

COPY --chown=pptruser:pptruser . .

RUN mkdir -p /app/downloads

EXPOSE 3100

CMD ["npm", "start"]
