import { createContext, useContext, useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { Category, EventItem } from '../types';
import { useAuth } from './AuthContext';
import { api, errorMessage } from '../services/api';

interface EventsContextValue {
  categories: Category[];
  events: EventItem[];
  addEvent: (event: EventItem) => Promise<void>;
  updateEvent: (event: EventItem) => Promise<void>;
  addCategory: (category: Category) => Promise<void>;
  updateCategory: (category: Category) => Promise<void>;
  getCategoryName: (categoryId: string) => string;
}
const EventsContext = createContext<EventsContextValue | undefined>(undefined);
const eventPayload = (event: EventItem) => ({ title: event.title, description: event.description, categoryId: event.categoryId, startDateTime: event.startDateTime, endDateTime: event.endDateTime, venueName: event.venueName, address: event.address, images: event.images, isFree: event.isFree, ticketPrice: event.ticketPrice });
export function EventsProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const { pathname } = useLocation();
  const internal = /^\/(organizador|curador|admin)(\/|$)/.test(pathname);
  const endpoint = !internal || !user ? '/events' : user.role === 'organizer' ? '/organizer/events' : '/curation/events';
  const scope = `${user?.id ?? 'public'}:${endpoint}`;
  const [data, setData] = useState<{ scope: string; events: EventItem[]; categories: Category[] }>({ scope: '', events: [], categories: [] });
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let cancelled = false;
    setError('');
    Promise.all([api<EventItem[]>(endpoint), api<Category[]>('/categories')]).then(([events, categories]) => {
      if (!cancelled) setData({ scope, events, categories });
    }).catch(error => { if (!cancelled) setError(errorMessage(error)); });
    return () => { cancelled = true; };
  }, [scope, attempt]);
  const saveEvent = async (event: EventItem, create: boolean) => {
    const moderation = !create && user?.role !== 'organizer';
    const path = create ? '/events' : moderation ? `/events/${event.id}/${event.status === 'approved' ? 'approve' : 'reject'}` : `/events/${event.id}`;
    const body = moderation ? event.status === 'rejected' ? { reason: event.rejectionReason } : {} : eventPayload(event);
    const saved = await api<EventItem>(path, { method: create || moderation ? 'POST' : 'PATCH', body: JSON.stringify(body) });
    setData(current => current.scope !== scope ? current : { ...current, events: create ? [saved, ...current.events] : current.events.map(item => item.id === saved.id ? saved : item) });
  };
  const saveCategory = async (category: Category, create: boolean) => {
    const { id, ...body } = category;
    const saved = await api<Category>(create ? '/categories' : `/categories/${id}`, { method: create ? 'POST' : 'PATCH', body: JSON.stringify(body) });
    setData(current => ({ ...current, categories: create ? [...current.categories, saved] : current.categories.map(item => item.id === saved.id ? saved : item) }));
  };
  if (error) return <div role="alert" className="p-10 text-center"><p>{error}</p><button className="mt-4 text-brand-primary" onClick={() => setAttempt(value => value + 1)}>Tentar novamente</button></div>;
  if (data.scope !== scope) return <div role="status" className="p-10 text-center">Carregando eventos...</div>;
  return <EventsContext.Provider value={{ events: data.events, categories: data.categories, addEvent: event => saveEvent(event, true), updateEvent: event => saveEvent(event, false), addCategory: category => saveCategory(category, true), updateCategory: category => saveCategory(category, false), getCategoryName: id => data.categories.find(item => item.id === id)?.name ?? 'Outros' }}>{children}</EventsContext.Provider>;
}
export function useEvents() {
  const context = useContext(EventsContext);
  if (!context) throw new Error('useEvents must be used within EventsProvider');
  return context;
}
