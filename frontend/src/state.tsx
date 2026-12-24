/* eslint-disable react-refresh/only-export-components */
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { CheckCircle2 } from 'lucide-react';
import { ApiError, api, errorText, type Me, type Signal } from './api';

type State = {
  me: Me | null;
  /** Set when we could not find out whether the visitor is signed in. */
  error: string;
  loading: boolean;
  setMe: (me: Me | null) => void;
  /** Goes up whenever server data may have changed; useFetch reloads on it. */
  version: number;
  refresh: () => void;
  /** Briefly confirms that something worked. */
  toast: (message: string) => void;
};

/** Live messages that pages listen for: `signal` for calls, `instant` when someone accepts a call for help. */
export const live = new EventTarget();
export type InstantMatch = { room: string; name: string };

const Context = createContext<State | null>(null);

export function useApp() {
  const state = useContext(Context);
  if (!state) throw new Error('useApp must be used inside AppProvider');
  return state;
}

/** The signed-in user. Only for pages behind the sign-in check. */
export function useMe() {
  const { me } = useApp();
  if (!me) throw new Error('useMe needs a signed-in user');
  return me;
}

export function AppProvider({ children }: { children: ReactNode }) {
  const [me, setMe] = useState<Me | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [version, setVersion] = useState(0);
  const refresh = useCallback(() => setVersion((v) => v + 1), []);
  const [message, setMessage] = useState<{ text: string } | null>(null);
  const toast = useCallback((text: string) => setMessage({ text }), []);
  useEffect(() => {
    if (!message) return;
    const timer = setTimeout(() => setMessage(null), 5000);
    return () => clearTimeout(timer);
  }, [message]);

  useEffect(() => {
    let current = true;
    api<Me>('GET', '/me')
      .then((user) => { if (current) { setMe(user); setError(''); } })
      .catch((err) => {
        if (!current) return;
        if (err instanceof ApiError && err.status === 401) { setMe(null); setError(''); }
        else setError(errorText(err));
      })
      .finally(() => { if (current) setLoading(false); });
    return () => { current = false; };
  }, [version]);

  const userId = me?.id;
  useEffect(() => {
    if (!userId) return;
    let events: EventSource;
    let dropped = false;
    const connect = () => {
      events = new EventSource('/api/events');
      events.onmessage = (e) => {
        const message = JSON.parse(e.data) as { type: string } & Signal & InstantMatch;
        if (message.type === 'signal' || message.type === 'instant') live.dispatchEvent(new CustomEvent(message.type, { detail: message }));
        if (message.type !== 'signal') refresh();
      };
      events.onerror = () => { dropped = true; };
      // After a dropped connection, catch up on anything missed.
      events.onopen = () => { if (dropped) refresh(); dropped = false; };
    };
    // Browsers keep a page you left suspended with its connection open. A few of those use up every connection allowed.
    const leave = () => events.close();
    const back = (e: PageTransitionEvent) => { if (e.persisted) { connect(); refresh(); } };
    connect();
    window.addEventListener('pagehide', leave);
    window.addEventListener('pageshow', back);
    return () => {
      events.close();
      window.removeEventListener('pagehide', leave);
      window.removeEventListener('pageshow', back);
    };
  }, [userId, refresh]);

  return (
    <Context.Provider value={{ me, error, loading, setMe, version, refresh, toast }}>
      {children}
      <div role="status" className={`pointer-events-none fixed inset-x-4 z-50 flex justify-center ${window.location.pathname.startsWith('/call/') ? 'bottom-28' : 'bottom-20 lg:bottom-6'}`}>
        {message && (
          <p className="flex items-center gap-2 rounded-lg bg-gray-900 dark:bg-gray-200 px-4 py-3 text-sm font-medium text-white shadow-lg">
            <CheckCircle2 aria-hidden className="h-5 w-5 shrink-0 text-green-400" />{message.text}
          </p>
        )}
      </div>
    </Context.Provider>
  );
}

export function useTitle(title: string) {
  useEffect(() => { document.title = `${title} | SkillBridge`; }, [title]);
}

/** The current time, kept fresh so buttons appear and disappear when they should. */
export function useNow(everyMs = 20000) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), everyMs);
    return () => clearInterval(timer);
  }, [everyMs]);
  return now;
}

/** Loads data and keeps it fresh as live updates arrive. */
export function useFetch<T>(path: string) {
  const { version } = useApp();
  const [state, setState] = useState<{ path: string; data?: T; error?: string }>({ path });
  useEffect(() => {
    let current = true;
    api<T>('GET', path)
      .then((data) => { if (current) setState({ path, data }); })
      .catch((err) => {
        // Keep showing what we have if only a background reload failed.
        if (current) setState((s) => (s.path === path && s.data ? s : { path, error: errorText(err) }));
      });
    return () => { current = false; };
  }, [path, version]);
  return state.path === path ? { data: state.data, error: state.error } : { data: undefined, error: undefined };
}

/** Runs a change on the server, tracking progress and errors, then refreshes the page's data. */
export function useAction() {
  const { refresh, toast } = useApp();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const running = useRef(false);
  const run = useCallback(async (fn: () => Promise<unknown>, success?: string) => {
    if (running.current) return false;
    running.current = true;
    setBusy(true);
    setError('');
    try {
      await fn();
      refresh();
      if (success) toast(success);
      return true;
    } catch (err) {
      setError(errorText(err));
      return false;
    } finally {
      running.current = false;
      setBusy(false);
    }
  }, [refresh, toast]);
  return { busy, error, run };
}
