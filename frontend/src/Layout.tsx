import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  Bell, CalendarDays, CircleDot, Presentation, TrendingUp, Coins, HandHelping, Home, LogOut, MailWarning, Moon, MessageSquare, Search, Settings, ShieldCheck, Sun, User, Users,
} from 'lucide-react';
import { api, type Me, type Notification } from './api';
import { useAction, useFetch, useMe } from './state';
import { setTheme, useTheme } from './theme';
import { plural, shortTime } from './format';
import { Avatar, ErrorNote, Logo, Pending } from './ui';
import { Popover, menuItem } from './Menu';
import { InstantBar } from './Instant';

const LINKS = [
  { to: '/', label: 'Home', icon: Home },
  { to: '/discover', label: 'Find people', short: 'People', icon: Users },
  { to: '/requests', label: 'Help requests', short: 'Requests', icon: HandHelping },
  { to: '/sessions', label: 'Sessions', icon: CalendarDays },
  { to: '/messages', label: 'Messages', icon: MessageSquare },
];

/** Everything beyond the five main pages. On phones these live in the account menu. */
function moreLinks(me: Me) {
  return [
    { to: '/classes', label: 'Group classes', icon: Presentation },
    { to: '/circles', label: 'Skill circles', icon: CircleDot },
    { to: '/demand', label: 'Skills in demand', icon: TrendingUp },
    { to: '/credits', label: 'Credits', icon: Coins },
    ...(me.adminTasks !== null ? [{ to: '/admin', label: 'Admin', icon: ShieldCheck }] : []),
  ];
}

export default function Layout({ children }: { children: ReactNode }) {
  const me = useMe();
  const count = (to: string) => (to === '/messages' ? me.unreadMessages : to === '/admin' ? me.adminTasks ?? 0 : 0);
  const side = [...LINKS, ...moreLinks(me)];

  return (
    <div className="min-h-screen lg:pl-60">
      <a href="#main" className="sr-only z-50 rounded-lg bg-white px-4 py-2 font-semibold focus:not-sr-only focus:fixed focus:left-4 focus:top-3">Skip to content</a>

      <aside className="fixed inset-y-0 left-0 hidden w-60 flex-col border-r border-gray-200 bg-white lg:flex">
        <div className="flex h-16 items-center px-5"><Logo /></div>
        <nav aria-label="Main" className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
          {side.map(({ to, label, icon: Icon }) => (
            <NavLink key={to} to={to} end={to === '/'}
              className={({ isActive }) => `flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ${isActive ? 'bg-brand-50 text-brand-700' : 'text-gray-700 hover:bg-gray-100 hover:text-gray-900'}`}>
              <Icon aria-hidden className="h-5 w-5 shrink-0" />{label}<Count n={count(to)} />
            </NavLink>
          ))}
        </nav>
        <div className="border-t border-gray-200 px-6 py-4 text-xs text-gray-600"><LegalLinks /></div>
      </aside>

      <header className="sticky top-0 z-20 border-b border-gray-200 bg-white">
        <div className="mx-auto flex h-16 max-w-6xl items-center gap-2 px-4 sm:px-6">
          <div className="lg:hidden"><Logo /></div>
          <SearchBox />
          <div className="ml-auto flex items-center gap-1 sm:gap-2">
            <Link to="/credits" aria-label={plural(me.credits, 'credit')} title="Your credits" className="flex min-h-10 items-center gap-1.5 rounded-lg px-2.5 text-sm font-semibold text-gray-800 hover:bg-gray-100">
              <Coins aria-hidden className="h-5 w-5 text-amber-600" />{me.credits}
            </Link>
            <Notifications />
            <AccountMenu />
          </div>
        </div>
      </header>

      <VerifyBanner />
      <InstantBar />
      <main id="main" className="mx-auto max-w-6xl px-4 pb-28 pt-6 sm:px-6 sm:pt-8 lg:pb-12">{children}</main>

      <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-20 grid grid-cols-5 border-t border-gray-200 bg-white pb-[env(safe-area-inset-bottom)] lg:hidden">
        {LINKS.map(({ to, label, short, icon: Icon }) => (
          <NavLink key={to} to={to} end={to === '/'} className={({ isActive }) => `relative flex flex-col items-center gap-1 py-2.5 text-[0.6875rem] font-medium -outline-offset-2 ${isActive ? 'text-brand-700' : 'text-gray-600'}`}>
            <Icon aria-hidden className="h-5 w-5" />{short ?? label}
            {count(to) > 0 && <span className="absolute left-1/2 top-1.5 ml-1.5 rounded-full bg-brand-600 px-1.5 text-[0.625rem] font-bold leading-4 text-white" aria-label={`${count(to)} unread`}>{count(to)}</span>}
          </NavLink>
        ))}
      </nav>
    </div>
  );
}

function Count({ n }: { n: number }) {
  return n > 0 ? <span className="ml-auto rounded-full bg-brand-600 px-2 py-0.5 text-xs font-semibold text-white">{n}</span> : null;
}

export function LegalLinks() {
  return (
    <span className="flex flex-wrap gap-x-4 gap-y-1">
      <Link to="/terms" className="hover:underline">Terms</Link>
      <Link to="/privacy" className="hover:underline">Privacy</Link>
      <Link to="/guidelines" className="hover:underline">Guidelines</Link>
    </span>
  );
}

