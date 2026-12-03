import { test, expect } from "@playwright/test";

const PUBLIC_PAGES = ["/", "/sobre", "/contato", "/privacidade", "/login", "/logos"] as const;

test.describe("Security Hardening & Audit Verification", () => {
  test("CORE-04 & CORE-05: Security headers, CORP, Trusted Types report-only and strict nonce CSP", async ({
    request,
  }) => {
    const res = await request.get("/", { headers: { Accept: "text/html" } });
    expect(res.status()).toBe(200);

    const headers = res.headers();
    expect(headers["x-powered-by"]).toBeUndefined();
    expect(headers["strict-transport-security"]).toBe("max-age=63072000");
    expect(headers["x-content-type-options"]).toBe("nosniff");
    expect(headers["x-frame-options"]).toBe("DENY");
    expect(headers["referrer-policy"]).toBe("strict-origin-when-cross-origin");
    expect(headers["permissions-policy"]).toContain("camera=()");
    expect(headers["permissions-policy"]).toContain("geolocation=()");
    expect(headers["cross-origin-opener-policy"]).toBe("same-origin");
    expect(headers["cross-origin-resource-policy"]).toBe("same-origin");
    expect(headers["content-security-policy-report-only"]).toContain(
      "require-trusted-types-for 'script'"
    );

    const csp = headers["content-security-policy"] ?? "";
    expect(csp).toContain("default-src 'self'");
    expect(csp).toContain("object-src 'none'");
    expect(csp).toContain("base-uri 'self'");
    expect(csp).toContain("form-action 'self'");
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).toContain("https://cloudflareinsights.com");

    const scriptSrcMatch = csp.match(/script-src\s+([^;]+)/i);
    expect(scriptSrcMatch).not.toBeNull();
    const scriptSrc = scriptSrcMatch![1];
    expect(scriptSrc).toContain("'nonce-");
    expect(scriptSrc).toContain("'strict-dynamic'");
    expect(scriptSrc).not.toContain("'unsafe-inline'");
    expect(scriptSrc).not.toContain("'unsafe-eval'");

    const ogRes = await request.get("/opengraph-image");
    expect(ogRes.status()).toBe(200);
    expect(ogRes.headers()["cross-origin-resource-policy"]).toBe("cross-origin");
  });

  test("RFC 9116 security.txt is publicly accessible while sensitive dotfiles return 404", async ({
    request,
  }) => {
    const secTxt = await request.get("/.well-known/security.txt");
    expect(secTxt.status()).toBe(200);
    const secBody = await secTxt.text();
    expect(secBody).toContain("Contact: https://energiaprospectar.com.br/contato");
    expect(secBody).toContain("Expires:");

    for (const path of ["/.git/config", "/.env", "/.env.local", "/backup.sql", "/dump.bak"]) {
      const res = await request.get(path);
      expect(res.status()).toBe(404);
      const body = await res.text();
      expect(body).not.toContain("TURSO_AUTH_TOKEN");
      expect(body).not.toContain("[core]");
    }
  });

  test("www host redirects permanently with 301 to canonical apex domain", async ({ request }) => {
    const res = await request.get("/sobre?ref=test", {
      headers: { Host: "www.energiaprospectar.com.br" },
      maxRedirects: 0,
    });
    expect(res.status()).toBe(301);
    expect(res.headers()["location"]).toBe("https://energiaprospectar.com.br/sobre?ref=test");
  });

  test("CORE-02 & ADMIN-04: Sensitive routes emit no-store, private and noindex", async ({
    request,
  }) => {
    for (const path of ["/login", "/api/health"]) {
      const res = await request.get(path);
      const headers = res.headers();
      expect(headers["cache-control"]).toContain("no-store");
      expect(headers["cache-control"]).toContain("private");
      expect(headers["x-robots-tag"]).toBe("noindex, nofollow");
    }
  });

  test("OBS-05: Health check responds 200 without internal leaks", async ({ request }) => {
    const res = await request.get("/api/health");
    expect(res.status()).toBe(200);
    const json = (await res.json()) as { status?: string; timestamp?: string };
    expect(json.status).toBe("ok");
    expect(typeof json.timestamp).toBe("string");
  });

  test("API-01 & AUTH-06: Protected APIs and /api/media/[id] reject unauthenticated requests cleanly", async ({
    request,
  }) => {
    const mediaRes = await request.get("/api/media/00000000-0000-4000-8000-000000000000");
    expect(mediaRes.status()).toBe(401);

    const logoutRes = await request.post("/api/auth/logout", {
      headers: { Origin: "https://atacante.exemplo" },
    });
    expect(logoutRes.status()).toBe(403);

    const patchUsersRes = await request.patch("/api/admin/users", {
      data: { userId: "123", role: "admin" },
    });
    expect(patchUsersRes.status()).toBe(401);
  });

  for (const route of PUBLIC_PAGES) {
    test(`All public pages (${route}) render with zero CSP/Trusted Types violations or console errors`, async ({
      page,
    }) => {
      const errors: string[] = [];
      page.on("pageerror", (err) => errors.push(`pageerror: ${err.message}`));
      page.on("console", (msg) => {
        if (msg.type() === "error") {
          errors.push(`console.error: ${msg.text()}`);
        }
      });

      const res = await page.goto(route, { waitUntil: "networkidle" });
      expect(res?.status()).toBe(200);
      await expect(page.locator("h1").first()).toBeVisible();

      if (route === "/") {
        // Exercise client-side interactive widgets (Simulator search + Ecosystem tabs)
        const searchInput = page.getByLabel("Buscar estado ou distribuidora");
        await searchInput.fill("CEMIG");
        await expect(page.getByText("CEMIG MG")).toBeVisible();
        await searchInput.fill("");

        await page.getByRole("button", { name: /Mercado Livre/i }).click();
        await expect(page.getByText(/Economia de até 30% para empresas/i)).toBeVisible();

        const waLinks = await page.locator('a[href^="https://wa.me/"]').count();
        expect(waLinks).toBeGreaterThan(5);
      }

      expect(errors).toEqual([]);
    });
  }
});
