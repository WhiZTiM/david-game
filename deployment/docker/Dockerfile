# The games with the phone remote, served on port 5190. From the repository's root:
#   docker build -f deployment/docker/Dockerfile -t david-game .
#   docker run -d --name david-game -p 5190:5190 --restart unless-stopped david-game
# See deployment/README.md.

FROM node:24-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --ignore-scripts --no-audit --no-fund
COPY . .
RUN npm run build && npm run build:server

# The server is one JavaScript file with its dependency inside: no npm needed here.
FROM node:24-alpine
WORKDIR /app
ENV NODE_ENV=production PORT=5190 HOST=0.0.0.0
COPY --from=build /app/dist ./dist
COPY --from=build /app/build/server/main.mjs ./server/main.mjs
USER node
EXPOSE 5190
HEALTHCHECK --interval=30s --timeout=3s CMD wget -qO- http://127.0.0.1:5190/health || exit 1
CMD ["node", "server/main.mjs"]
