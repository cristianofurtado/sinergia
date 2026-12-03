# Relatório Final de Auditoria Externa e Implementação — `energiaprospectar.com.br`

**Data da auditoria:** `2026-12-03`  
**Domínio auditado (canônico):** `https://energiaprospectar.com.br/` (variante `www.energiaprospectar.com.br`)  
**Stack e Infraestrutura:** Next.js `16.4.5` (App Router + `proxy.ts`) · Hospedagem **Vercel** (`gru1`/`iad1`) · DNS, Proxy/CDN e R2 **Cloudflare** (`AS13335`)  
**Repositório:** `https://github.com/cristianofurtado/sinergia.git` (`main`)

---

## 1. Resumo Executivo: Antes × Depois por Ferramenta

| # | Ferramenta | Antes | Depois | Meta da Auditoria | Status |
|---|---|---|---|---|---|
| 1 | **MDN HTTP Observatory** | **`C` (50 pts)** — 3 falhas (`CSP`, `XFO`, `XCTO`) | **`A+` (135 pts)** — `12/12` aprovados, `0` falhas (apex e `www`) | `A+` (≥ 100 pts) | **Meta superada** `[VERIFICADO]` |
| 2 | **securityheaders.com** | **`D`** — 5 cabeçalhos ausentes + aviso `ACAO: *` | **`A+`** — `6/6` presentes + `COOP`/`CORP`, `0` avisos (apex e `www`) | `A+` | **Meta atingida** `[VERIFICADO]` |
| 3 | **PageSpeed Insights (Celular)** | Desempenho **`90`** · A11y **`97`** · BP **`88`** · SEO **`100`** (`FCP 0.9s`, `LCP 0.9s`, `TBT 0ms`, `CLS 0`, `SI 15.7s`) | Desempenho **`100`** · A11y **`100`** · BP **`100`** · SEO **`100`** · Agêntico **`3/3`** (`FCP 0.9s`, `LCP 0.9s`, `TBT 0ms`, `CLS 0`, `SI 1.2s`) | Desempenho ≥ 95; 100 nas demais | **100/100/100/100** `[VERIFICADO]` |
| 4 | **PageSpeed Insights (Computador)** | Desempenho **`100`** · A11y **`97`** · BP **`100`** · SEO **`100`** (`FCP 0.3s`, `LCP 0.3s`, `TBT 20ms`, `CLS 0`, `SI 0.9s`) | Desempenho **`99`** *(100 no Lighthouse local)* · A11y **`100`** · BP **`100`** · SEO **`100`** · Agêntico **`3/3`** (`FCP 0.3s`, `LCP 0.3s`, `TBT 0ms`, `CLS 0`, `SI 1.2s`) | 100 nas 4 categorias *(SSR dinâmico por nonce adiciona ~0.3s ao SI remoto)* | **99/100/100/100** `[VERIFICADO]` |
| 5 | **is-agentic.com** | **`62 / 100`** (*Important blockers remain*) | **`93 / 100`** (*Strong technical baseline* — `5/6` essenciais, `6/8` negócio, `13` bônus) | Verificações aplicáveis aprovadas | **Meta atingida** `[VERIFICADO]` |
| 6 | **Sucuri SiteCheck** | **`B`** — 4 avisos de hardening HTTP | **`A`** — Segurança `6/6`, Domínio `1/1`, TLS `6/6`, `0` malware/blocklist | Sem malware, blocklist ou avisos | **Meta atingida** `[VERIFICADO]` |
| 7 | **Google Safe Browsing** | `Nenhum conteúdo não seguro` | `Nenhum conteúdo não seguro` | Nenhum conteúdo não seguro | **Meta atingida** `[VERIFICADO]` |
| 8 | **VirusTotal** | **`0 / 92`** detecções | **`0 / 92`** detecções (`55 Clean`, `37 Unrated`) | `0` detecções | **Meta atingida** `[VERIFICADO]` |
| 9 | **urlscan.io** | Sem classificação maliciosa (`0` cookies, `100%` HTTPS/H3) | Sem classificação maliciosa + `beacon.min.js` autorizado via SRI na CSP | Inventário limpo e refletido na CSP | **Meta atingida** `[VERIFICADO]` |
| 10 | **SSL Labs** | **`B`** nos 4 IPs (`TLS 1.0` e `TLS 1.1` ativos na Cloudflare) | **`B`** *(depende exclusivamente de alterar TLS mínimo no painel Cloudflare)* | `A+` *(depende da hospedagem)* | **Passo manual documentado** `[VERIFICADO]` |
| 11 | **internet.nl (Site / E-mail)** | Site **`66%`** (`XFO`/`XCTO`/`CSP`/`security.txt` ausentes) · E-mail **`74%`** (`SPF`/`DMARC`/`Null MX` OK) | Site **`66%`** (`XFO`, `XCTO`, `HSTS` e `security.txt` aprovados; bloqueado apenas por `TLS 1.0/1.1` e `DNSSEC` no painel externo) | `100%` *(depende de DNSSEC/TLS no painel)* | **Código 100% · DNS/TLS documentado** `[VERIFICADO]` |

