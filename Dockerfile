FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production \
    PORT=3000 \
    REANIME_DATA_DIR=/data
COPY --from=build /app/build ./build
COPY --from=build /app/package.json ./package.json
COPY --from=build /app/data/catalog.json /app/data/search-catalog.json /app/data/home-order.json \
     /app/data/trending-order.json /app/data/top-anime.json /app/data/leaderboard.json \
     /app/data/shop.json /app/data/schedule.json /app/data/logos.json /app/data/requests.json \
     /app/data/w2g-rooms.json /app/data/w2g-page1.json /app/data/slug-aliases.json \
     /app/data/episodes.json ./data/
COPY --from=build /app/data/anime-detail.json.gz /app/data/anime-related.json.gz \
     /app/data/episodes-full.json.gz ./data/
RUN mkdir -p /data
VOLUME ["/data"]
EXPOSE 3000
CMD ["node", "build"]
