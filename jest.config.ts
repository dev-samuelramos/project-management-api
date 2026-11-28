import type { Config } from 'jest';

const config: Config = {
  // Usa ts-jest para entender TypeScript nos testes
  preset: 'ts-jest',
  testEnvironment: 'node',

  // Onde procurar testes e qual padrão de nome usar
  roots: ['<rootDir>/tests'],
  testMatch: ['**/*.spec.ts'],

  // Configuração do ts-jest, usando o tsconfig.json do projeto
  transform: {
    '^.+\\.ts$': ['ts-jest', { tsconfig: 'tsconfig.json' }],
  },

  // Roda antes de cada arquivo de teste (carrega .env.test, limpa mocks, etc.)
  setupFilesAfterEnv: ['<rootDir>/tests/setup.ts'],

  // Roda uma única vez ao final de todos os testes
  globalTeardown: '<rootDir>/tests/teardown.ts',

  // Limpa os mocks automaticamente entre os testes
  clearMocks: true,

  // Relatório de cobertura (npm test -- --coverage)
  collectCoverageFrom: [
    'src/**/*.ts',
    '!src/server.ts',      // só inicia o servidor
    '!src/**/*.d.ts',      // arquivos de tipos
    '!src/container/**',   // montagem de dependências
  ],
  coverageDirectory: 'coverage',

  // Testes de integração com banco podem demorar mais
  testTimeout: 15_000,
};

export default config;