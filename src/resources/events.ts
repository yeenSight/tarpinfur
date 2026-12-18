export type EventItem = {
  documentId: string;
  Titre: string | null;
  Resume: string | null;
  Description: string | null;
  Date: string | null;
  Lieu: string | null;
  Inscription: string | null;
  Image: { url: string; alternativeText: string | null } | null;
};

type EventListResponse = {
  data: EventItem[];
  meta: { pagination: { pageCount: number } };
};

type EventResponse = {
  data: EventItem;
};

async function fetchJson<T>(url: string, signal: AbortSignal): Promise<T> {
  const response = await fetch(url, { signal });
  if (!response.ok) {
    throw new Error(`Erreur de l'API Strapi (${response.status})`);
  }
  return response.json() as Promise<T>;
}

export async function fetchEvents(signal: AbortSignal): Promise<EventItem[]> {
  const events: EventItem[] = [];
  let page = 1;
  let pageCount: number;
  do {
    const result = await fetchJson<EventListResponse>(
      `/api/events?sort=Date:asc&pagination[page]=${page}&pagination[pageSize]=100`,
      signal,
    );
    events.push(...result.data);
    pageCount = result.meta.pagination.pageCount;
    page += 1;
  } while (page <= pageCount);
  return events;
}

export async function fetchEvent(id: string, signal: AbortSignal): Promise<EventItem | null> {
  const response = await fetch(`/api/events/${encodeURIComponent(id)}?populate=Image`, { signal });
  if (response.status === 404) {
    return null;
  }
  if (!response.ok) {
    throw new Error(`Erreur de l'API Strapi (${response.status})`);
  }
  const result = await response.json() as EventResponse;
  return result.data;
}

export function formatEventDate(value: string | null): { date: string; time: string } | null {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return {
    date: date.toLocaleDateString('fr-FR', { day: '2-digit', month: 'long', year: 'numeric' }),
    time: date.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }),
  };
}
