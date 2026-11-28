import { createApp } from './app';
import { checkDatabaseConnection, closeDatabase } from './config/database';
import { env } from './config/env';

async function bootstrap(): Promise<void> {
  // Falha cedo: se o banco não estiver acessível, não adianta subir a API
  await checkDatabaseConnection();
  console.log('✔ Conectado ao PostgreSQL');

  const app = createApp();

  const server = app.listen(env.PORT, () => {
    console.log(`🚀 API rodando em http://localhost:${env.PORT} (${env.NODE_ENV})`);
  });

  // ---------- Encerramento gracioso ----------
  // Ao receber SIGTERM (Docker parando) ou Ctrl+C, para de aceitar conexões novas,
  // deixa as requisições em andamento terminarem e só então fecha o pool do banco.
  let shuttingDown = false;

  const shutdown = (reason: string, exitCode = 0): void => {
    if (shuttingDown) return;
    shuttingDown = true;
    console.log(`\n${reason}: encerrando...`);

    // Plano B: se algo travar, força a saída após 10 segundos
    setTimeout(() => process.exit(1), 10_000).unref();

    server.close(async () => {
      await closeDatabase();
      process.exit(exitCode);
    });
    server.closeIdleConnections(); // derruba conexões keep-alive ociosas para o close concluir
  };

  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));

  // Erros que ninguém tratou: registra e encerra (o Docker reinicia por causa do restart policy)
  process.on('unhandledRejection', (reason) => {
    console.error('unhandledRejection:', reason);
    shutdown('unhandledRejection', 1);
  });
  process.on('uncaughtException', (error) => {
    console.error('uncaughtException:', error);
    shutdown('uncaughtException', 1);
  });
}

bootstrap().catch((error) => {
  console.error('❌ Falha ao iniciar a API:', error);
  process.exit(1);
});