export type EventListItem = {
  id: string;
  slug: string;
  title: string;
  categoryName: string;
  nextSessionAt: Date | null;
  minPriceKurus: number | null;
};

export type SessionView = {
  id: string;
  startsAt: Date;
  venueName: string;
  city: string;
  capacity: number;
  priceKurus: number;
};

export type EventDetail = {
  id: string;
  slug: string;
  title: string;
  description: string;
  categoryName: string;
  published: boolean;
  sessions: SessionView[];
};
