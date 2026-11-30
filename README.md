# Agenda Cultural CG

Agenda cultural de Campo Grande/MS com React, TypeScript, Vite, Tailwind e React Router. API em Express + TypeScript, persistência SQLite com Prisma 6 e autenticação com bcrypt/JWT em cookie HttpOnly.

## Requisitos

- Node.js 22 ou superior; validado neste ambiente com Node 24.18.0 e npm 11.16.0 no Windows.
- Use `npm.cmd` no PowerShell para evitar a restrição de execução do `npm.ps1`.
- O SQLite é um arquivo local: não exige MySQL, PostgreSQL ou Apache/XAMPP.

## Preparar o projeto

Na raiz:

```powershell
npm.cmd ci
npm.cmd --prefix server ci
Copy-Item server/.env.example server/.env
```

Não sobrescreva um `.env` existente. Edite `server/.env` antes de continuar:

```dotenv
DATABASE_URL="file:./dev.db"
JWT_SECRET=""
PORT=3333
FRONTEND_URL="http://localhost:5173"
SEED_PASSWORD=""
```

Preencha `JWT_SECRET` com um segredo aleatório de pelo menos 32 caracteres. Preencha `SEED_PASSWORD` com uma senha local de demonstração de 12 a 72 caracteres (máximo 72 bytes UTF-8). Nunca versione esse arquivo. Neste workspace o `.env` já foi criado com valores aleatórios; consulte-o localmente para obter a senha da demonstração.

```powershell
npm.cmd --prefix server run db:generate
npm.cmd --prefix server run db:migrate
npm.cmd --prefix server run db:seed
```

`db:migrate` cria o arquivo SQLite se necessário e aplica as migrações versionadas, sem truncar bancos existentes. Isso também evita a falha de criação de arquivo observada no Prisma 6 neste Windows. `file:./dev.db` é relativo a `server/prisma/`; o banco ficará em `server/prisma/dev.db`.

O seed cria categorias e estas contas, todas com a senha definida em `SEED_PASSWORD`:

| Perfil | E-mail |
| --- | --- |
| Administrador | admin@agendaculturalcg.com |
| Curador | curador@agendaculturalcg.com |
| Organizador | organizador@agendaculturalcg.com |

O seed preserva contas/categorias existentes e não redefine senhas. Não são criados eventos fictícios: cadastre um evento para demonstrar o fluxo. As antigas credenciais fixas da demonstração não são usadas.

Para trocar uma senha existente, defina temporariamente `ACCOUNT_EMAIL` e `ACCOUNT_PASSWORD` em `server/.env` e execute:

```powershell
npm.cmd --prefix server run account:password
```

A nova senha deve ter pelo menos 12 caracteres e no máximo 72 bytes. Remova `ACCOUNT_PASSWORD` depois do comando. Curadores também podem receber nova senha na edição feita pelo administrador. Sessões JWT já emitidas têm validade máxima de oito horas; reiniciar com outro `JWT_SECRET` invalida todas elas.

## Executar

Terminal 1, na raiz:

```powershell
npm.cmd --prefix server run dev
```

Terminal 2, na raiz:

```powershell
npm.cmd run dev
```

Acesse **http://localhost:5173**. A API escuta apenas em `127.0.0.1:3333`; o Vite encaminha `/api` para ela. Use `localhost` conforme `FRONTEND_URL` para manter a mesma origem. A porta do Vite é fixa; se estiver ocupada, ele informa o erro.

O React usa `/api` por padrão. `VITE_API_URL` permite configurar outro endereço em builds próprios. `API_PROXY_TARGET` configura o destino do proxy Vite e é usado pelos testes. Para produção, publique front-end e `/api` na mesma origem via proxy, configure HTTPS e `NODE_ENV=production` para o cookie Secure. O build React não inclui a API nem o banco.

## Funcionalidades e regras

- Visitante consulta apenas eventos aprovados e ainda não encerrados, incluindo detalhes por URL. Há busca, categoria e data; atalhos da home usam as categorias reais.
- Cadastro público cria somente organizadores. Senhas são armazenadas com bcrypt e nunca retornam nas respostas.
- Organizador envia eventos pendentes e acompanha seus próprios eventos. Pode corrigir apenas eventos próprios reprovados; o reenvio volta a `pending` e limpa a justificativa anterior.
- Curador ou administrador analisa somente pendências. Reprovação exige justificativa; duas decisões simultâneas não sobrescrevem uma análise concluída.
- Administrador cria/edita/ativa/desativa curadores e categorias, consulta indicadores reais e analisa eventos pelo painel administrativo.
- Datas, preço, campos obrigatórios, URLs HTTP/HTTPS das imagens e categoria ativa são validados no servidor.
- A sessão dura até oito horas, fica em cookie HttpOnly/SameSite=Strict e é verificada contra o usuário ativo no banco em cada requisição protegida.
- Contexts e páginas usam a API. Os arquivos de mock permanecem como referências históricas e não alimentam a aplicação; dados antigos de LocalStorage não são importados, modificados ou usados.
- URLs de imagens são mantidas. Upload binário, recuperação de senha por e-mail e hospedagem não fazem parte desta etapa.

