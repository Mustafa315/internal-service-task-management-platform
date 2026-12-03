FROM node:22-bookworm-slim
WORKDIR /app
COPY package*.json ./
RUN npm ci --omit=dev
COPY server.js v2server.js v2tasks-api.js ./
COPY public ./public
RUN mkdir -p /app/uploads /app/backups
ENV NODE_ENV=production
ENV PORT=3000
ENV DB=/app/helpdesk.db
EXPOSE 3000
CMD ["node", "server.js"]
