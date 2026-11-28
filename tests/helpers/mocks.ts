// Utilitários para os testes UNITÁRIOS: criam mocks de classes e objetos de exemplo.
// Só importamos TIPOS dos módulos (import type), então nada daqui carrega banco ou .env.
import type { Actor, Membership } from '../../src/modules/memberships/entities/Membership';
import type { Project } from '../../src/modules/projects/entities/Project';
import type { Task } from '../../src/modules/tasks/entities/Task';
import type { User } from '../../src/modules/users/entities/User';

// Transforma cada método de uma classe em um jest.Mock tipado.
// Assim o TypeScript sabe, por exemplo, que findById devolve Promise<User | null>.
export type MockOf<T> = {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  [K in keyof T]: T[K] extends (...args: any[]) => any ? jest.MockedFunction<T[K]> : T[K];
};

// Cria um objeto com um jest.fn() para cada método informado.
// Uso: const repo = createMock<UserRepository>(['findById', 'create']);
export function createMock<T extends object>(methods: ReadonlyArray<keyof T & string>): MockOf<T> {
  const mock: Record<string, jest.Mock> = {};
  for (const method of methods) {
    mock[method] = jest.fn();
  }
  return mock as unknown as MockOf<T>;
}

// ---------- Ids fixos (válidos como UUID, mas fictícios) ----------
export const IDS = {
  org: '11111111-1111-4111-8111-111111111111',
  user: '22222222-2222-4222-8222-222222222222',
  otherUser: '33333333-3333-4333-8333-333333333333',
  project: '44444444-4444-4444-8444-444444444444',
  otherProject: '66666666-6666-4666-8666-666666666666',
  task: '55555555-5555-4555-8555-555555555555',
};

const NOW = new Date('2026-01-01T00:00:00.000Z');

// ---------- Fábricas de objetos de exemplo ----------
// Cada uma devolve um objeto completo e válido; "overrides" altera só o que o teste precisa.

export function makeUser(overrides: Partial<User> = {}): User {
  return {
    id: IDS.user,
    name: 'Ana Souza',
    email: 'ana@example.com',
    passwordHash: 'hashed-password',
    isActive: true,
    createdAt: NOW,
    updatedAt: NOW,
    ...overrides,
  };
}

export function makeActor(overrides: Partial<Actor> = {}): Actor {
  return { userId: IDS.user, organizationId: IDS.org, role: 'OWNER', ...overrides };
}

export function makeMembership(overrides: Partial<Membership> = {}): Membership {
  return {
    id: '77777777-7777-4777-8777-777777777777',
    organizationId: IDS.org,
    userId: IDS.otherUser,
    role: 'MEMBER',
    createdAt: NOW,
    updatedAt: NOW,
    ...overrides,
  };
}

export function makeProject(overrides: Partial<Project> = {}): Project {
  return {
    id: IDS.project,
    organizationId: IDS.org,
    name: 'Site novo',
    description: null,
    status: 'ACTIVE',
    startDate: null,
    dueDate: null,
    createdBy: IDS.user,
    createdAt: NOW,
    updatedAt: NOW,
    ...overrides,
  };
}

export function makeTask(overrides: Partial<Task> = {}): Task {
  return {
    id: IDS.task,
    projectId: IDS.project,
    title: 'Desenhar a tela de login',
    description: null,
    status: 'TODO',
    priority: 'MEDIUM',
    assigneeId: null,
    createdBy: IDS.user,
    dueDate: null,
    completedAt: null,
    createdAt: NOW,
    updatedAt: NOW,
    ...overrides,
  };
}