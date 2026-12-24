import { useEffect, useLayoutEffect, useRef, useState, type FormEvent } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Send } from 'lucide-react';
import { api, errorText, type Conversation, type Message } from '../api';
import { useAction, useFetch, useTitle } from '../state';
import { shortTime } from '../format';
import { Avatar, Empty, ErrorNote, Pending, PersonLink } from '../ui';

export default function Messages() {
  useTitle('Messages');
  const { id } = useParams();
  const { data, error } = useFetch<Conversation[]>('/conversations');
  return (
    <div className="grid h-[calc(100dvh-11.5rem)] min-h-96 gap-4 sm:h-[calc(100dvh-12rem)] md:grid-cols-[20rem_1fr] lg:h-[calc(100dvh-9rem)]">
      <section className={`min-h-0 flex-col ${id ? 'hidden md:flex' : 'flex'}`}>
        <h1 className="mb-4 text-2xl font-semibold">Messages</h1>
        {!data ? <Pending error={error} /> : data.length === 0 ? <Empty title="No messages yet"><Link to="/discover" className="link">Find someone</Link> and say hello.</Empty> : (
          <ul className="min-h-0 flex-1 overflow-y-auto rounded-xl border border-gray-200 bg-white shadow-card">
            {data.map((c) => (
              <li key={c.id} className="border-b border-gray-100 last:border-0">
                <Link to={`/messages/${c.id}`} aria-current={String(c.id) === id ? 'page' : undefined} className={`flex items-center gap-3 px-3 py-3 ${String(c.id) === id ? 'bg-brand-50' : 'hover:bg-gray-50'}`}>
                  <Avatar name={c.name} photo={c.photo} size="sm" />
                  <span className="min-w-0 flex-1">
                    <span className="flex justify-between gap-2"><span className="truncate text-sm font-semibold">{c.name}</span><span className="shrink-0 text-xs text-gray-600">{shortTime(c.createdAt)}</span></span>
                    <span className={`block truncate text-sm ${c.unread ? 'font-semibold text-gray-900' : 'text-gray-600'}`}>{c.mine ? 'You: ' : ''}{c.body}</span>
                  </span>
                  {c.unread > 0 && <span aria-label={`${c.unread} unread`} className="rounded-full bg-brand-600 px-1.5 text-xs font-bold text-white">{c.unread}</span>}
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
      {id ? <Thread key={id} id={id} /> : <div className="hidden place-items-center rounded-xl border border-dashed border-gray-300 bg-white text-gray-600 md:grid">Choose a conversation</div>}
    </div>
  );
}

type Page = { user: { id: number; name: string; photo: string | null }; canSend: boolean; messages: Message[]; more: boolean };

function Thread({ id }: { id: string }) {
  const path = `/messages/${encodeURIComponent(id)}`;
  const { data, error } = useFetch<Page>(path);
  const [older, setOlder] = useState<{ messages: Message[]; more: boolean } | null>(null);
  const [olderError, setOlderError] = useState('');
  const [body, setBody] = useState('');
  const { busy, error: sendError, run } = useAction();
  const scroller = useRef<HTMLDivElement>(null);

  // Older pages are loaded once; the newest page is refreshed live. Merge them by id.
  const byId = new Map([...(older?.messages ?? []), ...(data?.messages ?? [])].map((m) => [m.id, m]));
  const messages = [...byId.values()].sort((a, b) => a.id - b.id);
  const lastId = messages.at(-1)?.id;
  const more = older ? older.more : data?.more;

  useLayoutEffect(() => { scroller.current?.scrollTo(0, scroller.current.scrollHeight); }, [lastId]);
  useEffect(() => {
    if (!lastId) return;
    const markRead = () => { if (!document.hidden) api('POST', `${path}/read`).catch(() => {}); };
    markRead();
    document.addEventListener('visibilitychange', markRead);
    return () => document.removeEventListener('visibilitychange', markRead);
  }, [path, lastId]);

  const loadOlder = async () => {
    setOlderError('');
    try {
      const page = await api<Page>('GET', `${path}?before=${messages[0].id}`);
      // Keep what is on screen too: it may fall out of the newest page as messages arrive.
      setOlder({ messages: [...page.messages, ...messages], more: page.more });
    } catch (err) {
      setOlderError(errorText(err));
    }
  };

  const send = async (e?: FormEvent) => {
    e?.preventDefault();
    const text = body.trim();
    if (text && await run(() => api('POST', path, { body: text }))) setBody('');
  };

  if (!data) return <Pending error={error} />;
  return (
    <section aria-label={`Conversation with ${data.user.name}`} className="flex min-h-0 min-w-0 flex-col rounded-xl border border-gray-200 bg-white shadow-card">
      <header className="flex items-center gap-3 border-b border-gray-200 px-4 py-3">
        <Link to="/messages" aria-label="All messages" className="rounded p-1 hover:bg-gray-100 md:hidden"><ArrowLeft className="h-5 w-5" /></Link>
        <Avatar name={data.user.name} photo={data.user.photo} size="sm" /><PersonLink id={data.user.id} name={data.user.name} />
      </header>
      <div ref={scroller} className="min-h-0 flex-1 space-y-2 overflow-y-auto p-4" role="log" aria-live="polite">
        {more && <div className="text-center"><button className="btn-plain" onClick={loadOlder}>Show older messages</button></div>}
        <ErrorNote>{olderError}</ErrorNote>
        {messages.length === 0 && data.canSend && <p className="py-8 text-center text-gray-600">Say hello to {data.user.name}.</p>}
        {messages.map((m) => (
          <div key={m.id} className={`flex ${m.mine ? 'justify-end' : ''}`}>
            <div className={`max-w-[80%] rounded-2xl px-4 py-2.5 ${m.mine ? 'bg-brand-600 text-white' : 'bg-gray-100'}`}>
              <p className="whitespace-pre-line break-words">{m.body}</p>
              <p className={`text-right text-xs ${m.mine ? 'text-white/90' : 'text-gray-600'}`}>{shortTime(m.createdAt)}</p>
            </div>
          </div>
        ))}
      </div>
      {!data.canSend ? <p className="border-t border-gray-200 p-4 text-center text-sm text-gray-600">You can't message each other any more.</p> : <form onSubmit={send} className="space-y-2 border-t border-gray-200 p-3">
        <ErrorNote>{sendError}</ErrorNote>
        <div className="flex items-end gap-2">
          <textarea aria-label="Message" rows={1} maxLength={2000} className="input max-h-40 resize-none [field-sizing:content]" placeholder="Write a message" value={body} onChange={(e) => setBody(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); send(); } }} />
          <button className="btn-primary" aria-label="Send" disabled={busy || !body.trim()}><Send className="h-5 w-5" /></button>
        </div>
      </form>}
    </section>
  );
}
