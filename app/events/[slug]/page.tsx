import { notFound } from "next/navigation";
import { BookingForm } from "@/components/BookingForm";
import { getEventBySlug } from "@/modules/catalog/repository";
import { formatDateTime } from "@/lib/dates";
import { formatKurus } from "@/lib/money";

export const dynamic = "force-dynamic";

function isUpcoming(startsAt: Date) {
  return startsAt.getTime() > Date.now();
}

export default async function EventPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const event = await getEventBySlug(slug);
  if (!event || !event.published) notFound();

  const upcoming = event.sessions.filter((s) => isUpcoming(s.startsAt));

  return (
    <>
      <p className="muted">{event.categoryName}</p>
      <h1>{event.title}</h1>
      <p>{event.description}</p>

      <h2>Seanslar</h2>
      <table>
        <thead>
          <tr>
            <th>Tarih</th>
            <th>Mekan</th>
            <th>Fiyat</th>
          </tr>
        </thead>
        <tbody>
          {event.sessions.map((s) => (
            <tr key={s.id}>
              <td>{formatDateTime(s.startsAt)}</td>
              <td>
                {s.venueName}, {s.city}
              </td>
              <td>{formatKurus(s.priceKurus)}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <h2>Bilet al</h2>
      {upcoming.length === 0 ? (
        <p className="muted">Satışta seans yok.</p>
      ) : (
        <BookingForm
          sessions={upcoming.map((s) => ({
            id: s.id,
            label: `${formatDateTime(s.startsAt)} · ${s.venueName}`,
          }))}
        />
      )}
    </>
  );
}
