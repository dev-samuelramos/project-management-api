// Roda ANTES de cada arquivo de teste (unitário ou de integração).
// NÃO importe nada de src/ aqui: os testes unitários precisam continuar funcionando sem banco.

// Garante o ambiente de teste. O config/env.ts usa isso para carregar o .env.test
process.env.NODE_ENV = 'test';

// Silencia console.log/info durante os testes para a saída ficar limpa.
// console.error continua visível (erros 500 do servidor aparecem aqui).
// Para ver tudo: TEST_VERBOSE=1 npx jest
if (!process.env.TEST_VERBOSE) {
  jest.spyOn(console, 'log').mockImplementation(() => undefined);
  jest.spyOn(console, 'info').mockImplementation(() => undefined);
}