FROM node:22-slim AS build
WORKDIR /town
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build

# The server is one bundle with everything in it, so nothing else needs installing here.
FROM node:22-slim
WORKDIR /town
ENV NODE_ENV=production DATA_DIR=/data PORT=8787
COPY --from=build /town/dist ./dist
COPY --from=build /town/dist-server ./dist-server
COPY --from=build /town/package.json ./
EXPOSE 8787
CMD ["node", "dist-server/main.js"]
