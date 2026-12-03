# Resultados Brutos dos Scanners Web Externos (Depois) — `energiaprospectar.com.br`

Coletado em `2026-12-03` após o deploy em produção (`3e32a96`) em `https://energiaprospectar.com.br/` (verificado por host nos domínios oficiais).

## 1. MDN HTTP Observatory (`2026-12-03 15:45:13 UTC`)
- **Apex (`energiaprospectar.com.br`):** Nota **`A+`** — Pontuação **`135 / 100`** (`12/12` testes aprovados, `0` falhas)
- **WWW (`www.energiaprospectar.com.br`):** Nota **`A+`** — Pontuação **`135 / 100`** (`12/12` testes aprovados, `0` falhas)
- **Detalhamento dos 12 testes:**
  - `content-security-policy`: `pass=true`, `score_modifier=0` (`csp-implemented-with-unsafe-inline-in-style-src-only`)
  - `cookies`: `pass=null`, `score_modifier=0` (`cookies-not-found`)
  - `cross-origin-embedder-policy`: `pass=true`, `score_modifier=0` (`coep-not-implemented`)
  - `cross-origin-opener-policy`: `pass=true`, `score_modifier=+10` (`coop-implemented-with-same-origin`)
  - `cross-origin-resource-policy`: `pass=true`, `score_modifier=+10` (`corp-implemented-with-same-origin`)
  - `cross-origin-resource-sharing`: `pass=true`, `score_modifier=0` (`cross-origin-resource-sharing-not-implemented`)
  - `redirection`: `pass=true`, `score_modifier=0` (`redirection-to-https`)
  - `referrer-policy`: `pass=true`, `score_modifier=+5` (`referrer-policy-private`)
  - `strict-transport-security`: `pass=true`, `score_modifier=0` (`hsts-implemented-max-age-at-least-six-months`)
  - `subresource-integrity`: `pass=true`, `score_modifier=+5` (`sri-implemented-and-external-scripts-loaded-securely`)
  - `x-content-type-options`: `pass=true`, `score_modifier=0` (`x-content-type-options-nosniff`)
  - `x-frame-options`: `pass=true`, `score_modifier=+5` (`x-frame-options-implemented-via-csp`)

## 2. securityheaders.com (`2026-12-03 15:46:41 UTC`)
- **Apex (`https://energiaprospectar.com.br/`):** Nota **`A+`**
- **WWW (`https://www.energiaprospectar.com.br/`):** Nota **`A+`**
- **Cabeçalhos presentes (6/6):** `Content-Security-Policy`, `Permissions-Policy`, `Referrer-Policy`, `Strict-Transport-Security`, `X-Content-Type-Options`, `X-Frame-Options` (+ `Cross-Origin-Opener-Policy`, `Cross-Origin-Resource-Policy`)
- **Cabeçalhos ausentes:** Nenhum (`0`)
- **Avisos:** Nenhum (`0`)

## 3. PageSpeed Insights (`2026-12-03 12:47:05 BRT`)
- **URL do relatório:** `https://pagespeed.web.dev/analysis/https-energiaprospectar-com-br/2fcfpdqy2wpzneajy2v4zn`
- **Celular (Mobile):**
  - Desempenho: **`100`** | Acessibilidade: **`100`** | Práticas recomendadas: **`100`** | SEO: **`100`** | Navegação agêntica: **`3/3`**
  - FCP: `0.9 s` | LCP: `0.9 s` | TBT: `0 ms` | CLS: `0` | SI: `1.2 s`
- **Computador (Desktop):**
  - Desempenho: **`99`** | Acessibilidade: **`100`** | Práticas recomendadas: **`100`** | SEO: **`100`** | Navegação agêntica: **`3/3`**
  - FCP: `0.3 s` | LCP: `0.3 s` | TBT: `0 ms` | CLS: `0` | SI: `1.2 s`
- **Garantia e segurança (fora da pontuação):**
  - COOP (`same-origin`): **Aprovado**
  - Clickjacking (`XFO: DENY` + `frame-ancestors 'none'`): **Aprovado**
  - CSP contra XSS: **Médio** (apenas sugestão de fallback `'unsafe-inline'` para navegadores CSP1 antigos)
  - HSTS: **Médio** (`includeSubDomains; preload` pendente de confirmação explícita do titular)
  - Trusted Types: **Alto** (mantido intencionalmente em `Content-Security-Policy-Report-Only` para não bloquear o `beacon.min.js` da Cloudflare)

## 4. is-agentic.com (`2026-12-03 15:50 UTC` — Rescan ao vivo)
- **Nota geral:** **`93 / 100`** (*Strong technical baseline*)
- **Essential checks:** `5 / 6` aprovados (`75.6 / 80`) — `Markdown content negotiation`, `Agent-friendly 404s`, `Not blocked from AI agents`, `Redirects resolve cleanly`, `Content available without signing in` aprovados; `Content without JS` parcial (67% por razão texto/HTML 4.3% vs meta 5%).
- **Recommended for Business:** `6 / 8` aprovados (`15 / 20`) — `Sitemap`, `JSON-LD`, `Metadata completeness`, `Trust anchor pages`, `Homepage indexable`, `Token budget` aprovados.
- **Bonus signals:** `13` positivos (`llms.txt` completo, links válidos, `Sitemap freshness` 100%, `73/73` controles nativos e nomeados).

## 5. Sucuri SiteCheck (`2026-12-03 15:45:18 UTC`)
- **Nota geral:** **`A`** (`Security: A 6/6`, `Domain: A 1/1`, `TLS: A 6/6`)
- **Avisos de cabeçalhos:** `0` (todos eliminados)
- **Malware / Listas de bloqueio:** `0`

## 6. internet.nl (`https://en.internet.nl/site/energiaprospectar.com.br/4456676/`, `15:49 UTC`)
- **Website Test:** `66%` — todos os cabeçalhos HTTP verificados (`X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `HSTS: max-age=63072000`, `Referrer-Policy`, `security.txt` válido); bloqueios remanescentes restritos ao painel externo Cloudflare/Registro.br (`TLS 1.0/1.1` ativos, `DNSSEC` não assinado, `CAA` ausente).

## 7. SSL Labs, Google Safe Browsing e VirusTotal
- **SSL Labs:** `B` nos 4 IPs da borda Cloudflare (aguardando alteração manual de `Minimum TLS Version` para `TLS 1.2` no painel Cloudflare).
- **Google Safe Browsing:** `Nenhum conteúdo não seguro foi encontrado`.
- **VirusTotal:** `0 / 92` detecções (`Clean`).
