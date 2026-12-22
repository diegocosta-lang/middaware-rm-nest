# middleware-aso-rm

Middleware NestJS para integração com TOTVS RM (proxy + ASO).

Migração do `totvs-middleware-go`, **sem banco de dados**. Autenticação dos consumidores só por **API_KEY fixa**.

## Características

- Proxy reverso para o RM (Basic Auth com `RM_BASE_*` só no servidor)
- Autenticação por `API_KEY` fixa (header `X-API-Key` ou `Authorization: Bearer`)
- Rate limit (120 req/min), Helmet, body máx. 2MB, proxy com allowlist
- Sem SQL Server / sem log de requests em banco
- ASO: `POST /middleware-aso-rm/middleware-api/aso/consultas-exames`
- Health: `GET /middleware-aso-rm/health`

## Setup (local com Node)

```bash
cp .env.example .env
# confira RM_BASE_URL, RM_BASE_USER, RM_BASE_PASS, API_KEY

npm install
npm run start:dev
```

Servidor local (dev): `http://localhost:8080/middleware-aso-rm` (ou a `PORT` do `.env`)

Todas as rotas usam o prefixo global `/middleware-aso-rm` (ex.: `http://localhost:8080/middleware-aso-rm/health`).

## Swagger opcional

Para habilitar a documentação pública, defina `SWAGGER_ENABLED=true` no ambiente
ou no `.env` e reinicie a aplicação. Acesse [Swagger UI](http://localhost:8080/middleware-aso-rm/docs).
Com a variável ausente ou `false`, a interface retorna 404 após reiniciar.
As rotas de exportação JSON e YAML permanecem desativadas em ambos os casos.
As operações protegidas continuam exigindo a chave em **Authorize**.
Mantenha `dry_run=true` para simular o ASO. A query tem prioridade sobre o corpo.

## Docker / Cloud Run

As dependências são instaladas **dentro do build da imagem** (`npm ci`). No Cloud Run não rode `npm install` no container — só envie as variáveis de ambiente (Secret Manager recomendado).

```bash
# build local
docker build -t middleware-aso-rm .

# testar local (mesmas envs do Cloud Run)
docker run --rm -p 8080:8080 \
  -e PORT=8080 \
  -e API_KEY=<API_KEY> \
  -e RM_BASE_URL=http://<IP_RM>:<PORTA_RM> \
  -e RM_BASE_USER=service_middleware \
  -e RM_BASE_PASS=<RM_BASE_PASS> \
  middleware-aso-rm
```

Cloud Run: defina `API_KEY`, `RM_BASE_URL`, `RM_BASE_USER`, `RM_BASE_PASS` (e `PORT` é injetado automaticamente).

## ASO

```bash
curl -X POST "http://localhost:8080/middleware-aso-rm/middleware-api/aso/consultas-exames?coligada=1&dry_run=true" \
  -H "X-API-Key: <API_KEY>" \
  -H "Content-Type: application/json" \
  -d '[{"codpessoa":53276,"chapa":"MATRICULA_PFUNC","consulta":{...},"exames":[...]}]'
```

`chapa` (opcional no schema, recomendada para eSocial) grava `VCONSULTASPRONT.CHAPA` — campo **Funcionário** na tela. Deve existir em `PFUNC` da mesma coligada.

## Proxy

Só prefixos allowlist, após `/middleware-aso-rm` (padrão: `/wsDataServer`, `/wsProcess`, `/TOTVSBusinessConnect`):

```bash
curl "http://localhost:8080/middleware-aso-rm/wsDataServer/IwsDataServer?wsdl" \
  -H "X-API-Key: <API_KEY>"
```

## Variáveis

| Var | Descrição |
|---|---|
| `PORT` / `BASE_PORT` | Porta (padrão 8080; Cloud Run injeta) |
| `API_KEY` | Chave fixa obrigatória (sem banco) |
| `RM_BASE_URL` | URL do RM |
| `RM_BASE_USER` / `RM_BASE_PASS` | Basic Auth no RM |
| `PROXY_ALLOWED_PREFIXES` | Opcional; prefixos do proxy separados por vírgula |
| `SENSEDIA_LOG_BODY` | `true` loga o corpo enviado e a resposta completa da Sensedia (dados de saúde: só em teste). Padrão `false` |
| `ASO_BACKEND` | Caminho do ASO até o RM: `soap` (padrão, RM direto) ou `sensedia` (API Sensedia, mesmo Contexto `CODSISTEMA=T`) |
| `SENSEDIA_BASE_URL` | URL base da API Sensedia (ex.: `https://api.egtc.com.br/prd`) |
| `SENSEDIA_CLIENT_ID` / `SENSEDIA_CLIENT_SECRET` | Basic Auth do OAuth2 `client_credentials` da Sensedia (token em cache, renovado automaticamente) |


## comando para gerar x api key
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"


## SWAGGER
- Swagger UI: http://localhost:8080/middleware-aso-rm/docs

## Seleção de empresa no Sensedia

Use `?empresa=alya` ou `?empresa=egtc` nos POST abaixo. O parâmetro é obrigatório no Sensedia. Ausência, valor vazio ou inválido retornam HTTP 400.

- `/middleware-aso-rm/middleware-api/sensedia/consultas-pront/1784?empresa=alya`
- `/middleware-aso-rm/middleware-api/sensedia/consultas-pront?empresa=egtc&dry_run=true`
- `/middleware-aso-rm/middleware-api/sensedia/exames-pront?empresa=alya&dry_run=true`
- `/middleware-aso-rm/middleware-api/aso/consultas-exames?empresa=alya&dry_run=true`

No lote ASO, o parâmetro exige `ASO_BACKEND=sensedia`. Com SOAP, omita o parâmetro. O dry run não valida a conexão.

Configure SENSEDIA_BASE_URL, SENSEDIA_CLIENT_ID e SENSEDIA_CLIENT_SECRET para EGTC e as variáveis SENSEDIA_ALYA_* do .env.example para ALYA. Use credenciais autorizadas para cada gateway. A mesma chave de entrada da API permite selecionar ambas as empresas.
