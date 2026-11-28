import cors from 'cors';
import express, { Express } from 'express';
import helmet from 'helmet';
import { corsOptions } from './config/cors';
import { checkDatabaseConnection } from './config/database';
import { env } from './config/env';
import { buildContainer, Container } from './container';
import { createRoutes } from './routes';
import { errorHandler } from './shared/errors/errorHandler';
import { notFound } from './shared/middlewares/notFound';
import { apiRateLimiter } from './shared/middlewares/rateLimiter';
import { requestId } from './shared/middlewares/requestId';

// Monta a aplicação Express SEM iniciar o servidor (o server.ts é quem dá o listen).
// Essa separação permite os testes usarem o app direto com o Supertest, sem abrir porta.
export function createApp(container: Container = buildContainer()): Express {
  const app = express();

  // Se a API ficar atrás de um proxy/load balancer (Nginx, Render, Railway...), descomente
  // e ajuste o número de proxies. Sem isso, req.ip e o rate limit enxergam o IP do proxy.
  // ATENÇÃO: um valor maior que o real permite que clientes forjem o próprio IP.
  // app.set('trust proxy', 1);

  // 1) Identificador da requisição: precisa ser o primeiro, pois logs e erros usam
  app.use(requestId);

  // 2) Log simples de cada requisição (desligado nos testes para não poluir a saída)
  if (env.NODE_ENV !== 'test') {
    app.use((req, res, next) => {
      const start = process.hrtime.bigint();
      res.on('finish', () => {
        const ms = Number(process.hrtime.bigint() - start) / 1_000_000;
        console.log(`[${req.requestId}] ${req.method} ${req.originalUrl} ${res.statusCode} ${ms.toFixed(1)}ms`);
      });
      next();
    });
  }

  // 3) Segurança: cabeçalhos HTTP protetores e CORS
  app.use(helmet());
  app.use(cors(corsOptions));

  // 4) Leitura do corpo JSON, com limite de tamanho
  app.use(express.json({ limit: '1mb' }));

  // 5) Health checks: ficam ANTES do rate limit para monitoramento não gastar a cota
  // Liveness: o processo está de pé?
  app.get('/health', (_req, res) => {
    res.json({ status: 'ok' });
  });

  // Readiness: o banco está respondendo?
  app.get('/health/ready', async (_req, res) => {
    try {
      await checkDatabaseConnection();
      res.json({ status: 'ready' });
    } catch {
      res.status(503).json({ status: 'unavailable' });
    }
  });

  // 6) Limite de requisições + rotas da API
  app.use('/api/v1', apiRateLimiter, createRoutes(container));

  // 7) Por último: rota inexistente (404) e tratamento central de erros
  app.use(notFound);
  app.use(errorHandler);

  return app;
}