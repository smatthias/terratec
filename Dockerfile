FROM node:22-bookworm-slim AS build
RUN apt-get update && apt-get install -y --no-install-recommends cmake g++ make python3 \
    && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY CMakeLists.txt index.html vite.config.mjs LICENSE README.md ./
COPY core ./core
COPY src ./src
COPY public ./public
COPY server ./server
COPY shared ./shared
COPY scripts ./scripts
COPY fixtures ./fixtures
COPY tools ./tools
COPY docs ./docs
RUN cmake -S . -B build -DCMAKE_BUILD_TYPE=Release \
    && cmake --build build --parallel 2 \
    && ctest --test-dir build --output-on-failure
RUN npm test && npm run build && npm run check:bundle

FROM node:22-bookworm-slim AS runtime
WORKDIR /app
ENV NODE_ENV=production PORT=3001 TERRATEC_HOST=0.0.0.0 \
    TERRATEC_DATA_DIR=/app/data TERRATEC_STATIC_DIR=/app/dist \
    TERRATEC_CORE=/app/build/terratec-core
COPY --from=build /app/server ./server
COPY --from=build /app/shared ./shared
COPY --from=build /app/dist ./dist
COPY --from=build /app/build/terratec-core ./build/terratec-core
COPY --from=build /app/LICENSE /app/README.md ./
RUN mkdir /app/data && chown node:node /app/data
USER node
VOLUME ["/app/data"]
EXPOSE 3001
HEALTHCHECK --interval=30s --timeout=6s --start-period=20s --retries=3 CMD ["node", "server/healthcheck.mjs"]
CMD ["node", "server/production.mjs"]
