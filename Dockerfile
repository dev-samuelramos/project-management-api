# =====================================================
# Estágio 1: instala TODAS as dependências (inclui dev)
# =====================================================
FROM node:24-slim AS deps
WORKDIR /app

# Copia só os arquivos de dependências para aproveitar o cache de camadas do Docker:
# se o package.json não mudou, esta etapa não roda de novo.
COPY package.json package-lock.json ./
RUN npm ci

# =====================================================
# Estágio 2: compila o TypeScript para JavaScript
# =====================================================
FROM node:24-slim AS build
WORKDIR /app

COPY --from=deps /app/node_modules ./node_modules
COPY package.json tsconfig.json tsconfig.build.json ./
COPY src ./src

# Gera a pasta dist/ usando a configuração de build (só src, sem testes)
RUN npx tsc -p tsconfig.build.json

# =====================================================
# Estágio 3: imagem final, só com o necessário para rodar
# =====================================================
FROM node:24-slim AS runtime
WORKDIR /app

ENV NODE_ENV=production

# Instala apenas as dependências de produção (imagem bem menor)
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force

# Copia só o código já compilado
COPY --from=build /app/dist ./dist

# Roda como usuário sem privilégios (o usuário "node" já vem na imagem)
USER node

EXPOSE 3000

# O Docker marca o container como "unhealthy" se /health parar de responder.
# A imagem slim não tem curl, então usamos o fetch nativo do Node.
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD node -e "fetch('http://localhost:3000/health').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"

# Executa o servidor compilado
CMD ["node", "dist/server.js"]