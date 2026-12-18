"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

type AdminActivity = {
  id: string;
  slug: string;
  title: string;
  published: boolean;
  category: { name: string };
  _count: { sessions: number };
};

export default function AdminHome() {
  const [activities, setActivities] = useState<AdminActivity[] | null>(null);

  useEffect(() => {
    fetch("/api/events?all=1")
      .then((r) => r.json())
      .then((data) => setActivities(data as AdminActivity[]));
  }, []);

  return (
    <>
      <h1>Yönetim</h1>
      <p>
        <Link href="/admin/events/new">+ Yeni etkinlik</Link> · <Link href="/admin/reports">Raporlar</Link>
      </p>
      {!activities ? (
        <p className="muted">Yükleniyor…</p>
      ) : (
        <table>
          <thead>
            <tr>
              <th>Başlık</th>
              <th>Kategori</th>
              <th>Seans</th>
              <th>Durum</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {activities.map((a) => (
              <tr key={a.id} data-testid="admin-event-row">
                <td>{a.title}</td>
                <td>{a.category.name}</td>
                <td>{a._count.sessions}</td>
                <td>{a.published ? "Yayında" : "Taslak"}</td>
                <td>
                  <Link href={`/admin/events/${a.id}/edit`}>Düzenle</Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </>
  );
}
