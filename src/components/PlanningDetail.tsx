import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import DOMPurify from 'dompurify';
import { fetchEvent, formatEventDate } from '../resources/events';
import type { EventItem } from '../resources/events';

function registrationUrl(value: string | null): string | null {
  if (!value) return null;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.href : null;
  } catch {
    return null;
  }
}

export default function PlanningDetail() {
  const { id } = useParams();
  const [event, setEvent] = useState<EventItem | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    setEvent(null);
    setError(null);
    setLoading(true);
    if (!id) {
      setLoading(false);
      return () => controller.abort();
    }
    fetchEvent(id, controller.signal)
      .then(setEvent)
      .catch((reason: unknown) => {
        if (!controller.signal.aborted) {
          setError(reason instanceof Error ? reason.message : "Erreur de chargement de l'événement");
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [id]);

  const date = formatEventDate(event?.Date ?? null);
  const inscription = registrationUrl(event?.Inscription ?? null);

  return (
    <main className="events">
      <div className="content-wrapper">
        <div className="text-block">
          <div className="text-block-content">
            {event?.Image && (
              <div><img src={event.Image.url} alt={event.Image.alternativeText || event.Titre || 'Événement'} className="mascotte" /></div>
            )}
            <div className="text-content">
              {loading && <p>Chargement de l'événement…</p>}
              {error && <p role="alert">Impossible de charger l'événement : {error}</p>}
              {!loading && !error && !event && <h2>Événement introuvable</h2>}
              {!loading && !error && event && (
                <>
                  <h2>{date ? `${date.date} • ${date.time} - ` : ''}{event.Titre || 'Événement sans titre'}</h2>
                  <a href={event.Lieu ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(event.Lieu)}` : undefined} target="_blank" rel="noopener noreferrer">{event.Lieu && <p><strong>Lieu :</strong> {event.Lieu}</p>}</a>
                  {event.Description && (
                    <div
                      className="event-description"
                      dangerouslySetInnerHTML={{ __html: DOMPurify.sanitize(event.Description, { USE_PROFILES: { html: true } }) }}
                    />
                  )}
                  {event.Inscription && (
                    <p>
                      <strong>Inscription :</strong>{' '}
                      {inscription
                        ? <a href={inscription} target="_blank" rel="noopener noreferrer">S'inscrire</a>
                        : event.Inscription}
                    </p>
                  )}
                </>
              )}
              <p><Link to="/planning" className="button-link">Retour au planning</Link></p>
            </div>
          </div>
        </div>
      </div>
    </main>
  );
}
