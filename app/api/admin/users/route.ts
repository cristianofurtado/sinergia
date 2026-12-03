import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { eq, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { users } from "@/db/schema";
import {
  getSessionUser,
  isRecentAuth,
  logAudit,
  revokeAllUserSessions,
  type UserRole,
} from "@/lib/auth";
import { logSecurityEvent } from "@/lib/logger";
import {
  applyPrivateApiHeaders,
  getRequestIp,
  readValidatedJson,
  verifyCsrfToken,
  verifySameOrigin,
} from "@/lib/security";

const VALID_ROLES = new Set<UserRole>(["pendente", "colaborador", "admin", "bloqueado"]);

export async function GET() {
  const correlationId = crypto.randomUUID();
  try {
    const user = await getSessionUser();
    if (!user) {
      return applyPrivateApiHeaders(NextResponse.json({ error: "Não autenticado" }, { status: 401 }));
    }
    if (user.role !== "admin") {
      return applyPrivateApiHeaders(NextResponse.json({ error: "Acesso negado" }, { status: 403 }));
    }

    const db = getDb();
    const list = await db
      .select({
        id: users.id,
        email: users.email,
        name: users.name,
        role: users.role,
        createdAt: users.createdAt,
      })
      .from(users)
      .limit(500);

    return applyPrivateApiHeaders(NextResponse.json({ users: list }));
  } catch (err) {
    logSecurityEvent({
      level: "error",
      event: "api.error",
      correlationId,
      metadata: { endpoint: "/api/admin/users", method: "GET", message: err instanceof Error ? err.message : "unknown" },
    });
    return applyPrivateApiHeaders(
      NextResponse.json({ error: "Erro interno ao listar usuários.", correlationId }, { status: 500 })
    );
  }
}

export async function PATCH(request: NextRequest) {
  const correlationId = crypto.randomUUID();
  const ip = getRequestIp(request);

  try {
    const actor = await getSessionUser();
    if (!actor) {
      return applyPrivateApiHeaders(NextResponse.json({ error: "Não autenticado" }, { status: 401 }));
    }
    if (actor.role !== "admin") {
      return applyPrivateApiHeaders(NextResponse.json({ error: "Acesso negado" }, { status: 403 }));
    }
    if (!verifySameOrigin(request) || !verifyCsrfToken(actor.sessionId, request.headers.get("x-csrf-token"))) {
      logSecurityEvent({
        level: "warn",
        event: "security.csrf_rejected",
        correlationId,
        actorId: actor.id,
        ip,
        metadata: { endpoint: "/api/admin/users", method: "PATCH" },
      });
      return applyPrivateApiHeaders(NextResponse.json({ error: "Requisição CSRF inválida" }, { status: 403 }));
    }

    // ADMIN-04: Reautenticação recente obrigatória para alterações de papéis
    if (!isRecentAuth(actor.sessionCreatedAt)) {
      return applyPrivateApiHeaders(
        NextResponse.json(
          {
            error: "Reautenticação recente necessária para alterar papéis.",
            code: "REAUTH_REQUIRED",
            reauthUrl: "/api/auth/google?reauth=1",
          },
          { status: 403 }
        )
      );
    }

    const parsed = await readValidatedJson<{ userId?: unknown; role?: unknown }>(request, {
      maxBytes: 8 * 1024,
      allowedKeys: ["userId", "role"],
    });
    if (!parsed.ok) {
      return applyPrivateApiHeaders(NextResponse.json({ error: parsed.error }, { status: parsed.status }));
    }

    const { userId, role } = parsed.data;
    if (
      typeof userId !== "string" ||
      !/^[a-zA-Z0-9_-]{1,64}$/.test(userId) ||
      typeof role !== "string" ||
      !VALID_ROLES.has(role as UserRole)
    ) {
      return applyPrivateApiHeaders(NextResponse.json({ error: "Parâmetros inválidos" }, { status: 400 }));
    }

    const targetRole = role as UserRole;
    const db = getDb();

    const targetRows = await db
      .select({ id: users.id, role: users.role, email: users.email })
      .from(users)
      .where(eq(users.id, userId))
      .limit(1);
    const targetUser = targetRows[0];
    if (!targetUser) {
      return applyPrivateApiHeaders(NextResponse.json({ error: "Usuário não encontrado" }, { status: 404 }));
    }

    if (targetUser.id === actor.id && targetRole !== "admin") {
      const adminCountRows = await db
        .select({ count: sql<number>`count(*)` })
        .from(users)
        .where(eq(users.role, "admin"));
      const adminCount = Number(adminCountRows[0]?.count ?? 0);
      if (adminCount <= 1) {
        return applyPrivateApiHeaders(
          NextResponse.json(
            { error: "O último administrador não pode rebaixar a si mesmo" },
            { status: 409 }
          )
        );
      }
    }

    await db
      .update(users)
      .set({ role: targetRole, updatedAt: new Date().toISOString() })
      .where(eq(users.id, targetUser.id));

    // AUTH-04: Revoga imediatamente sessões ativas se bloqueado, pendente ou rebaixado
    if (targetRole === "bloqueado" || targetRole === "pendente" || (targetUser.role === "admin" && targetRole !== "admin")) {
      await revokeAllUserSessions(targetUser.id);
    }

    await logAudit({
      actorId: actor.id,
      action: "role_change",
      targetType: "user",
      targetId: targetUser.id,
      metadata: { previousRole: targetUser.role, role: targetRole, ip },
    });

    logSecurityEvent({
      level: "warn",
      event: "admin.role_change_alert",
      correlationId,
      actorId: actor.id,
      ip,
      metadata: {
        targetUserId: targetUser.id,
        previousRole: targetUser.role,
        newRole: targetRole,
      },
    });

    return applyPrivateApiHeaders(NextResponse.json({ ok: true }));
  } catch (err) {
    logSecurityEvent({
      level: "error",
      event: "api.error",
      correlationId,
      ip,
      metadata: { endpoint: "/api/admin/users", method: "PATCH", message: err instanceof Error ? err.message : "unknown" },
    });
    return applyPrivateApiHeaders(
      NextResponse.json({ error: "Erro interno ao atualizar papel.", correlationId }, { status: 500 })
    );
  }
}
