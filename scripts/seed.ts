import { closeDatabase } from '../src/config/database';
import { env } from '../src/config/env';
import { CommentRepository } from '../src/modules/comments/repositories/CommentRepository';
import { MembershipRepository } from '../src/modules/memberships/repositories/MembershipRepository';
import { OrganizationRepository } from '../src/modules/organizations/repositories/OrganizationRepository';
import { ProjectRepository } from '../src/modules/projects/repositories/ProjectRepository';
import { TaskPriority, TaskStatus } from '../src/modules/tasks/entities/Task';
import { TaskRepository } from '../src/modules/tasks/repositories/TaskRepository';
import { UserRepository } from '../src/modules/users/repositories/UserRepository';
import { query } from '../src/shared/database/query';
import { MembershipRole } from '../src/shared/interfaces';
import { hashPassword } from '../src/shared/utils/hashPassword';

// Todos os usuários de demonstração usam a mesma senha
const PASSWORD = 'senha12345';

// Tabelas esvaziadas pelo --reset (a ordem não importa por causa do CASCADE)
const TABLES = [
  'audit_logs',
  'comments',
  'tasks',
  'projects',
  'memberships',
  'refresh_tokens',
  'organizations',
  'users',
];

const userRepository = new UserRepository();
const organizationRepository = new OrganizationRepository();
const membershipRepository = new MembershipRepository();
const projectRepository = new ProjectRepository();
const taskRepository = new TaskRepository();
const commentRepository = new CommentRepository();

// Data daqui a N dias (negativo = no passado), em ISO 8601
function inDays(days: number): string {
  return new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString();
}

// Esvazia todas as tabelas de negócio
async function reset(): Promise<void> {
  await query(`TRUNCATE TABLE ${TABLES.join(', ')} RESTART IDENTITY CASCADE`);
  console.log('🧹 Tabelas esvaziadas.');
}

