# 또또 사진 저장소 — 홈어시스턴트 애드온 (의존성 없는 Node 서버)
ARG BUILD_FROM=node:22-alpine
FROM ${BUILD_FROM}
WORKDIR /app
COPY server.mjs backup.mjs options.mjs run.mjs ./
ENV NODE_ENV=production PORT=8787
EXPOSE 8787
CMD ["node", "run.mjs"]
