FROM node:20-alpine

WORKDIR /app

COPY server.js ./
COPY index.html ./
COPY css ./css
COPY js ./js

ENV NODE_ENV=production
ENV HOST=0.0.0.0
ENV PORT=3458

EXPOSE 3458

USER node

CMD ["node", "server.js"]
