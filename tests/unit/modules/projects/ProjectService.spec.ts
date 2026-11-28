import { AuditService } from '../../../../src/modules/audit/services/AuditService';
import { ProjectRepository } from '../../../../src/modules/projects/repositories/ProjectRepository';
import { ProjectService } from '../../../../src/modules/projects/services/ProjectService';
import { ErrorCodes } from '../../../../src/shared/errors/ErrorCodes';
import { createMock, IDS, makeActor, makeProject, MockOf } from '../../../helpers/mocks';

describe('ProjectService', () => {
  let projectRepository: MockOf<ProjectRepository>;
  let auditService: MockOf<AuditService>;
  let service: ProjectService;

  const actor = makeActor();

  beforeEach(() => {
    projectRepository = createMock<ProjectRepository>(['findById', 'findByName', 'list', 'create', 'update', 'delete']);
    auditService = createMock<AuditService>(['record', 'log', 'list']);
    auditService.log.mockResolvedValue(undefined);

    service = new ProjectService(
      projectRepository as unknown as ProjectRepository,
      auditService as unknown as AuditService,
    );
  });

  // -------------------------------------------------------------------- list
  describe('list', () => {
    it('repassa organização, filtros e paginação ao repositório', async () => {
      const pagination = { page: 2, limit: 10, offset: 10 };
      const page = { items: [makeProject()], total: 11 };
      projectRepository.list.mockResolvedValue(page);

      const result = await service.list(actor, { status: 'ACTIVE' }, pagination);

      expect(projectRepository.list).toHaveBeenCalledWith(IDS.org, { status: 'ACTIVE' }, pagination);
      expect(result).toBe(page);
    });
  });

  // --------------------------------------------------------------------- get
  describe('get', () => {
    it('devolve o projeto da organização', async () => {
      projectRepository.findById.mockResolvedValue(makeProject());

      await expect(service.get(actor, IDS.project)).resolves.toMatchObject({ id: IDS.project });
      expect(projectRepository.findById).toHaveBeenCalledWith(IDS.org, IDS.project);
    });

    it('lança 404 quando não encontra', async () => {
      projectRepository.findById.mockResolvedValue(null);

      await expect(service.get(actor, IDS.project)).rejects.toMatchObject({ statusCode: 404 });
    });
  });

  // ------------------------------------------------------------------ create
  describe('create', () => {
    it('cria com status ACTIVE por padrão, registra o autor e audita', async () => {
      const project = makeProject();
      projectRepository.findByName.mockResolvedValue(null);
      projectRepository.create.mockResolvedValue(project);

      const result = await service.create(actor, { name: 'Site novo' });

      expect(projectRepository.create).toHaveBeenCalledWith({
        organizationId: IDS.org,
        name: 'Site novo',
        description: null,
        status: 'ACTIVE',
        startDate: null,
        dueDate: null,
        createdBy: IDS.user,
      });
      expect(result).toBe(project);
      expect(auditService.log).toHaveBeenCalledWith(actor, 'project.created', 'project', project.id, {
        name: project.name,
      });
    });

    it('respeita o status e as datas informados', async () => {
      projectRepository.findByName.mockResolvedValue(null);
      projectRepository.create.mockResolvedValue(makeProject());

      await service.create(actor, {
        name: 'Site novo',
        status: 'PLANNING',
        startDate: '2026-12-01',
        dueDate: '2027-03-01',
      });

      expect(projectRepository.create).toHaveBeenCalledWith(
        expect.objectContaining({ status: 'PLANNING', startDate: '2026-12-01', dueDate: '2027-03-01' }),
      );
    });

    it('recusa nome já usado na organização (409)', async () => {
      projectRepository.findByName.mockResolvedValue(makeProject());

      await expect(service.create(actor, { name: 'Site novo' })).rejects.toMatchObject({ statusCode: 409 });
      expect(projectRepository.create).not.toHaveBeenCalled();
      expect(auditService.log).not.toHaveBeenCalled();
    });

    it('recusa entrega anterior ao início (400) antes de tocar no banco', async () => {
      await expect(
        service.create(actor, { name: 'Site novo', startDate: '2026-12-10', dueDate: '2026-12-01' }),
      ).rejects.toMatchObject({
        statusCode: 400,
        code: ErrorCodes.VALIDATION_ERROR,
        details: [{ field: 'body.dueDate' }],
      });

      expect(projectRepository.findByName).not.toHaveBeenCalled();
      expect(projectRepository.create).not.toHaveBeenCalled();
    });
  });

  // ------------------------------------------------------------------ update
  describe('update', () => {
    // Projeto atual: início em dez/2026, entrega em mar/2027
    const current = makeProject({ name: 'Antigo', startDate: '2026-12-01', dueDate: '2027-03-01' });

    beforeEach(() => {
      projectRepository.findById.mockResolvedValue(current);
    });

    it('atualiza e audita os campos alterados', async () => {
      const updated = makeProject({ name: 'Novo nome' });
      projectRepository.findByName.mockResolvedValue(null);
      projectRepository.update.mockResolvedValue(updated);

      const result = await service.update(actor, IDS.project, { name: 'Novo nome', status: 'ON_HOLD' });

      expect(projectRepository.update).toHaveBeenCalledWith(IDS.org, IDS.project, {
        name: 'Novo nome',
        status: 'ON_HOLD',
      });
      expect(result).toBe(updated);
      expect(auditService.log).toHaveBeenCalledWith(actor, 'project.updated', 'project', updated.id, {
        fields: ['name', 'status'],
      });
    });

    it('lança 404 quando o projeto não existe', async () => {
      projectRepository.findById.mockResolvedValue(null);

      await expect(service.update(actor, IDS.project, { name: 'X1' })).rejects.toMatchObject({ statusCode: 404 });
      expect(projectRepository.update).not.toHaveBeenCalled();
    });

    it('recusa renomear para um nome que outro projeto já usa (409)', async () => {
      projectRepository.findByName.mockResolvedValue(makeProject({ id: IDS.otherProject, name: 'Ocupado' }));

      await expect(service.update(actor, IDS.project, { name: 'Ocupado' })).rejects.toMatchObject({
        statusCode: 409,
      });
      expect(projectRepository.update).not.toHaveBeenCalled();
    });

    it('não consulta duplicidade quando o nome não mudou', async () => {
      projectRepository.update.mockResolvedValue(current);

      await service.update(actor, IDS.project, { name: 'Antigo', description: 'Nova descrição' });

      expect(projectRepository.findByName).not.toHaveBeenCalled();
    });

    it('confere as datas já mescladas com as do projeto atual', async () => {
      // Só a entrega foi enviada, mas ela cai ANTES do início que já existe (2026-12-01)
      await expect(service.update(actor, IDS.project, { dueDate: '2026-11-01' })).rejects.toMatchObject({
        statusCode: 400,
        code: ErrorCodes.VALIDATION_ERROR,
      });
      expect(projectRepository.update).not.toHaveBeenCalled();
    });

    it('permite limpar a data de entrega com null', async () => {
      projectRepository.update.mockResolvedValue(makeProject({ dueDate: null }));

      await expect(service.update(actor, IDS.project, { dueDate: null })).resolves.toBeDefined();
      expect(projectRepository.update).toHaveBeenCalledWith(IDS.org, IDS.project, { dueDate: null });
    });
  });

  // ------------------------------------------------------------------ remove
  describe('remove', () => {
    it('apaga o projeto e audita com o nome', async () => {
      const project = makeProject();
      projectRepository.findById.mockResolvedValue(project);
      projectRepository.delete.mockResolvedValue(true);

      await service.remove(actor, IDS.project);

      expect(projectRepository.delete).toHaveBeenCalledWith(IDS.org, IDS.project);
      expect(auditService.log).toHaveBeenCalledWith(actor, 'project.deleted', 'project', project.id, {
        name: project.name,
      });
    });

    it('lança 404 sem apagar nada quando o projeto não existe', async () => {
      projectRepository.findById.mockResolvedValue(null);

      await expect(service.remove(actor, IDS.project)).rejects.toMatchObject({ statusCode: 404 });
      expect(projectRepository.delete).not.toHaveBeenCalled();
    });
  });
});