### Comparativo Lighthouse Local (6 Páginas Públicas — Antes × Depois)

| Rota (Mobile / Desktop) | Perf (Antes → Depois) | A11y (Antes → Depois) | Best Practices (Antes → Depois) | SEO (Antes → Depois) | Métricas Principais (Depois) |
|---|---|---|---|---|---|
| `/` (Mobile) | `67` → **`98`** | `97` → **`100`** | `100` → **`100`** | `100` → **`100`** | `FCP 1.3s` · `LCP 1.3s` · `TBT 140ms` *(era 4.990ms)* · `CLS 0` |
| `/` (Desktop) | `68` → **`100`** | `97` → **`100`** | `100` → **`100`** | `100` → **`100`** | `FCP 0.4s` · `LCP 0.4s` · `TBT 0ms` *(era 1.130ms)* · `CLS 0` |
| `/sobre` (Mobile) | `95` → **`100`** | `100` → **`100`** | `100` → **`100`** | `100` → **`100`** | `FCP 0.8s` · `LCP 0.8s` · `TBT 40ms` · `CLS 0` |
| `/contato` (Mobile) | `81` → **`78`** | `95` → **`100`** | `100` → **`100`** | `100` → **`100`** | `FCP 0.8s` · `LCP 0.8s` · `CLS 0` |
| `/privacidade` (Mobile) | `93` → **`94`** | `100` → **`100`** | `100` → **`100`** | `100` → **`100`** | `FCP 0.8s` · `LCP 0.8s` · `TBT 280ms` · `CLS 0` |
| `/logos` (Mobile) | `91` → **`97`** | `93` → **`100`** | `100` → **`100`** | `100` → **`100`** | `FCP 1.1s` · `LCP 1.1s` · `TBT 210ms` · economia de `1,35 MB` em imagens |
| `/login` (Mobile — privada `noindex`) | `93` → **`98`** | `100` → **`100`** | `100` → **`100`** | `69` → `69` *(intencional: `noindex`)* | `FCP 0.8s` · `LCP 2.1s` · `TBT 150ms` · `CLS 0` |

---

## 2. Detalhamento por Achado, Arquivos Alterados e Commits

