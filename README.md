# Project Management API

API REST multi-organização para gerenciamento de projetos, tarefas e comentários, feita com **Node.js 24**, **TypeScript 6**, **Express** e **PostgreSQL 18** (driver `pg`, sem ORM).

Cada pessoa pode participar de várias organizações, com um papel em cada uma (`OWNER`, `ADMIN`, `MEMBER` ou `VIEWER`). Os dados de uma organização são isolados das demais.

## Funcionalidades

- **Autenticação** com JWT de acesso (vida curta) e refresh token com **rotação** e detecção de reuso
- **Organizações e membros**, com hierarquia de papéis
- **Projetos** com status, datas e nome único por organização
- **Tarefas** com responsável, prioridade, prazo, máquina de estados, filtros, busca em texto completo (português) e ordenação
- **Comentários** com regras de autoria e moderação
- **Auditoria** de ações importantes (quem fez o quê, quando, de qual IP)
- Validação com **Zod**, erros padronizados com `code` estável e `requestId`
- Segurança: `helmet`, CORS por lista de origens, rate limit (mais rígido no login), `bcrypt`
- Migrations SQL versionadas, testes unitários e de integração, documentação OpenAPI

## Stack

| Camada | Tecnologia |
|---|---|
| Runtime | Node.js 24 (`.nvmrc`) |
| Linguagem | TypeScript 6 |
| HTTP | Express |
| Banco | PostgreSQL 18 + `pg` |
| Autenticação | JWT + refresh tokens + bcrypt |
| Validação | Zod |
| Testes | Jest + Supertest |
| Infra | Docker + Docker Compose |

## Pré-requisitos

