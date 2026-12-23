# middleware-aso-rm

Middleware NestJS para integração com TOTVS RM (proxy + ASO).

Migração do `totvs-middleware-go`, **sem banco de dados**. O ASO e o proxy exigem uma **API_KEY fixa**.

## Características

- Proxy reverso para o RM (Basic Auth com `RM_BASE_*` só no servidor)
- Autenticação por `API_KEY` fixa (header `X-API-Key` ou `Authorization: Bearer`)
- Rate limit (120 req/min), Helmet, body máx. 2MB, proxy com allowlist
- Sem SQL Server / sem log de requests em banco
- ASO: `POST /middleware-aso-rm/middleware-api/aso/consultas-exames`
- Health: `GET /middleware-aso-rm/health`

## Setup (local com Node)

```bash
test -f .env || cp .env.example .env
# Configure API_KEY e as variáveis do backend escolhido antes de iniciar.

npm install
npm run start:dev
```

Servidor local (dev): `http://localhost:8080/middleware-aso-rm` (ou a `PORT` do `.env`)

Todas as rotas usam o prefixo global `/middleware-aso-rm` (ex.: `http://localhost:8080/middleware-aso-rm/health`).

## Seleção de empresa no Sensedia

Para executar o lote ASO pelo Sensedia, configure o `.env` e reinicie a aplicação.

```dotenv
ASO_BACKEND=sensedia
SENSEDIA_BASE_URL=https://api.egtc.com.br/prd
SENSEDIA_ALYA_BASE_URL=https://api.alyaconstrutora.com/prd
```

Preencha também as credenciais OAuth2 de cada empresa conforme a tabela de [variáveis](#variáveis). O middleware mantém os tokens separados por empresa.

**Não há empresa padrão.** Informe `empresa=alya` ou `empresa=egtc` na query de cada requisição Sensedia, inclusive em simulações. Se o valor estiver ausente, vazio ou inválido, a API retorna HTTP 400. O campo `coligada` identifica a coligada dentro do RM. Ele não seleciona o gateway.

As rotas abaixo usam o método POST e o prefixo `/middleware-aso-rm/middleware-api`.

| Rota | Quando informar `empresa` | Exemplo de query |
|---|---|---|
| `/aso/consultas-exames` | Obrigatório com `ASO_BACKEND=sensedia` | `?empresa=alya&dry_run=true` |
| `/sensedia/consultas-pront/{codpessoa}` | Sempre | `?empresa=egtc` |
| `/sensedia/consultas-pront` | Sempre | `?empresa=alya&dry_run=true` |
| `/sensedia/exames-pront` | Sempre | `?empresa=egtc&dry_run=true` |

Com `ASO_BACKEND=soap` (padrão), o lote ASO acessa o RM diretamente. O Swagger oculta `empresa` nessa rota e enviá-lo retorna HTTP 400. As três rotas `/sensedia/` continuam exigindo a empresa em ambos os modos.

## Swagger opcional

Para habilitar a documentação pública, defina `SWAGGER_ENABLED=true` no ambiente
ou no `.env` e reinicie a aplicação. Acesse [Swagger UI](http://localhost:8080/middleware-aso-rm/docs).
Com a variável ausente ou `false`, a interface retorna 404 após reiniciar.
As rotas de exportação JSON e YAML permanecem desativadas em ambos os casos.
As operações protegidas continuam exigindo a chave em **Authorize**.
Para testar o ASO via Sensedia, abra **Aso → consultas-exames → Try it out**, selecione a empresa e mantenha `dry_run=true`. A simulação monta os dados sem gravar no RM e sem testar a conexão ou as credenciais. A query tem prioridade sobre o corpo.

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

Com `ASO_BACKEND=sensedia`, salve o exemplo **Consulta ASO com exames (simulação)** do Swagger em `lote.json`. Para simular pela EGTC, troque `empresa=alya` por `empresa=egtc`. A empresa escolhida vale para todo o lote.

```bash
curl -X POST "http://localhost:8080/middleware-aso-rm/middleware-api/aso/consultas-exames?empresa=alya&coligada=1&dry_run=true" \
  -H "X-API-Key: <API_KEY>" \
  -H "Content-Type: application/json" \
  --data-binary @lote.json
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
| `SENSEDIA_BASE_URL` | URL do gateway EGTC |
| `SENSEDIA_CLIENT_ID` / `SENSEDIA_CLIENT_SECRET` | Credenciais OAuth2 da EGTC |
| `SENSEDIA_ALYA_BASE_URL` | URL do gateway ALYA |
| `SENSEDIA_ALYA_CLIENT_ID` / `SENSEDIA_ALYA_CLIENT_SECRET` | Credenciais OAuth2 da ALYA |
| `SWAGGER_ENABLED` | Use `true` para habilitar o Swagger UI |

## Gerar uma chave de API

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```
