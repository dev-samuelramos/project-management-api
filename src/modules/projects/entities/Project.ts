// Valores permitidos para o status (espelha o CHECK da tabela projects)
export const PROJECT_STATUSES = ['PLANNING', 'ACTIVE', 'ON_HOLD', 'COMPLETED', 'ARCHIVED'] as const;
export type ProjectStatus = (typeof PROJECT_STATUSES)[number];

export type Project = {
  id: string;
  organizationId: string;
  name: string;
  description: string | null;
  status: ProjectStatus;
  startDate: string | null; // "AAAA-MM-DD" (o SQL converte, evitando problema de fuso do tipo Date)
  dueDate: string | null;   // "AAAA-MM-DD"
  createdBy: string | null;
  createdAt: Date;
  updatedAt: Date;
};

// Filtros aceitos na listagem
export type ProjectFilters = {
  status?: ProjectStatus;
  search?: string; // busca por parte do nome
};