function SearchBox() {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [q, setQ] = useState('');
  useEffect(() => { setQ(''); }, [pathname]);
  // The people page has its own search.
  if (pathname === '/discover') return null;
  const submit = (e: FormEvent) => { e.preventDefault(); if (q.trim()) navigate(`/discover?q=${encodeURIComponent(q.trim())}`); };
  return (
    <form onSubmit={submit} role="search" className="relative hidden w-full max-w-md sm:block">
      <Search aria-hidden className="pointer-events-none absolute left-3 top-2.5 h-5 w-5 text-gray-500" />
      <input type="search" aria-label="Search skills or people" placeholder="Search skills or people" maxLength={60} value={q} onChange={(e) => setQ(e.target.value)} className="input bg-gray-50 pl-10 shadow-none" />
    </form>
  );
}

function AccountMenu() {
  const { dark } = useTheme();
  const me = useMe();
  const { error, run } = useAction();
  // A full page load clears everything the last person saw.
  const signOut = () => run(async () => { await api('POST', '/logout'); window.location.assign('/'); });
  return (
    <Popover label="Your account" closeOnPick button={<Avatar name={me.name} photo={me.photo} size="sm" />} buttonClass="rounded-full p-1 hover:bg-gray-100" panelClass="absolute right-0 top-12 max-h-[calc(100vh-9rem)] w-64 overflow-y-auto p-2">
      {() => (
        <>
          <div className="mb-2 border-b border-gray-200 px-3 pb-3 pt-1">
            <p className="truncate text-sm font-semibold">{me.name}</p>
            <p className="truncate text-sm text-gray-600">{me.email}</p>
          </div>
          <Link to={`/people/${me.id}`} className={menuItem}><User aria-hidden className="h-4 w-4" />View profile</Link>
          <Link to="/settings" className={menuItem}><Settings aria-hidden className="h-4 w-4" />Settings</Link>
          <div className="my-2 border-y border-gray-200 py-2 lg:hidden">
            {moreLinks(me).map(({ to, label, icon: Icon }) => <Link key={to} to={to} className={menuItem}><Icon aria-hidden className="h-4 w-4" />{label}</Link>)}
          </div>
          <button type="button" onClick={() => setTheme(dark ? 'light' : 'dark')} className={menuItem}>{dark ? <Sun aria-hidden className="h-4 w-4" /> : <Moon aria-hidden className="h-4 w-4" />}{dark ? 'Light mode' : 'Dark mode'}</button>
          <button type="button" onClick={(e) => { e.stopPropagation(); signOut(); }} className={menuItem}><LogOut aria-hidden className="h-4 w-4" />Sign out</button>
          <ErrorNote>{error}</ErrorNote>
          <div className="mt-2 border-t border-gray-200 px-3 pb-1 pt-3 text-xs text-gray-600 lg:hidden"><LegalLinks /></div>
        </>
      )}
    </Popover>
  );
}

function VerifyBanner() {
  const me = useMe();
  const { busy, error, run } = useAction();
  if (me.verified) return null;
  return (
    <div className="border-b border-amber-200 bg-amber-50">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3 text-sm text-amber-950 sm:px-6">
        <MailWarning aria-hidden className="h-5 w-5 shrink-0" />
        <p className="flex-1 basis-60">Confirm your email to book sessions and message people. We sent a link to <strong className="break-all">{me.email}</strong>.</p>
        <button className="font-semibold underline underline-offset-2 disabled:opacity-50" disabled={busy} onClick={() => run(() => api('POST', '/me/verification'), 'We sent you a new link')}>Send again</button>
        <Link to="/settings/account" className="font-semibold underline underline-offset-2">Wrong address?</Link>
        {error && <p role="alert" className="w-full font-medium text-red-800">{error}</p>}
      </div>
    </div>
  );
}

function Notifications() {
  const me = useMe();
  const n = me.unreadNotifications;
  return (
    <Popover label={n ? `Notifications, ${n} unread` : 'Notifications'} buttonClass="relative rounded-lg p-2.5 text-gray-700 hover:bg-gray-100"
      button={<><Bell className="h-5 w-5" />{n > 0 && <span className="absolute right-2 top-2 h-2.5 w-2.5 rounded-full border-2 border-white bg-red-600" />}</>}
      panelClass="fixed inset-x-4 top-16 overflow-hidden sm:absolute sm:inset-x-auto sm:right-0 sm:top-12 sm:w-96">
      {(close) => <NotificationList onPick={close} />}
    </Popover>
  );
}

function NotificationList({ onPick }: { onPick: () => void }) {
  const { data, error } = useFetch<Notification[]>('/notifications');
  const loaded = Boolean(data);
  useEffect(() => {
    // Mark as read when the list closes, so unread ones stay highlighted while it is open.
    if (loaded) return () => { api('POST', '/notifications/read').catch(() => {}); };
  }, [loaded]);
  return (
    <>
      <p className="border-b border-gray-200 px-4 py-3 text-sm font-semibold">Notifications</p>
      {!data ? <div className="p-4"><Pending error={error} /></div> : data.length === 0 ? <p className="p-6 text-center text-sm text-gray-600">Nothing yet. Session updates and reviews show up here.</p> : (
        <ul className="max-h-96 divide-y divide-gray-100 overflow-y-auto">
          {data.map((n) => (
            <li key={n.id}>
              <Link to={n.link} onClick={onPick} className={`flex gap-3 px-4 py-3 text-sm -outline-offset-2 hover:bg-gray-50 ${n.read ? 'text-gray-700' : 'font-medium text-gray-900'}`}>
                <span aria-hidden className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${n.read ? 'bg-transparent' : 'bg-brand-600'}`} />
                <span>{n.body}<span className="mt-0.5 block text-xs font-normal text-gray-600">{shortTime(n.createdAt)}</span></span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
