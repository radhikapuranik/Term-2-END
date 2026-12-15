import { NextRequest, NextResponse } from "next/server";
import { tick } from "@/lib/tick";
export const maxDuration = 60;
export const dynamic = "force-dynamic";
export async function POST(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const r = await tick();
  return NextResponse.json(r.detail, { status: r.status });
}
