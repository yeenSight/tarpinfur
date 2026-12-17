import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import DOMPurify from 'dompurify';
import { fetchEvents, formatEventDate } from '../resources/events';
import type { EventItem } from '../resources/events';

export default function Planning() {
  const [events, setEvents] = useState<EventItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    fetchEvents(controller.signal)
      .then(setEvents)
      .catch((reason: unknown) => {
        if (!controller.signal.aborted) {
          setError(reason instanceof Error ? reason.message : 'Erreur de chargement des événements');
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, []);

  return (
    <main className="events">
      <div className="content-wrapper">
        <div className="planning-list">
          {loading && <p>Chargement des événements…</p>}
          {error && <p role="alert">Impossible de charger les événements : {error}</p>}
          {!loading && !error && events.length === 0 && <p>Aucun événement publié pour le moment.</p>}
          {!loading && !error && events.map((event) => {
            const date = formatEventDate(event.Date);
            return (
              <Link key={event.documentId} to={`/planning/${encodeURIComponent(event.documentId)}`} style={{ textDecoration: 'none', color: 'inherit' }}>
                <article className="plan-card">
                  <div className="plan-content">
                    <h3>{event.Titre || 'Événement sans titre'}</h3>
                    {event.Description && (
                      <div
                        className="plan-text"
                        dangerouslySetInnerHTML={{ __html: DOMPurify.sanitize(event.Description, { USE_PROFILES: { html: true } }) }}
                      />
                    )}
                  </div>
                  {date && (
                    <div className="date-badge">
                      <div className="date-line">{date.date}</div>
                      <div className="time-line">{date.time}</div>
                    </div>
                  )}
                </article>
              </Link>
            );
          })}
        </div>
      </div>
    </main>
  );
}
