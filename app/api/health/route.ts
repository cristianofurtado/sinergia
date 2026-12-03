import { NextResponse } from "next/server";
import { sql } from "drizzle-orm";
import { getDb } from "@/db";
import { applyPrivateApiHeaders } from "@/lib/security";

export const dynamic = "force-dynamic";

export async function GET() {
  const timestamp = new Date().toISOString();

  if (!process.env.TURSO_DATABASE_URL?.trim()) {
    return applyPrivateApiHeaders(
      NextResponse.json({ status: "ok", timestamp }, { status: 200 })
    );
  }

  try {
    await getDb().run(sql`SELECT 1`);
    return applyPrivateApiHeaders(
      NextResponse.json({ status: "ok", timestamp }, { status: 200 })
    );
  } catch {
    return applyPrivateApiHeaders(
      NextResponse.json({ status: "degraded", timestamp }, { status: 503 })
    );
  }
}
