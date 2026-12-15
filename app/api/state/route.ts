import { NextRequest, NextResponse } from "next/server";
import { getState } from "@/lib/state";
export const dynamic = "force-dynamic";
export async function GET(req: NextRequest) {
  const view = req.nextUrl.searchParams.get("view") ?? "karthik";
  const family = Number(req.nextUrl.searchParams.get("family") ?? 0) || undefined;
  try { return NextResponse.json(await getState(view, family), { headers: { "Cache-Control": "no-store" } }); }
  catch (e: any) { return NextResponse.json({ error: "state unavailable" }, { status: 503 }); }
}