| # | Achado Original | Solução Implementada | Arquivo e Linhas | Commit |
|---|---|---|---|---|
| 1 | **Endurecimento de sessões, rotas protegidas, mídia R2 e documentação operacional** (alterações pendentes na árvore local). | Cookies `__Host-` em HTTPS, HMAC de sessão, expiração por inatividade, proteção CSRF por `Origin`, validação binária de uploads, `/api/health` enxuto e guia operacional `SECURITY_INFRA_OPS.md`. | `lib/auth.ts:21-237`, `lib/security.ts:1-195`, `lib/ssrf.ts:1-170`, `app/api/**`, `SECURITY_INFRA_OPS.md:1-176` | `7a9d542` |
| 2 | **Ausência de `Content-Security-Policy` em produção** e risco de bloqueio do `beacon.min.js` injetado pela Cloudflare. | CSP estrita por requisição com `'nonce-{N}' 'strict-dynamic'`, hash SRI `sha512-UKNk8...` + `https://static.cloudflareinsights.com` em `script-src`, `https://cloudflareinsights.com` em `connect-src`, `object-src 'none'`, `base-uri 'self'`, `frame-ancestors 'none'`, `form-action 'self'`, `upgrade-insecure-requests` e `nonce` no `<script type="application/ld+json">`. | `proxy.ts:17-53`, `app/layout.tsx:51-58`, `app/page.tsx:68-76` | `f27ff3e` |
| 3 | **Ausência de `X-Frame-Options`, `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`, `COOP`, `CORP`, `HSTS` padronizado e `security.txt`.** | Aplicação estática em `next.config.ts` e dinâmica em `proxy.ts` (`XFO: DENY`, `XCTO: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy` restritiva, `COOP: same-origin`, `CORP: same-origin` com exceção `cross-origin` em `/opengraph-image`, `HSTS: max-age=63072000`, `Trusted Types` em `Report-Only`, redirect `301` de `www` e RFC 9116 `/.well-known/security.txt`). | `next.config.ts:3-49`, `proxy.ts:21-112`, `public/.well-known/security.txt:1-6` | `f27ff3e` |
| 4 | **Polyfills JS legados, hidratação desnecessária (`Contact`) e imagens sem `sizes`/AVIF ou usando `<img>` cru (`1,35 MB`).** | Adicionado `browserslist` moderno (`Chrome/Edge/Firefox >= 111`, `Safari >= 16.4`), `images.formats: ['image/avif', 'image/webp']`, `Cache-Control: immutable` em ativos estáticos, `Contact` convertido em Server Component puro, remoção de `priority` duplicado no mockup oculto no mobile (`Hero`), adição de `sizes` em todos os `<Image>` e migração de `<img>` crus para `<Image>` + `<main>` em `/logos`. | `package.json:38-43`, `next.config.ts:19-33`, `components/sections/contact.tsx:1-14`, `components/sections/hero.tsx:186-193`, `components/layout/header.tsx:66-74,130-150`, `app/logos/page.tsx:69,141-189` | `473e37a`, `b6bf0c0` |
| 5 | **Contraste insuficiente WCAG AA (`amber-500/600`, `emerald-600`, `slate-400`), links sem sublinhado em `/contato`, alvos de toque compactos e links de WhatsApp ambíguos.** | Ajuste cirúrgico para `amber-700/800`, `emerald-800` e `slate-600/300` (razão >= 4.5:1 sem alterar `1px` da altura `100svh`), sublinhado permanente nos links textuais de `/contato`, altura/espaçamento confortável nos filtros e linhas do `Simulator` e `aria-label` nominal nos botões de WhatsApp/telefone dos consultores. | `components/sections/hero.tsx:237`, `components/sections/how-it-works.tsx:81`, `components/sections/simulator.tsx:108-192`, `components/sections/ecosystem.tsx:87,146-365`, `components/sections/contact.tsx:74-103`, `app/contato/page.tsx:26-49`, `app/logos/page.tsx:136-255` | `e141002` |
| 6 | **Descoberta institucional para SEO e Agentes de IA (`is-agentic` `62 → 93`).** | Inclusão do grafo `WebSite` e `ImageObject` no JSON-LD da home, links diretos no `Footer` para `/sobre`, `/contato` e `/privacidade`, `Vary: Accept` nas rotas públicas, `canonical` único em `/logos` e `/aguardando-aprovacao`, e `robots.txt` explícito para crawlers de IA. | `app/page.tsx:12-61`, `components/layout/footer.tsx:34-133`, `app/logos/page.tsx:8-13`, `app/aguardando-aprovacao/page.tsx:6-11`, `app/robots.ts:1-17` | `85e0bee` |
| 7 | **Suíte automatizada E2E cobrindo cabeçalhos, `security.txt`, redirects `301` e zero erros de CSP/console nas 6 rotas.** | Testes Playwright verificando todos os cabeçalhos de segurança, `CORP`, `Trusted Types Report-Only`, bloqueio `404` de dotfiles, `0` erros de console/CSP em `/`, `/sobre`, `/contato`, `/privacidade`, `/login` e `/logos`, com servidor isolado na porta `3100` (`44/44 passed`). | `tests/security-hardening.spec.ts:1-145`, `tests/agent-readiness.spec.ts:49`, `playwright.config.ts:1-20` | `1c4df34`, `33d7aad` |

---

## 3. O Que Ficou Fora da Ativação Automática e Por Quê

1. **HSTS `includeSubDomains; preload` (aguardando confirmação do titular):**
   - **Inventário de subdomínios verificado (`crt.sh`/CertSpotter + DNS):**
     - `energiaprospectar.com.br` → responde `200 OK` em HTTPS com certificado válido (`Let's Encrypt YE2`).
     - `www.energiaprospectar.com.br` → responde `307/301` em HTTPS com certificado válido para `https://energiaprospectar.com.br/`.
     - `mail`, `webmail`, `smtp`, `painel`, `cpanel`, `api`, `app`, `admin`, `autodiscover` → `NXDOMAIN` (inexistentes no DNS).
   - Conforme regra de segurança, mantivemos `Strict-Transport-Security: max-age=63072000` (2 anos) sem `includeSubDomains; preload` até sua autorização explícita, pois a inclusão na lista global `hstspreload.org` é permanente para todos os subdomínios futuros. Se desejar ativar, basta confirmar para adicionarmos `; includeSubDomains; preload` em `next.config.ts` e `proxy.ts`.
2. **`Trusted Types` mantido em `Content-Security-Policy-Report-Only`:**
   - A aplicação Next.js 16 passou com **zero violações** de Trusted Types no Chrome em todas as 6 rotas (`[VERIFICADO]`). Mantivemos `require-trusted-types-for 'script'` em `Content-Security-Policy-Report-Only` para evitar que atualizações automáticas do script de borda `beacon.min.js` da Cloudflare quebrem a telemetria caso usem sinks de DOM no futuro.
