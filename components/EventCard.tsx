"use client";

import Link from "next/link";
import { formatKurus } from "@/lib/money";
import { formatDateTime } from "@/lib/dates";

type Props = {
  show: {
    slug: string;
    title: string;
    categoryName: string;
    nextSessionAt: Date | string | null;
    minPriceKurus: number | null;
  };
};

export function EventCard({ show }: Props) {
  return (
    <article className="card" data-testid="event-card">
      <p className="muted">{show.categoryName}</p>
      <h3>
        <Link href={`/events/${show.slug}`}>{show.title}</Link>
      </h3>
      <p className="muted">
        {show.nextSessionAt ? formatDateTime(show.nextSessionAt) : "Seans yok"}
        {show.minPriceKurus !== null ? ` · ${formatKurus(show.minPriceKurus)}'den başlayan` : ""}
      </p>
    </article>
  );
}
