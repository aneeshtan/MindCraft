# Wordcraft: the game plus its multiplayer server in one image.
# Works as-is on Fly.io, Render, Railway or any host that builds a Dockerfile.
FROM node:22-alpine

WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci

COPY . .
RUN npm run build

ENV PORT=8787
EXPOSE 8787
CMD ["node", "server/index.js"]
