import { kurusToTl, toCsv } from "@/modules/reporting/csv";
import { occupancyReport } from "@/modules/reporting/occupancy";
import { salesReport } from "@/modules/reporting/sales";

export async function GET(req: Request) {
  const type = new URL(req.url).searchParams.get("type") ?? "sales";

  let csv: string;
  if (type === "occupancy") {
    const rows = await occupancyReport();
    csv = toCsv(rows, ["activityTitle", "venueName", "startsAt", "capacity", "sold", "held", "occupancyPercent"]);
  } else if (type === "sales") {
    const rows = (await salesReport()).map((r) => ({
      activity: r.activityTitle,
      tickets: r.ticketsSold,
      gross_tl: kurusToTl(r.grossKurus),
      discount_tl: kurusToTl(r.discountKurus),
      service_fee_tl: kurusToTl(r.serviceFeeKurus),
      vat_tl: kurusToTl(r.vatKurus),
      net_tl: kurusToTl(r.netKurus),
      early_bird: r.earlyBirdCount,
      group: r.groupCount,
    }));
    csv = toCsv(rows, [
      "activity",
      "tickets",
      "gross_tl",
      "discount_tl",
      "service_fee_tl",
      "vat_tl",
      "net_tl",
      "early_bird",
      "group",
    ]);
  } else {
    return new Response(JSON.stringify({ error: "Bilinmeyen rapor tipi" }), {
      status: 400,
      headers: { "content-type": "application/json" },
    });
  }

  return new Response(csv, {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="${type}-report.csv"`,
    },
  });
}
