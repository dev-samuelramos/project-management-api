// Registro de auditoria como é lido do banco.
// Usamos "type" (e não "interface") para ser compatível com o genérico do pg.
export type AuditLog =  {
    id: string;
    organizationId: string | null;
    actorId: string | null;
    action: string;      // ex.: 'task.created'
    entityType: string;  // ex.: 'task'
    entityId: string | null;
    metadata: Record<string, unknown>;
    ipAddress: string | null;
    requestId: string | null;
    createdAt: Date;
};


// Dados necessários para gravar um novo registro
export type NewAuditLog = {
    organizationId?: string | null;
    actorId?: string | null;
    action: string;
    entityType: string;
    entityId?: string | null;
    metadata?: Record<string, unknown>;
    ipAddress?: string;
    requestId?: string;
};


// Quem executa a ação (o "Actor" dos módulos cumpre este formato)
export type AuditActor = {
    userId: string;
    organizationId: string;
    ipAddress?: string;
    requestId?: string;
};


// Contexto mínimo da requisição, para quando ainda não existe organização/papel
export type RequestContext = {
    ipAddress?: string;
    requestId?: string;
};