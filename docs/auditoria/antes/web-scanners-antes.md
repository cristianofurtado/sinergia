# Resultados Brutos dos Scanners Web Externos (Antes) — `energiaprospectar.com.br`

Coletado em `2026-12-03` (verificado por host nos domínios oficiais: `is-agentic.com`, `securityheaders.com`, `urlscan.io`, `en.internet.nl`, `transparencyreport.google.com`, `virustotal.com`, `pagespeed.web.dev`).

## 1. is-agentic (`https://is-agentic.com/scan/energiaprospectar.com.br`)
- **Nota geral:** `62 / 100` (*Important blockers remain* — snapshot de 10/11/2026 anterior à implantação das rotas de agentes ou em cache)
- **Essential checks:** `3 / 6` aprovados (`55.6 / 80`)
  - `Content is available without JavaScript`: Partial (67%) — pulo de `H1` para `H3` na hierarquia anterior
  - `Not blocked from AI agents`: Passed (`ChatGPT-User`, `OAI-SearchBot`, `Claude-User`, `PerplexityBot`)
  - `Redirects resolve cleanly`: Passed
  - `Content is available without signing in`: Passed
  - `Markdown content negotiation (acceptmarkdown.com)`: Failed (`Accept: text/markdown` retornou `text/html`, `Vary` sem `Accept`)
  - `Agent-friendly 404s`: Partial (50%) — HTTP 404 sem corpo Markdown para `Accept: text/markdown`
- **Recommended for Business:** `2 / 7` aprovados (`5.6 / 20`)
  - `Brand name discoverability`: Failed
  - `Homepage not hidden from search`: Passed
  - `Sitemap exists`: Failed (no snapshot de 10/11; já existe `/sitemap.xml` respondendo 200 hoje)
  - `JSON-LD structured data`: Failed (no snapshot de 10/11; já existe na home hoje)
  - `Metadata completeness`: Partial (50%) — faltavam `canonical` e `og:image` no snapshot antigo
  - `Trust anchor pages`: Failed (`/about`, `/contact`, `/privacy` >= 500 chars)
  - `Page token budget`: Passed
- **Bonus signals:** `5` positivos (`Agent mode view` 50%, `Accessible document structure` Passed, `Native interactive controls` Passed, `Accessible names on controls` Passed, `Accessibility-tree injection safety` Passed)

## 2. securityheaders.com (`2026-12-03 15:00:54 UTC`)
- **Nota (`energiaprospectar.com.br` e `www.energiaprospectar.com.br`):** `D`
- **Presentes:** `Strict-Transport-Security: max-age=63072000`
- **Ausentes:** `Content-Security-Policy`, `X-Frame-Options`, `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`
- **Upcoming (informacional):** `Cross-Origin-Embedder-Policy`, `Cross-Origin-Opener-Policy`, `Cross-Origin-Resource-Policy`
- **Informação adicional:** `access-control-allow-origin: *` (*very lax CORS policy*)

## 3. urlscan.io (Scan `01a23c59-1291-718f-a588-0f0629788234`, `2026-12-03 14:40 UTC`)
- **Veredito:** Sem classificação maliciosa (`No classification`)
- **Domínios contatados:** `1` (`energiaprospectar.com.br`) — nota: Sucuri e requisição com `Accept: text/html` também identificaram o script de borda `https://static.cloudflareinsights.com/beacon.min.js` (Cloudflare Web Analytics)
- **IPs contatados:** `172.67.192.250` / `104.21.92.116` (`AS13335 CLOUDFLARENET`)
- **Cookies:** `0`
- **Certificado TLS:** `energiaprospectar.com.br`, emissor `Let's Encrypt (YE2)`, válido de `2026-11-05` a `2027-02-03`

## 4. internet.nl (`2026-12-03 15:03 UTC`)
- **Website Test (`/site/energiaprospectar.com.br/4456425/`):** `66%`
  - **IPv6:** Passed (100%)
  - **DNSSEC:** Failed (domínio não assinado no DNS/Registro.br)
  - **HTTPS/TLS:** Failed — TLS 1.0 e TLS 1.1 habilitados na borda Cloudflare; cifras CBC/SHA1 legadas habilitadas; `CAA` ausente (warning)
  - **HTTP Security Options:** `X-Content-Type-Options` ausente (warning), `Content-Security-Policy` ausente (warning), `security.txt` ausente (warning), `X-Frame-Options` ausente (info), `Referrer-Policy` ausente (info)
  - **RPKI:** Web server Passed (`AS13335`); Name servers Failed (`NotFound` em um prefixo de NS da Cloudflare)
- **Email Test (`/mail/energiaprospectar.com.br/2116735/`):** `74%`
  - **IPv6:** Passed
  - **DNSSEC:** Failed
  - **DMARC (`v=DMARC1; p=reject;`) & SPF (`v=spf1 -all`):** Passed; Null MX (`0 .`) configurado corretamente
  - **RPKI:** Name servers Failed (`NotFound`)

## 5. Google Safe Browsing
- **Status:** `Nenhum conteúdo não seguro foi encontrado` (atualizado em `24 de nov. de 2026`)

## 6. VirusTotal (`virustotal.com/gui/domain/energiaprospectar.com.br`)
- **Detecções:** `0 / 92` (`55 Clean`, `37 Unrated`)

## 7. PageSpeed Insights (`2026-12-03 12:06:50 BRT`)
- **CrUX (Dados de campo):** Sem dados
- **Celular (Mobile):**
  - Performance: `90` | Accessibility: `97` | Best Practices: `88` | SEO: `100`
  - FCP: `0.9 s` | LCP: `0.9 s` | TBT: `0 ms` | CLS: `0` | SI: `15.7 s` (afetado por timeouts pontuais de sub-recursos no crawler PSI)
  - Acessibilidade: `target-size` (14 elementos com área/espaçamento de toque insuficiente); links idênticos `"Conversar no WhatsApp"`
  - Práticas recomendadas / Garantia e segurança: imagens com proporção/resolução incorreta sob falha de CSS no PSI; **Sem CSP estrita (Alto)**, **HSTS sem includeSubDomains/preload (Médio)**, **Sem COOP (Alto)**, **Sem XFO/frame-ancestors (Alto)**, **Sem Trusted Types (Alto)**
  - Desempenho: CSS bloqueando renderização (`140 ms`), JS legado (`24 KiB`: `14 KiB` bundle + `10.4 KiB` Cloudflare beacon), JS não usado (`116 KiB`), cache de `beacon.min.js` (`1d`)
- **Computador (Desktop):**
  - Performance: `100` | Accessibility: `97` | Best Practices: `100` | SEO: `100`
  - FCP: `0.3 s` | LCP: `0.3 s` | TBT: `20 ms` | CLS: `0` | SI: `0.9 s`
  - Acessibilidade: `color-contrast` (24 elementos com contraste insuficiente: `text-amber-600`, `text-amber-500`, `text-slate-400`, `text-emerald-600` sobre fundos claros/escuros)
  - Garantia e segurança: mesmos 5 itens de cabeçalhos de segurança ausentes
