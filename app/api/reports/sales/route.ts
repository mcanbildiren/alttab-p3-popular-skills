import { NextResponse } from "next/server";
import { salesReport, salesTotals } from "@/modules/reporting/sales";

export async function GET(req: Request) {
  const params = new URL(req.url).searchParams;
  const from = params.get("from");
  const to = params.get("to");
  if ((from && isNaN(Date.parse(from))) || (to && isNaN(Date.parse(to)))) {
    return NextResponse.json({ error: "Geçersiz tarih" }, { status: 400 });
  }
  const rows = await salesReport({
    from: from ? new Date(from) : undefined,
    to: to ? new Date(to) : undefined,
  });
  return NextResponse.json({ rows, totals: salesTotals(rows) });
}