As rotas React existentes foram preservadas. Foi acrescentada `/admin/eventos/:id` para análise pelo administrador. Formulários aguardam o servidor, bloqueiam envios enquanto salvam e mostram erros. A edição de eventos mantém o horário local em `datetime-local`.

## API

| Método e rota | Acesso |
| --- | --- |
| GET /api/health | Público; verifica banco |
| POST /api/auth/register | Público; cria organizador e inicia sessão |
| POST /api/auth/login | Público; inicia sessão |
| GET /api/auth/me | Autenticado |
| POST /api/auth/logout | Limpa cookie da sessão |
| GET /api/categories | Público; inclui estado de ativação |
| POST /api/categories | Admin |
| PATCH /api/categories/:id | Admin |
| GET /api/events | Público; aprovados não encerrados |
| GET /api/events/:id | Público; aplica a mesma visibilidade |
| GET /api/organizer/events | Organizador; somente próprios |
| POST /api/events | Organizador; autor e status definidos pelo servidor |
| PATCH /api/events/:id | Organizador dono; reprovados, formulário completo |
| GET /api/curation/events | Curador/admin; eventos internos |
| POST /api/events/:id/approve | Curador/admin; somente pendentes |
| POST /api/events/:id/reject | Curador/admin; corpo `{ "reason": "..." }` |
| GET /api/admin/curators | Admin |
| POST /api/admin/curators | Admin |
| PATCH /api/admin/curators/:id | Admin |
| GET /api/admin/dashboard | Admin; totais gerais e usuários ativos |

Criação/edição de eventos aceita os campos do formulário, sem `id`, `organizerId`, `status` ou timestamps. Erros usam `{ "message": "..." }`; respostas de autenticação usam `{ "user": { ... } }`, sem senha ou hash.

## Validar

```powershell
npm.cmd run build
npm.cmd --prefix server run build
npm.cmd --prefix server test
npm.cmd run test:e2e
```

A suíte da API aplica a migração em SQLite temporário e verifica autenticação, hash, validações, permissões, decisões concorrentes, visibilidade e persistência após reinício. Não altera o banco de demonstração.

A suíte Playwright inicia API em `3334` e React em `5174`, com banco temporário, senhas aleatórias e sessões separadas por perfil. No Windows usa o Edge instalado. Em outro ambiente, instale Chromium com `npm.cmd exec playwright -- install chromium`; `PLAYWRIGHT_CHANNEL` permite escolher outro canal. Apenas imagens externas são substituídas nos testes; formulários, API, autenticação e banco são reais. Portas 3334 e 5174 precisam estar livres.

Para iniciar a API compilada:

```powershell
npm.cmd --prefix server start
```

## Validação realizada e pendências

Validação em 30/11/2026:

- Dependências instaladas na raiz e em `server/`; Prisma Client 6.19.3 gerado.
- Migração e seed executados em SQLite local.
- Suíte da API: 13 testes aprovados (12 cenários e o teste principal), incluindo duas aprovações simultâneas e persistência após reinício.
- Edge headless: 2 testes aprovados, cobrindo cadastro → envio → reprovação → correção → aprovação → agenda/detalhes → logout e administração de categorias/curadores/dashboard.
- O horário de edição foi conferido no fuso `America/Cuiaba`.

Higiene do repositório: `node_modules/`, `dist/`, `*.tsbuildinfo` e as saídas geradas `vite.config.js`/`vite.config.d.ts` foram removidos apenas do índice do Git, em alteração separada. As cópias locais foram preservadas; fontes TypeScript e lockfiles continuam versionados. Em um clone novo, use os comandos de instalação/build acima para gerar dependências e artefatos.

Pendências conhecidas:

- `npm audit` ainda informa alertas no Vite 5/esbuild e nas dependências da CLI Prisma 6 (`@prisma/config`, `deepmerge-ts`, `effect`). As correções sugeridas exigem versões principais novas e devem ser tratadas em atualização própria. O alerta do Zod foi corrigido com Zod 4 e os testes foram repetidos.
- Hospedagem e revisão final com o responsável continuam pendentes. A integração na `main` foi autorizada pelo responsável após a validação dos builds, dos 13 testes da API e dos 2 testes no Edge.
