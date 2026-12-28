FROM node:22-alpine
WORKDIR /app
COPY package.json ./
RUN npm install --omit=dev --no-audit --no-fund
COPY affiliations.js counterparty.js mobile-push.js rules.js routes.js payments.js paperwork.js paperwork-http.js tasks.js messenger.js meetings.js meeting-call.js server.js portal.html object-map.html knowledge.js contract-pdf.js dashboard-pdf.js ./
RUN install -d -m 0700 -o node -g node /app/knowledge && touch /app/knowledge/.keep
USER node
EXPOSE 8097
CMD ["node", "server.js"]
