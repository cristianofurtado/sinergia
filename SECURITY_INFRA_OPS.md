# SECURITY_INFRA_OPS — Controles de Infraestrutura, Borda, DNS, Banco e Operação

**Projeto:** Sinergia — Energia Prospectar  
**Domínio Alvo:** `https://energiaprospectar.com.br` (`www.energiaprospectar.com.br`)  
**Repositório:** `https://github.com/cristianofurtado/sinergia.git`  
**Stack Real:** Next.js 16 (App Router) na **Vercel** · **Cloudflare** (Borda/DNS/R2 bucket `sinergia`) · **Turso libSQL** (`aws-sa-east-1`) · **Google OAuth 2.0 / OIDC**

> **Regra Anti-Teatro:** Nenhum controle abaixo foi simulado em código JS. Todos os itens externos ao código possuem status explícito **`[PENDENTE DE PROVISIONAMENTO]`** até validação real em produção pelo responsável de infraestrutura.
>
> **Aviso Crítico de Rotação de Segredos:** Credenciais fornecidas em texto claro durante a configuração (`TURSO_AUTH_TOKEN`, `GOOGLE_CLIENT_SECRET`, `AUTH_SECRET`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`) devem ser **rotacionadas** nos painéis Turso, Google Cloud, Vercel e Cloudflare R2 antes da operação contínua em produção, mantendo-as exclusivamente nas variáveis de ambiente protegidas da Vercel e em `.env.local` local (fora do Git).

---

## 1. Camada 1 — Borda, CDN, WAF, Anti-DDoS e Rate Limiting (`CORE-01`, `CORE-02`, `AUTH-03`, `API-02`)

### 1.1 Cloudflare Proxy (Anycast CDN + Anti-DDoS + WAF) — `[PENDENTE DE PROVISIONAMENTO]`
- **Regra:** `CORE-01`, `CORE-04`
- **Provisionamento:**
  1. Na zona `energiaprospectar.com.br` do Cloudflare DNS, garanta registros proxied (nuvem laranja) ou CNAME/A apontando para a borda da Vercel com **SSL/TLS em modo Full (Strict)** e **TLS mínimo 1.2** (preferencial TLS 1.3).
  2. Ative **Cloudflare WAF Managed Rules** (OWASP Core Ruleset + Cloudflare Managed Ruleset) em modo **Block** para SQLi, XSS, Path Traversal e probes comuns (`/.env`, `/.git`, `/wp-login.php`).
  3. Ative **Bot Fight Mode** / **Super Bot Fight Mode** e **Always Use HTTPS**.
  4. Como a aplicação roda em hospedagem serverless gerenciada na Vercel (sem IP de origem dedicado único), valide que o domínio customizado na Vercel aceita somente o fluxo esperado e bloqueie bypass direto via `*.vercel.app` para rotas privadas se desejado (ou redirecione para o domínio canônico).
- **Validação:**
  ```bash
  curl -I https://energiaprospectar.com.br/
  curl -s -o /dev/null -w "%{http_code}\n" "https://energiaprospectar.com.br/?id=1'%20OR%201=1--"
  ```

### 1.2 Rate Limiting na Borda (HTTP `429` + `Retry-After`) — `[PENDENTE DE PROVISIONAMENTO]`
- **Regra:** `CORE-02`, `AUTH-03`, `API-02`
- **Provisionamento:**
  1. No Cloudflare WAF → **Rate Limiting Rules** (ou Vercel Firewall), configure regras volumétricas por IP (`cf.edge.client_ip`):
     - **Autenticação (`/api/auth/*`, `/login`):** máx. `15 req / 1 min` por IP, ação **Block** (`429`) por `5 min` (ou **Managed Challenge / Turnstile** em picos).
     - **Uploads e Proxy (`/api/files/presign`, `/api/media/*`):** máx. `60 req / 1 min` por IP.
     - **Painel Admin (`/api/admin/*`):** máx. `60 req / 1 min` por IP.
     - **Global do domínio:** limite de proteção L7 compatível com picos legítimos (ex.: `300 req / 10 s` por IP).
  2. Configure regras de **Cache** no Cloudflare para **nunca** armazenar em cache compartilhado as rotas `/painel*`, `/admin*`, `/login`, `/aguardando-aprovacao` e `/api/*` (a aplicação já emite `Cache-Control: no-store, private, max-age=0`).
- **Validação:**
  ```bash
  for i in $(seq 1 20); do curl -s -o /dev/null -w "%{http_code} " https://energiaprospectar.com.br/api/auth/google; done
  curl -I https://energiaprospectar.com.br/painel
  ```

---

## 2. Camada 1 — Segurança de DNS e Registrador (`CORE-03`)

### 2.1 DNSSEC, Registrar Lock, MFA, CAA, SPF/DKIM/DMARC — `[PENDENTE DE PROVISIONAMENTO]`
- **Regra:** `CORE-03`
- **Provisionamento:**
  1. **Registrador (`Registro.br` ou registrador do `.com.br`):** habilite **MFA obrigatório** (TOTP/FIDO2), ative **bloqueio de transferência** (*registrar/registry lock*) e restrinja contatos técnicos/administrativos.
  2. **Cloudflare DNS:** ative **DNSSEC** e publique o registro `DS` gerado no painel do Registro.br.
  3. **Registro `CAA`:** restrinja emissores autorizados (ex.: `0 issue "letsencrypt.org"`, `0 issue "pki.goog"` para Vercel/Cloudflare).
  4. **E-mail (`SPF`, `DKIM`, `DMARC`):** caso não envie e-mails pelo domínio raiz, publique `v=spf1 -all` e `_dmarc` `v=DMARC1; p=reject; sp=reject; adkim=s; aspf=s;` (ou alinhe ao provedor real se houver e-mail corporativo); remova eventuais registros DNS órfãos (*dangling CNAMEs*).
- **Validação:**
  ```bash
  dig +dnssec energiaprospectar.com.br DS
  dig TXT energiaprospectar.com.br
  dig TXT _dmarc.energiaprospectar.com.br
  dig CAA energiaprospectar.com.br
  ```

---

## 3. Camada 2 — Provedor de Identidade Google OAuth / OIDC (`AUTH-01`, `AUTH-02`, `ADMIN-01`, `ADMIN-04`)

### 3.1 Política do IdP Google e MFA Obrigatório para Administradores — `[PENDENTE DE PROVISIONAMENTO]`
- **Regra:** `AUTH-01`, `AUTH-02`, `ADMIN-01`
- **Provisionamento:**
  1. A aplicação utiliza autenticação delegada via **Google OAuth 2.0 / OIDC** (sem armazenamento local de senhas).
  2. No **Google Workspace / Contas Google dos administradores (`ADMIN_EMAILS`)**, exija **Verificação em Duas Etapas (MFA / Passkey FIDO2 / TOTP)** obrigatória — sem permitir fallback apenas por SMS.
  3. No **Google Cloud Console → APIs & Services → Credentials (OAuth Client ID)**:
     - Restrinja **Authorized redirect URIs** exclusivamente a:
       - `https://energiaprospectar.com.br/api/auth/callback/google`
       - `https://www.energiaprospectar.com.br/api/auth/callback/google`
       - (Remova URIs `http://localhost` do client de produção; use um OAuth Client separado para desenvolvimento local).
     - Mantenha a tela de consentimento OAuth em modo **Production** com escopos mínimos (`openid email profile`).
  4. *(Opcional recomendado `ADMIN-04`)* Configure no Cloudflare Access / Zero Trust uma política adicional por IP/e-mail ou país para `/painel/admin*` e `/api/admin/*`.
- **Validação:**
  - Conferir no Google Workspace Admin / segurança da conta que `ADMIN_EMAILS` possuem MFA FIDO2/TOTP ativo.
  - Conferir no Google Cloud Console que apenas as URIs HTTPS de produção estão cadastradas no Client ID de produção.

---

## 4. Camada 3/4 — Banco de Dados Turso e Storage Cloudflare R2 (`DB-01`, `DB-03`, `DB-05`, `DB-07`, `UPLOAD-01`, `UPLOAD-04`)

### 4.1 Rede, Menor Privilégio e Rotação de Tokens Turso — `[PENDENTE DE PROVISIONAMENTO]`
- **Regra:** `DB-01`, `DB-03`, `DB-05`
- **Provisionamento:**
  1. O Turso (`libsql://...turso.io`, região `aws-sa-east-1`) exige TLS e token assinado por padrão.
  2. Separe o token de **migração/admin** (usado apenas pontualmente via `drizzle-kit` em máquina segura) do token de **runtime** da Vercel: emita um token com expiração definida (`turso db tokens create <db> --expiration 90d`) e rotacione periodicamente (`DB-03`, `DB-05`).
  3. Garanta que `TURSO_DATABASE_URL`, `TURSO_AUTH_TOKEN` e `AUTH_SECRET` existam **exclusivamente** nas Environment Variables da Vercel (separadas entre *Production*, *Preview* e *Development*), nunca em código ou Git.
- **Validação:**
  ```bash
  turso db show energia-prospectar
  turso db tokens list energia-prospectar
  ```

### 4.2 Backups Automatizados e Testes Periódicos de Restauração (Turso + R2) — `[PENDENTE DE PROVISIONAMENTO]`
- **Regra:** `DB-07`
- **Provisionamento:**
  1. Ative backups/snapshots automatizados no Turso (Point-in-Time Recovery / retenção conforme plano) **e** exporte dump lógico criptografado periódicamente para armazenamento isolado (*off-site* / bucket separado com Object Lock / retenção imutável).
  2. Para o bucket R2 `sinergia`, habilite versionamento/backup replicado para bucket secundário ou política de retenção conforme criticidade.
  3. Estabeleça rotina **trimestral** de **teste de restauração** em banco Turso de homologação isolado, validando integridade referencial (`users`, `sessions`, `files`, `audit_logs`), RTO (`<= 2h`) e RPO (`<= 24h`).
- **Validação:**
  - Registrar data, responsável, tempo de restauração e resultado de integridade no histórico operacional após cada simulado trimestral.

### 4.3 Isolamento, Ciclo de Quarentena e Anti-Malware no R2 (`sinergia`) — `[PENDENTE DE PROVISIONAMENTO]`
- **Regra:** `UPLOAD-01`, `UPLOAD-02`, `UPLOAD-04`, `API-05`
- **Provisionamento:**
  1. Mantenha o bucket `sinergia` **100% privado** (sem *Public R2.dev subdomain* e sem acesso anônimo público); o acesso ocorre exclusivamente por URLs pré-assinadas curtas emitidas pelo backend (`120s` download / `300s` upload).
  2. Configure **R2 Lifecycle Rule** no prefixo `quarantine/` para expirar automaticamente objetos órfãos após **1 dia (24h)** caso o upload não seja confirmado.
  3. Em `r2-cors.json`, remova `http://localhost:3000` do bucket de produção (use bucket separado para dev/staging).
  4. *(Opcional avançado `UPLOAD-01`)* Acople um Cloudflare Worker / scanner ClamAV ou API de varredura de malware acionado por R2 Event Notifications antes da confirmação definitiva caso o volume de documentos de terceiros aumente.
- **Validação:**
  ```bash
  curl -I "https://<R2_ACCOUNT_ID>.r2.cloudflarestorage.com/sinergia/test" # deve retornar 403/400 sem assinatura
  ```

---

## 5. Build, CI/CD e Governança do Repositório GitHub (`CORE-10`, `CORE-11`)

### 5.1 Proteção de Branch, MFA, Pinagem de Actions e Auditoria SCA — `[PENDENTE DE PROVISIONAMENTO]`
- **Regra:** `CORE-10`, `CORE-11`
- **Provisionamento:**
  1. No GitHub (`cristianofurtado/sinergia`), habilite **MFA obrigatório** para todos os colaboradores/mantenedores.
  2. Ative **Branch Protection Rules** na branch `main`: exigir Pull Request, revisão obrigatória (`>= 1` aprovação), exigir status checks aprovados antes de merge e bloquear `force push` / exclusão da branch.
  3. Caso adicione workflows em `.github/workflows/`, fixe todas as GitHub Actions por **commit SHA completo** (nunca `@main` ou tag mutável) e atribua `permissions: contents: read` (menor privilégio).
  4. Na Vercel, habilite **Deployment Protection** para previews e mantenha segredos separados por ambiente.
  5. Mantenha `npm audit --omit=dev` e geração de SBOM (`npx @cyclonedx/cyclonedx-npm --output-file sbom.json`) integrados ao fluxo de release.
- **Validação:**
  ```bash
  npm audit --omit=dev
  ```

---

## 6. Camada 5 — Monitoramento, Alertas, Auditoria Imutável e Resposta a Incidentes (`OBS-02` a `OBS-07`)

### 6.1 Monitoramento de Tráfego, Erros `5xx`, Uptime e Alertas — `[PENDENTE DE PROVISIONAMENTO]`
- **Regra:** `OBS-02`, `OBS-03`, `OBS-04`, `OBS-05`, `OBS-06`
- **Provisionamento:**
  1. **Uptime Monitor (`OBS-05`):** configure monitor externo (ex.: Better Stack, UptimeRobot ou Cloudflare Healthchecks) consultando `https://energiaprospectar.com.br/api/health` a cada `60s`, com alerta imediato por e-mail/Slack/Telegram em falha consecutiva (`>= 2` checagens).
  2. **Log Drain & Alertas (`OBS-02`, `OBS-03`, `OBS-04`, `OBS-05`):** conecte **Vercel Log Drains** e **Cloudflare Logpush / Security Events** a um coletor central imutável (ex.: Better Stack / Axiom / Datadog / SIEM com retenção `>= 90 dias` e sincronização UTC) e crie alertas em tempo real para:
     - Eventos JSON `admin.role_change_alert` (alteração de papel no painel — `OBS-03`, `ADMIN-05`)
     - Eventos `security.csrf_rejected`, `security.ssrf_blocked`, `security.upload_rejected` (`OBS-02`)
     - Picos de HTTP `401`/`403`/`429` ou `5xx` na Vercel/Cloudflare (`OBS-02`, `OBS-05`)
     - Alterações administrativas no DNS/WAF Cloudflare, variáveis da Vercel ou configurações do repositório GitHub (`OBS-04`).
  3. **Trilha de Auditoria Tamper-Evident (`OBS-06`):** a tabela `audit_logs` no Turso recebe apenas `INSERT` pela aplicação; o dreno central de logs (Vercel + Cloudflare + GitHub Audit Log) garante cópia externa imutável (*append-only*) fora do alcance do runtime da app.
- **Validação:**
  ```bash
  curl -sS https://energiaprospectar.com.br/api/health
  ```

### 6.2 Plano de Resposta a Incidentes e Recuperação (NIST SP 800-61r2+) (`OBS-07`) — `[PENDENTE DE PROVISIONAMENTO]`
- **Responsáveis e Escalonamento:**
  - Responsável Primário / Infraestrutura e Admins: titulares cadastrados em `ADMIN_EMAILS` (`cristianofurtado@gmail.com`, `rico.pompeo@gmail.com`).
  - Níveis de Severidade:
    - **SEV-1 (Crítico):** vazamento de segredos/credenciais, comprometimento de conta `admin`, RCE/injeção confirmada, indisponibilidade total ou alteração não autorizada de DNS. Resposta imediata (`<= 15 min`).
    - **SEV-2 (Alto):** pico anômalo de `5xx`, ataque DDoS/HTTP Flood mitigado parcialmente, suspeita de sessão sequestrada. Resposta `<= 1h`.
    - **SEV-3 (Médio/Baixo):** tentativas isoladas bloqueadas de brute force, SSRF ou upload inválido. Triagem em até `24h`.
- **Playbook Operacional (6 Fases):**
  1. **Detecção e Triagem:** coletar `correlationId`, horário UTC, IP de origem (`cf-connecting-ip`), usuário afetado e logs correlacionados no Cloudflare Security Events, Vercel Logs e `audit_logs`.
  2. **Contenção Imediata:**
     - Borda: ativar **Cloudflare Under Attack Mode** / bloquear IP ou ASN no WAF.
     - Sessões/Contas: alterar usuário suspeito para `bloqueado` (revoga imediatamente todas as sessões no Turso) ou executar limpeza emergencial `DELETE FROM sessions;` no Turso para revogação em massa.
     - Modo manutenção: habilitar rota estática de manutenção na borda Cloudflare se houver risco ativo de integridade.
  3. **Erradicação e Rotação Total de Segredos:**
     - Rotacionar imediatamente na Vercel/Cloudflare/Turso/Google: `AUTH_SECRET` (invalida todas as assinaturas e cookies imediatamente), `TURSO_AUTH_TOKEN`, `GOOGLE_CLIENT_SECRET`, `R2_ACCESS_KEY_ID` e `R2_SECRET_ACCESS_KEY`.
     - Remover artefatos/objetos maliciosos no R2 e revisar código/commits recentes no GitHub.
  4. **Recuperação:**
     - Realizar redeploy limpo a partir de commit íntegro e assinado na branch `main`.
     - Em caso de corrupção de dados, restaurar snapshot limpo do Turso e validar integridade antes de reabrir acesso.
  5. **Preservação Forense:** exportar logs da Vercel, Cloudflare e `audit_logs` para armazenamento imutável antes de limpar caches ou recriar ambientes.
  6. **Lições Aprendidas (Pós-Incidente):** registrar causa raiz, linha do tempo UTC, controles preventivos adicionais e atualizar testes automatizados em até 5 dias úteis.
