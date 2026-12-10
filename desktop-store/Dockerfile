# 또또 데스크탑 저장소 — 의존성 없는 Node 서버 하나
FROM node:22-alpine
WORKDIR /app
COPY server.mjs backup.mjs ./
ENV NODE_ENV=production PORT=8787 DATA_DIR=/data
EXPOSE 8787
VOLUME ["/data"]
HEALTHCHECK --interval=60s --timeout=5s CMD wget -qO- http://127.0.0.1:8787/health >/dev/null || exit 1
USER node
CMD ["node", "server.mjs"]
