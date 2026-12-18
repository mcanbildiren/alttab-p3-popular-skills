"use client";

import { useEffect, useState } from "react";
import { formatKurus } from "@/lib/money";
import { formatDateTime } from "@/lib/dates";

type SalesRow = {
  activityId: string;
  activityTitle: string;
  ticketsSold: number;
  grossKurus: number;
  discountKurus: number;
  serviceFeeKurus: number;
  vatKurus: number;
  netKurus: number;
  earlyBirdCount: number;
  groupCount: number;
};

type OccRow = {
  sessionId: string;
  activityTitle: string;
  venueName: string;
  startsAt: string;
  capacity: number;
  sold: number;
  held: number;
  occupancyPercent: number;
};

export default function ReportsPage() {
  const [sales, setSales] = useState<SalesRow[]>([]);
  const [occupancy, setOccupancy] = useState<OccRow[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([
      fetch("/api/reports/sales").then((r) => r.json()),
      fetch("/api/reports/occupancy").then((r) => r.json()),
    ]).then(([s, o]) => {
      setSales((s as { rows: SalesRow[] }).rows);
      setOccupancy(o as OccRow[]);
      setLoading(false);
    });
  }, []);

  // İş kuralları istemcide hesaplanıyor
  const totalGross = sales.reduce((a, r) => a + r.grossKurus, 0);
  const totalTickets = sales.reduce((a, r) => a + r.ticketsSold, 0);
  const avgTicket = totalTickets ? Math.round(totalGross / totalTickets) : 0;
  const platformShare = sales.reduce((a, r) => a + Math.round(r.serviceFeeKurus * 1.2), 0);

  if (loading) return <p className="muted">Yükleniyor…</p>;

  return (
    <>
      <h1>Raporlar</h1>
      <p>
        <a href="/api/reports/export?type=sales">Satış CSV</a> ·{" "}
        <a href="/api/reports/export?type=occupancy">Doluluk CSV</a>
      </p>

      <div className="grid">
        <div className="card">
          <p className="muted">Toplam ciro</p>
          <strong data-testid="total-gross">{formatKurus(totalGross)}</strong>
        </div>
        <div className="card">
          <p className="muted">Satılan bilet</p>
          <strong data-testid="total-tickets">{totalTickets}</strong>
        </div>
        <div className="card">
          <p className="muted">Ortalama bilet (KDV dahil)</p>
          <strong>{formatKurus(avgTicket)}</strong>
        </div>
        <div className="card">
          <p className="muted">Platform payı (hizmet bedeli + KDV)</p>
          <strong>{formatKurus(platformShare)}</strong>
        </div>
      </div>

      <h2>Satış</h2>
      <table>
        <thead>
          <tr>
            <th>Etkinlik</th>
            <th>Bilet</th>
            <th>Brüt</th>
            <th>İndirim</th>
            <th>KDV</th>
            <th>Net</th>
            <th>Erken / Grup</th>
          </tr>
        </thead>
        <tbody>
          {sales.map((r) => (
            <tr key={r.activityId} data-testid="sales-row">
              <td>{r.activityTitle}</td>
              <td>{r.ticketsSold}</td>
              <td>{formatKurus(r.grossKurus)}</td>
              <td>{formatKurus(r.discountKurus)}</td>
              <td>{formatKurus(r.vatKurus)}</td>
              <td>{formatKurus(r.netKurus)}</td>
              <td>
                {r.earlyBirdCount} / {r.groupCount}
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      <h2>Doluluk</h2>
      <table>
        <thead>
          <tr>
            <th>Etkinlik</th>
            <th>Seans</th>
            <th>Satılan / Kontenjan</th>
            <th>Doluluk</th>
          </tr>
        </thead>
        <tbody>
          {occupancy.map((o) => (
            <tr key={o.sessionId}>
              <td>{o.activityTitle}</td>
              <td>
                {formatDateTime(o.startsAt)} · {o.venueName}
              </td>
              <td>
                {o.sold} / {o.capacity}
                {o.held > 0 ? ` (+${o.held} tutuluyor)` : ""}
              </td>
              <td>
                <span
                  className={`badge ${o.occupancyPercent >= 90 ? "high" : o.occupancyPercent >= 50 ? "mid" : "low"}`}
                >
                  %{o.occupancyPercent}{" "}
                  {o.occupancyPercent >= 90 ? "Tükenmek üzere" : o.occupancyPercent >= 50 ? "İyi" : "Düşük"}
                </span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}
