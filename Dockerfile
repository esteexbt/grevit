# The online version: the app and its two Fiber nodes in one place. Records and wallets live in /data, which has to be storage that stays.
FROM node:22-slim
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY tools ./tools
RUN FIBER_DIR=/opt/fiber node tools/fiber.mjs --download && rm -f /opt/fiber/bin/*.tar.gz && /opt/fiber/bin/fnn --version
COPY package.json ./
COPY server ./server
COPY public ./public
ENV ON_SERVER=1 NODE_ENV=production PORT=8080 \
    DATA_FILE=/data/fiber.db FILMS_DIR=/tmp/films \
    FIBER_DIR=/data/nodes FIBER_LOGS=/tmp FIBER_BIN=/opt/fiber/bin/fnn FIBER_CONFIG=/opt/fiber/bin/config/testnet/config.yml \
    CAMPAIGN_NODE=http://127.0.0.1:8227 CLIPPER_NODE=http://127.0.0.1:8237 FIBER_CURRENCY=Fibt
EXPOSE 8080
CMD ["node", "tools/server.mjs"]
