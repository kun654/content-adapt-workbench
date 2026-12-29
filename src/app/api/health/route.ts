import { sql } from "drizzle-orm";
import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const HEADERS = { "Cache-Control": "no-store" };

export async function GET() {
  try {
    const db = await getDb();
    db.get(sql`select 1 as ok`);
    return NextResponse.json({ status: "ok", database: "ok" }, { headers: HEADERS });
  } catch {
    return NextResponse.json(
      { status: "error", database: "error" },
      { status: 503, headers: HEADERS },
    );
  }
}