async function seed(): Promise<void> {
  // Evita rodar duas vezes por engano (os e-mails são únicos)
  if (await userRepository.findByEmail('owner@example.com')) {
    console.log('ℹ️  Os dados de exemplo já existem. Use "npm run seed:reset" para recriar do zero.');
    return;
  }

  // O hash é calculado uma única vez e reaproveitado pelos 4 usuários
  const passwordHash = await hashPassword(PASSWORD);

  // ---------- Usuários (um para cada papel) ----------
  const owner = await userRepository.create({ name: 'Olívia Owner', email: 'owner@example.com', passwordHash });
  const admin = await userRepository.create({ name: 'Adriano Admin', email: 'admin@example.com', passwordHash });
  const member = await userRepository.create({ name: 'Marina Member', email: 'member@example.com', passwordHash });
  const viewer = await userRepository.create({ name: 'Vítor Viewer', email: 'viewer@example.com', passwordHash });

  // ---------- Organização e papéis ----------
  const organization = await organizationRepository.create({
    name: 'Empresa Demo',
    slug: 'empresa-demo',
    ownerId: owner.id,
  });

  const team: Array<[string, MembershipRole]> = [
    [owner.id, 'OWNER'],
    [admin.id, 'ADMIN'],
    [member.id, 'MEMBER'],
    [viewer.id, 'VIEWER'],
  ];
  for (const [userId, role] of team) {
    await membershipRepository.create({ organizationId: organization.id, userId, role });
  }

  // ---------- Projetos ----------
  const site = await projectRepository.create({
    organizationId: organization.id,
    name: 'Site institucional',
    description: 'Redesign completo do site da empresa.',
    status: 'ACTIVE',
    startDate: '2026-11-01',
    dueDate: '2027-02-28',
    createdBy: owner.id,
  });

  const app = await projectRepository.create({
    organizationId: organization.id,
    name: 'App mobile',
    description: 'Primeira versão do aplicativo para clientes.',
    status: 'PLANNING',
    startDate: '2027-01-10',
    dueDate: null,
    createdBy: admin.id,
  });

  await projectRepository.create({
    organizationId: organization.id,
    name: 'Campanha de fim de ano',
    description: 'Projeto antigo, mantido só para consulta.',
    status: 'ARCHIVED',
    startDate: '2026-09-01',
    dueDate: '2026-12-15',
    createdBy: owner.id,
  });

  // ---------- Tarefas ----------
  // O INSERT sempre cria como TODO; quando o status é outro, ajustamos em seguida
  // (e preenchemos completedAt nas concluídas, como faz o TaskService).
  async function createTask(data: {
    projectId: string;
    title: string;
    description?: string;
    priority: TaskPriority;
    status?: TaskStatus;
    assigneeId?: string;
    dueInDays?: number;
    createdBy: string;
  }) {
    const task = await taskRepository.create({
      projectId: data.projectId,
      title: data.title,
      description: data.description ?? null,
      priority: data.priority,
      assigneeId: data.assigneeId ?? null,
      dueDate: data.dueInDays === undefined ? null : inDays(data.dueInDays),
      createdBy: data.createdBy,
    });

    if (!data.status || data.status === 'TODO') return task;

    const updated = await taskRepository.update(data.projectId, task.id, {
      status: data.status,
      completedAt: data.status === 'DONE' ? new Date() : null,
    });
    return updated ?? task;
  }

  const wireframes = await createTask({
    projectId: site.id,
    title: 'Criar wireframes das páginas principais',
    description: 'Home, Sobre, Serviços e Contato.',
    priority: 'HIGH',
    status: 'DONE',
    assigneeId: member.id,
    dueInDays: -10,
    createdBy: admin.id,
  });

  const login = await createTask({
    projectId: site.id,
    title: 'Desenhar a tela de login',
    description: 'Seguir o guia de estilo novo. Incluir o estado de erro.',
    priority: 'URGENT',
    status: 'IN_PROGRESS',
    assigneeId: member.id,
    dueInDays: 3,
    createdBy: admin.id,
  });

  await createTask({
    projectId: site.id,
    title: 'Revisar textos da página Sobre',
    priority: 'MEDIUM',
    status: 'IN_REVIEW',
    assigneeId: admin.id,
    dueInDays: 5,
    createdBy: owner.id,
  });

  await createTask({
    projectId: site.id,
    title: 'Configurar o formulário de contato',
    description: 'Enviar para o e-mail do comercial e validar os campos.',
    priority: 'MEDIUM',
    assigneeId: member.id,
    dueInDays: 12,
    createdBy: admin.id,
  });

  await createTask({
    projectId: site.id,
    title: 'Publicar o site em produção',
    priority: 'HIGH',
    dueInDays: 40,
    createdBy: owner.id,
  });

  await createTask({
    projectId: app.id,
    title: 'Levantar requisitos com o time comercial',
    priority: 'HIGH',
    status: 'IN_PROGRESS',
    assigneeId: admin.id,
    dueInDays: 7,
    createdBy: owner.id,
  });

  await createTask({
    projectId: app.id,
    title: 'Definir a stack do aplicativo',
    priority: 'LOW',
    createdBy: admin.id,
  });

  await createTask({
    projectId: app.id,
    title: 'Pesquisar concorrentes',
    priority: 'LOW',
    status: 'CANCELED',
    createdBy: owner.id,
  });

  // ---------- Comentários ----------
  await commentRepository.create({
    taskId: login.id,
    authorId: member.id,
    content: 'Primeira versão no Figma. Falta só o estado de erro.',
  });
  await commentRepository.create({
    taskId: login.id,
    authorId: admin.id,
    content: 'Ficou ótimo! Pode seguir para o estado de erro e depois me avisa.',
  });
  await commentRepository.create({
    taskId: wireframes.id,
    authorId: owner.id,
    content: 'Aprovado. Obrigada!',
  });

  // ---------- Resumo ----------
  console.log('\n Dados de exemplo criados.\n');
  console.log(`   Organização: ${organization.name}`);
  console.log(`   orgId:       ${organization.id}\n`);
  console.log(`   Senha de todos os usuários: ${PASSWORD}\n`);
  console.log('   Papel   | E-mail');
  console.log('   --------|--------------------');
  console.log('   OWNER   | owner@example.com');
  console.log('   ADMIN   | admin@example.com');
  console.log('   MEMBER  | member@example.com');
  console.log('   VIEWER  | viewer@example.com\n');
}

async function main(): Promise<void> {
  try {
    // Trava de segurança: nunca roda em produção
    if (env.NODE_ENV === 'production') {
      throw new Error('O seed não pode rodar com NODE_ENV=production.');
    }

    if (process.argv.includes('--reset')) await reset();
    await seed();
  } catch (error) {
    console.error('x', (error as Error).message);
    process.exitCode = 1;
  } finally {
    await closeDatabase(); // sem isso o processo ficaria preso com o pool aberto
  }
}

void main();