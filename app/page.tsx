import { EventCard } from "@/components/EventCard";
import { listCategories, listPublishedEvents } from "@/modules/catalog/repository";
import Link from "next/link";

export const dynamic = "force-dynamic";

export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<{ category?: string }>;
}) {
  const { category } = await searchParams;
  const [events, categories] = await Promise.all([listPublishedEvents(category), listCategories()]);

  return (
    <>
      <h1>Etkinlikler</h1>
      <p>
        <Link href="/">Tümü</Link>
        {categories.map((c) => (
          <span key={c.id}>
            {" · "}
            <Link href={`/?category=${c.slug}`}>{c.name}</Link>
          </span>
        ))}
      </p>
      {events.length === 0 ? (
        <p className="muted">Bu kategoride etkinlik yok.</p>
      ) : (
        <div className="grid">
          {events.map((e) => (
            <EventCard key={e.id} show={e} />
          ))}
        </div>
      )}
    </>
  );
}
