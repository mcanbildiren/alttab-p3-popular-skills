"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";

type Show = { id: string; title: string; description: string; published: boolean };

export default function EditEventPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const [show, setShow] = useState<Show | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch(`/api/events/${id}`)
      .then((r) => r.json())
      .then((d) => setShow(d as Show));
  }, [id]);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const res = await fetch(`/api/events/${id}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        title: f.get("title"),
        description: f.get("description"),
        published: f.get("published") === "on",
      }),
    });
    if (!res.ok) {
      setError(((await res.json()) as { error: string }).error);
      return;
    }
    router.push("/admin");
  }

  if (!show) return <p className="muted">Yükleniyor…</p>;

  return (
    <>
      <h1>Etkinliği düzenle</h1>
      <form className="stack" onSubmit={onSubmit}>
        <label>
          Başlık
          <input name="title" defaultValue={show.title} />
        </label>
        <label>
          Açıklama
          <textarea name="description" defaultValue={show.description} />
        </label>
        <label>
          <span>
            <input name="published" type="checkbox" defaultChecked={show.published} /> Yayında
          </span>
        </label>
        {error && <p className="error">{error}</p>}
        <button type="submit">Kaydet</button>
      </form>
    </>
  );
}
