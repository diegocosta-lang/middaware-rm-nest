# middaware-rm-nest

Middleware NestJS para integração com TOTVS RM (proxy + ASO).

Migração do `totvs-middleware-go`, **sem banco de dados**. Autenticação dos consumidores só por **API_KEY fixa**.

## Características

- Proxy reverso para o RM (Basic Auth com `RM_BASE_*` só no servidor)
- Autenticação por `API_KEY` fixa (header `X-API-Key` ou `Authorization: Bearer`)
- Rate limit (120 req/min), Helmet, body máx. 2MB, proxy com allowlist
- Sem SQL Server / sem log de requests em banco
- ASO: `POST /middleware-api/aso/consultas-exames`
- Health: `GET /health`

## Setup (local com Node)

```bash
cp .env.example .env
# confira RM_BASE_URL, RM_BASE_USER, RM_BASE_PASS, API_KEY

npm install
npm run start:dev
```

Servidor local (dev): `http://localhost:8080` (ou a `PORT` do `.env`)

## Docker / Cloud Run

As dependências são instaladas **dentro do build da imagem** (`npm ci`). No Cloud Run não rode `npm install` no container — só envie as variáveis de ambiente (Secret Manager recomendado).

```bash
# build local
docker build -t middaware-rm-nest .

# testar local (mesmas envs do Cloud Run)
docker run --rm -p 8080:8080 \
  -e PORT=8080 \
  -e API_KEY=<API_KEY> \
  -e RM_BASE_URL=http://<IP_RM>:<PORTA_RM> \
  -e RM_BASE_USER=service_middleware \
  -e RM_BASE_PASS=<RM_BASE_PASS> \
  middaware-rm-nest
```

Cloud Run: defina `API_KEY`, `RM_BASE_URL`, `RM_BASE_USER`, `RM_BASE_PASS` (e `PORT` é injetado automaticamente).

## ASO

```bash
curl -X POST "http://localhost:8080/middleware-api/aso/consultas-exames?coligada=1&dry_run=true" \
  -H "X-API-Key: <API_KEY>" \
  -H "Content-Type: application/json" \
  -d '[{"codpessoa":53276,"chapa":"MATRICULA_PFUNC","consulta":{...},"exames":[...]}]'
```

`chapa` (opcional no schema, recomendada para eSocial) grava `VCONSULTASPRONT.CHAPA` — campo **Funcionário** na tela. Deve existir em `PFUNC` da mesma coligada.

## Proxy

Só prefixos allowlist (padrão: `/wsDataServer`, `/wsProcess`, `/TOTVSBusinessConnect`):

```bash
curl "http://localhost:8080/wsDataServer/IwsDataServer?wsdl" \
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
