"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

type Option = { id: string; name: string; capacity?: number };

export default function NewEventPage() {
  const router = useRouter();
  const [categories, setCategories] = useState<Option[]>([]);
  const [venues, setVenues] = useState<Option[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    Promise.all([fetch("/api/categories").then((r) => r.json()), fetch("/api/venues").then((r) => r.json())]).then(
      ([c, v]) => {
        setCategories(c as Option[]);
        setVenues(v as Option[]);
      },
    );
  }, []);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const venueId = String(f.get("venueId"));
    const capacity = Number(f.get("capacity"));
    const venue = venues.find((v) => v.id === venueId);

    // İş kuralı istemcide: kontenjan mekan kapasitesini aşamaz
    if (venue?.capacity !== undefined && capacity > venue.capacity) {
      setError(`Kontenjan mekan kapasitesini (${venue.capacity}) aşamaz`);
      return;
    }
    // Fiyat TL olarak giriliyor, kuruşa çevriliyor
    const priceKurus = Math.round(Number(String(f.get("price")).replace(",", ".")) * 100);

    setSaving(true);
    setError(null);
    const res = await fetch("/api/events", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        title: f.get("title"),
        description: f.get("description"),
        categoryId: f.get("categoryId"),
        published: f.get("published") === "on",
        sessions: [
          {
            venueId,
            startsAt: new Date(String(f.get("startsAt"))).toISOString(),
            capacity,
            priceKurus,
          },
        ],
      }),
    });
    setSaving(false);
    if (!res.ok) {
      const data = await res.json();
      setError(data.error ?? "Kaydedilemedi");
      return;
    }
    router.push("/admin");
  }

  return (
    <>
      <h1>Yeni etkinlik</h1>
      <form className="stack" onSubmit={onSubmit}>
        <label>
          Başlık
          <input name="title" required minLength={3} />
        </label>
        <label>
          Açıklama
          <textarea name="description" required />
        </label>
        <label>
          Kategori
          <select name="categoryId" required>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          Mekan
          <select name="venueId" required>
            {venues.map((v) => (
              <option key={v.id} value={v.id}>
                {v.name} ({v.capacity})
              </option>
            ))}
          </select>
        </label>
        <label>
          Seans tarihi
          <input name="startsAt" type="datetime-local" required />
        </label>
        <label>
          Kontenjan
          <input name="capacity" type="number" min={1} required />
        </label>
        <label>
          Fiyat (TL)
          <input name="price" required />
        </label>
        <label>
          <span>
            <input name="published" type="checkbox" defaultChecked /> Yayında
          </span>
        </label>
        {error && <p className="error">{error}</p>}
        <button type="submit" disabled={saving}>
          Kaydet
        </button>
      </form>
    </>
  );
}