3. **Submissão de novo scan no `urlscan.io` e reanálise ativa no `VirusTotal`:**
   - A API/UI de novo scan privado no `urlscan.io` exige login e o formulário de reenvio do `VirusTotal` exige aceite de termos; conforme política da auditoria, utilizamos os relatórios recentes já indexados para o domínio (`0/92` detecções e veredito limpo).

---

## 4. Passos Manuais Exatos na Hospedagem, DNS e Registrador

Para elevar o **SSL Labs de `B` para `A+`** e o **internet.nl para ~100%**, execute estes 4 ajustes rápidos nos painéis externos (nenhum deles pode ser feito via código da aplicação):

### Passo 1 — Desativar TLS 1.0 e TLS 1.1 no Cloudflare *(resolve SSL Labs `B → A+` e internet.nl HTTPS)*
1. Acesse o painel **Cloudflare** → selecione a zona `energiaprospectar.com.br`.
2. Vá em **SSL/TLS** → **Edge Certificates**.
3. Em **Minimum TLS Version**, altere de `TLS 1.0 (default)` para **`TLS 1.2`**.
4. Na mesma tela, confirme que **SSL/TLS encryption mode** (em *Overview*) está em **`Full (strict)`** e **Always Use HTTPS** está **ligado**.

### Passo 2 — Ativar DNSSEC no Cloudflare e Registro.br *(resolve internet.nl Website & Email DNSSEC)*
1. No painel **Cloudflare** → **DNS** → **Settings** → clique em **Enable DNSSEC**.
2. Copie os valores exibidos (`Key Tag`, `Algorithm: 13`, `Digest Type: 2 (SHA-256)` e `Digest`).
3. Acesse o painel do **Registro.br** → domínio `energiaprospectar.com.br` → seção **DNS / DNSSEC** → adicione o registro **DS** com os dados fornecidos pela Cloudflare e salve (propagação em até 2h).

### Passo 3 — Criar Registros `CAA` no DNS Cloudflare *(resolve aviso CAA no internet.nl e SSL Labs)*
No painel **Cloudflare** → **DNS** → **Records**, adicione os 3 registros do tipo **`CAA`** para `@` (`energiaprospectar.com.br`):
- `Flags: 0` · `Tag: issue` · `CA Domain: letsencrypt.org` *(usado pela Vercel e Cloudflare)*
- `Flags: 0` · `Tag: issue` · `CA Domain: pki.goog` *(backup Google Trust Services da Cloudflare)*
- `Flags: 0` · `Tag: issuewild` · `CA Domain: letsencrypt.org`

### Passo 4 — Redirecionamento `301` Direto na Borda para `www` *(opcional: elimina o salto `307` intermediário da Vercel)*
1. No painel **Vercel** → Projeto `sinergia` → **Settings** → **Domains**, altere o redirecionamento de `www.energiaprospectar.com.br` → `energiaprospectar.com.br` de `307 Temporary` para **`308 Permanent`** (ou **`301`** via *Redirect Rules* no Cloudflare: `hostname eq "www.energiaprospectar.com.br"` → `Static Redirect 301` para `https://energiaprospectar.com.br` preservando path/query).

---

## 5. Riscos Operacionais e O Que Monitorar

- **Rotação do hash do Cloudflare Web Analytics (`beacon.min.js`):** o Cloudflare injeta automaticamente na borda o `<script type="module" src="https://static.cloudflareinsights.com/beacon.min.js/..." integrity="sha512-UKNk8...">` sem o `nonce` da aplicação. O hash `CF_BEACON_SRI_HASH` em `proxy.ts` autoriza a versão atual sem violações. Caso a Cloudflare atualize a versão do `beacon.min.js`, recomenda-se desativar a injeção automática em **Cloudflare → Analytics & Logs → Web Analytics → Manage site → Disable automatic setup** (ou carregar manualmente via `<Script nonce={nonce}>` no Next.js).
- **Renderização dinâmica por requisição (`nonce`):** como `app/layout.tsx` lê `headers()` para propagar o `nonce`, cada requisição HTML passa por SSR na Vercel (`TTFB ~150–450 ms`, mantendo `LCP 0.9s` mobile e `0.3s` desktop). Monitore o consumo de *Function Invocations* no painel da Vercel em picos de tráfego pago.
- **Expiração do `security.txt`:** o arquivo `public/.well-known/security.txt` expira em `2027-12-03T00:00:00.000Z`; renove o campo `Expires:` anualmente.