- [Node.js 24](https://nodejs.org/) (ou `nvm`/`nvm-windows`)
- [Docker Desktop](https://www.docker.com/products/docker-desktop/)
- Git

## Começando

```bash
# 1) Instalar as dependências
nvm install && nvm use       # opcional: usa a versão do .nvmrc
npm install

# 2) Criar o arquivo de ambiente
cp .env.example .env         # no PowerShell: Copy-Item .env.example .env
```

Gere dois segredos diferentes para o JWT e cole no `.env` (`JWT_ACCESS_SECRET` e `JWT_REFRESH_SECRET`):

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

```bash
# 3) Subir o banco de dados
docker compose up -d db

# 4) Aplicar as migrations e (opcional) criar dados de exemplo
npm run migrate
npm run seed

# 5) Rodar a API em modo desenvolvimento
npm run dev
```

A API fica em `http://localhost:3000`. Teste com `http://localhost:3000/health/ready`.

## Variáveis de ambiente

| Variável | Descrição | Padrão |
|---|---|---|
| `NODE_ENV` | `development`, `test` ou `production` | `development` |
| `PORT` | Porta da API | `3000` |
| `DATABASE_URL` | String de conexão do PostgreSQL | obrigatória |
| `JWT_ACCESS_SECRET` | Segredo do access token (mín. 32 caracteres) | obrigatória |
| `JWT_REFRESH_SECRET` | Segredo do refresh token (mín. 32 caracteres, diferente do anterior) | obrigatória |
| `JWT_ACCESS_EXPIRES_IN` | Validade do access token | `15m` |
| `JWT_REFRESH_EXPIRES_IN` | Validade do refresh token | `7d` |
| `CORS_ORIGINS` | Origens permitidas, separadas por vírgula | vazio |
| `RATE_LIMIT_WINDOW_MS` | Janela do rate limit, em ms | `900000` |
| `RATE_LIMIT_MAX` | Máximo de requisições por IP na janela | `100` |

A aplicação valida tudo isso ao iniciar e não sobe se algo estiver errado. O `.env` e o `.env.test` **nunca** vão para o Git (só o `.env.example`).

## Scripts

| Comando | O que faz |
|---|---|
| `npm run dev` | Inicia a API com recarga automática |
| `npm run build` | Compila o TypeScript para `dist/` |
| `npm start` | Executa a versão compilada |
| `npm run migrate` | Aplica as migrations pendentes |
| `npm run rollback` | Desfaz a última migration (`-- --steps=3` desfaz as 3 últimas) |
| `npm run seed` | Cria dados de exemplo |
| `npm run seed:reset` | Apaga **todos** os dados e recria os de exemplo |
| `npm test` | Todos os testes (unitários + integração) |
| `npm run test:unit` | Só os testes unitários (não precisam de banco) |
| `npm run test:integration` | Só os de integração (precisam do banco de testes) |

## Dados de exemplo (seed)

O `npm run seed` cria a organização **Empresa Demo**, com 3 projetos, 8 tarefas e alguns comentários. A senha de todos os usuários é `senha12345`.

| Papel | E-mail |
|---|---|
| OWNER | `owner@example.com` |
| ADMIN | `admin@example.com` |
| MEMBER | `member@example.com` |
| VIEWER | `viewer@example.com` |

O seed se recusa a rodar com `NODE_ENV=production`.

## Exemplo de uso

```bash
BASE=http://localhost:3000/api/v1

# Login
curl -s -X POST $BASE/auth/login -H "Content-Type: application/json" \
  -d '{"email":"owner@example.com","password":"senha12345"}'

# Rotas protegidas: envie o accessToken recebido
curl -s $BASE/organizations -H "Authorization: Bearer <accessToken>"
```

Quando o access token expira (`TOKEN_EXPIRED`), renove com `POST /auth/refresh`. **Cada refresh token vale uma única vez**; reapresentar um token já usado derruba a sessão inteira.

## Endpoints

Todas as rotas ficam sob `/api/v1`. A documentação completa (parâmetros, schemas e exemplos de erro) está em [`docs/openapi.yaml`](docs/openapi.yaml).

| Recurso | Rotas |
|---|---|
| Auth | `POST /auth/register` · `login` · `refresh` · `logout` · `logout-all` |
| Usuário | `GET` e `PATCH /users/me` |
| Organizações | `GET` e `POST /organizations` · `GET`, `PATCH`, `DELETE /organizations/:orgId` |
| Membros | `GET` e `POST /organizations/:orgId/members` · `PATCH` e `DELETE …/members/:userId` |
| Projetos | `GET` e `POST …/projects` · `GET`, `PATCH`, `DELETE …/projects/:projectId` |
| Tarefas | `GET` e `POST …/projects/:projectId/tasks` · `GET`, `PATCH`, `DELETE …/tasks/:taskId` |
| Comentários | `GET` e `POST …/tasks/:taskId/comments` · `PATCH` e `DELETE …/comments/:commentId` |
| Saúde | `GET /health` · `GET /health/ready` (fora do prefixo `/api/v1`) |

Para ver a documentação no navegador:

```bash
npx @redocly/cli preview-docs docs/openapi.yaml
npx @redocly/cli lint docs/openapi.yaml
```

## Papéis e permissões

| Ação | OWNER | ADMIN | MEMBER | VIEWER |
|---|:-:|:-:|:-:|:-:|
| Ler projetos, tarefas e comentários | ✅ | ✅ | ✅ | ✅ |
| Criar, editar e apagar projetos | ✅ | ✅ | ❌ | ❌ |
| Criar e editar tarefas | ✅ | ✅ | ✅ | ❌ |
| Apagar tarefas | ✅ | ✅ | só as que criou | ❌ |
| Comentar | ✅ | ✅ | ✅ | ❌ |
| Editar comentário | só o autor | só o autor | só o autor | ❌ |
| Apagar comentário | ✅ | ✅ | só o próprio | ❌ |
| Gerenciar membros | ✅ | ✅ | ❌ | ❌ |
| Apagar a organização | ✅ | ❌ | ❌ | ❌ |

Quem não é membro de uma organização recebe `404` (e não `403`), para não revelar que ela existe.

## Testes

Os **testes unitários** (services com mocks) não usam banco:

```bash
npm run test:unit
```

Os **testes de integração** sobem o app inteiro e usam um banco **separado**. Preparação, uma única vez:

```bash
docker compose up -d db
docker exec -it project-management-db psql -U project_management -c "CREATE DATABASE project_management_test;"
npm run migrate:test
```

Depois, `npm run test:integration` (ou `npm test` para tudo).

Os testes de integração **apagam todos os dados** do banco. Por segurança, só rodam se o nome do banco no `.env.test` terminar em `_test`. Eles rodam em série (`--runInBand`) porque compartilham o mesmo banco.

No Windows, os scripts usam `cross-env` para definir o `NODE_ENV`.

## Docker

Para subir banco **e** API em containers:

```bash
docker compose up -d --build
docker compose logs -f api
```

- A API fica em `http://localhost:${PORT:-3000}`. Dentro do container ela sempre usa a porta 3000.
- A imagem é multi-stage, roda com usuário sem privilégios e tem `HEALTHCHECK` em `/health`.
- A imagem **não** inclui as migrations. Rode `npm run migrate` da sua máquina (o banco expõe a porta 5432).
- O `.env` não entra na imagem; o Compose injeta as variáveis em tempo de execução.

Para apagar os containers e os dados do banco: `docker compose down -v`.

## Estrutura do projeto

```
├── src/
│   ├── config/            # env (validado com Zod), banco, JWT, CORS
│   ├── modules/           # auth, users, organizations, memberships,
│   │   └── <módulo>/      # projects, tasks, comments, audit
│   │       ├── controllers/   # HTTP ↔ service
│   │       ├── services/      # regras de negócio
│   │       ├── repositories/  # SQL
│   │       ├── entities/      # tipos
│   │       ├── schemas/       # validação (Zod)
│   │       └── *.routes.ts
│   ├── shared/            # erros, middlewares, utils, transações, tipos
│   ├── container/         # injeção de dependência (composition root)
│   ├── routes/            # junta os routers em /api/v1
│   ├── app.ts             # monta o Express (sem listen)
│   └── server.ts          # inicia o servidor e o encerramento gracioso
├── migrations/            # SQL versionado (-- migrate:up / -- migrate:down)
├── scripts/               # migrate, rollback, seed
├── tests/                 # unit/, integration/, factories/, helpers/
├── docs/openapi.yaml      # contrato da API
├── Dockerfile
├── docker-compose.yml
└── redocly.yaml           # configuração do lint da documentação
```

### Arquitetura

- **Camadas:** controller → service → repository. O controller só traduz HTTP; as regras ficam no service; o SQL, no repository.
- **Injeção de dependência:** as classes recebem suas dependências no construtor, e a pasta `container/` é o único lugar que as conecta. Por isso os services são testados com mocks.
- **SQL parametrizado** (`$1`, `$2`…) em todas as consultas, sem concatenar texto de usuário.
- **Transações** (`withTransaction`) onde há mais de uma escrita que precisa ser atômica, como criar a organização e o OWNER, ou rotacionar o refresh token.
- **Erros** lançados como `AppError` nos services e convertidos pelo `errorHandler` em um formato único: `{ error: { code, message, details?, requestId } }`.

## Segurança

- Senhas com **bcrypt**; refresh tokens salvos apenas como **hash SHA-256**
- Mensagem idêntica para "e-mail inexistente" e "senha errada" no login
- **Rotação de refresh token** com detecção de reuso (revoga a cadeia inteira)
- Segredos do JWT validados no início (mínimo de 32 caracteres)
- `helmet`, CORS restrito, limite de 1 MB no corpo e rate limit por IP (10 tentativas / 15 min no login e no cadastro)
- Isolamento por organização verificado em toda consulta de projetos, tarefas e comentários
- Se a API ficar atrás de um proxy ou load balancer, ative `trust proxy` em `src/app.ts`; sem isso, o rate limit enxerga o IP do proxy

## Solução de problemas

| Sintoma | Causa provável |
|---|---|
| `Variáveis de ambiente inválidas` | `.env` ausente, ou segredos JWT com menos de 32 caracteres |
| `ECONNREFUSED` ao iniciar | Banco parado: `docker compose up -d db` |
| `autenticação do tipo senha falhou` | O volume do Postgres foi criado com outras credenciais (`docker compose down -v` e suba de novo), ou há outro PostgreSQL ocupando a porta 5432 |
| `function uuidv7() does not exist` | O banco não é PostgreSQL 18 |
| `relation "users" does not exist` | Faltou `npm run migrate` (ou foi no banco errado) |
| Os testes de integração se recusam a rodar | O banco do `.env.test` não termina em `_test` |
| `NODE_ENV=test` não funciona no PowerShell | Use os scripts do `package.json`, que já usam `cross-env` |

## Licença

Distribuído sob a licença **MIT**. Veja o arquivo [`LICENSE`](LICENSE).