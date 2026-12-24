import { useEffect, useState, type ReactNode } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { ArrowRight, ChevronDown, Menu, X } from 'lucide-react';
import type { Config } from './api';
import { useApp, useFetch, useTitle } from './state';
import { LegalLinks } from './Layout';
import { Popover } from './Menu';
import { Logo } from './ui';
import { FEATURES } from './site/content';

const NAV = [['/how-it-works', 'How it works'], ['/how-credits-work', 'Credits'], ['/skills', 'Skills'], ['/safety', 'Safety'], ['/about', 'About']];
const FOOTER: [string, [string, string][]][] = [
  ['Product', [['/features', 'All features'], ['/how-it-works', 'How it works'], ['/how-credits-work', 'How credits work'], ['/skills', 'Skills']]],
  ['Features', FEATURES.map((f) => [`/features/${f.slug}`, f.name])],
  ['About', [['/about', 'About'], ['/contact', 'Contact']]],
  ['Help', [['/questions', 'Questions'], ['/safety', 'Safety'], ['/guidelines', 'Guidelines'], ['/terms', 'Terms'], ['/privacy', 'Privacy']]],
];
const item = 'btn text-gray-800 hover:bg-gray-900/5';

/** Header and footer for pages anyone can open. */
export function PublicPage({ children }: { children: ReactNode }) {
  const { me } = useApp();
  const { data: config } = useFetch<Config>('/config');
  const { pathname } = useLocation();
  const [open, setOpen] = useState(false);
  useEffect(() => { setOpen(false); }, [pathname]);
  useEffect(() => {
    if (!open) return;
    const close = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('keydown', close); document.body.style.overflow = 'hidden';
    return () => { document.removeEventListener('keydown', close); document.body.style.overflow = ''; };
  }, [open]);
  return (
    <div className="flex min-h-screen flex-col bg-white">
      <a href="#main" className="btn-primary fixed left-4 top-3 z-50 -translate-y-20 focus:translate-y-0">Skip to content</a>
      <header className="sticky top-0 z-30 border-b border-gray-900/10 bg-white">
        <div className="mx-auto flex h-16 max-w-[1240px] items-center justify-between gap-4 px-4 sm:px-8">
          <Logo />
          <nav aria-label="Main" className="hidden items-center gap-1 lg:flex">
            <Popover label="Features" buttonClass={item} button={<>Features<ChevronDown aria-hidden className="h-4 w-4" /></>} panelClass="absolute left-0 top-12 w-[620px] p-3" closeOnPick>{() => (
              <><ul className="grid grid-cols-2">{FEATURES.map((f) => (
                <li key={f.slug}><Link to={`/features/${f.slug}`} className="flex items-center gap-3 rounded-lg p-2 hover:bg-gray-100"><img src={`/site/${f.model}-cut.webp`} alt="" className="h-14 w-16 shrink-0 object-contain" /><span><span className="block text-sm font-semibold">{f.name}</span><span className="block text-xs leading-5 text-gray-600">{f.short}</span></span></Link></li>
              ))}</ul><Link to="/features" className="mt-2 flex items-center gap-2 rounded-lg px-3 py-2.5 text-sm font-semibold text-brand-700 hover:bg-gray-100">All features<ArrowRight aria-hidden className="h-4 w-4" /></Link></>
            )}</Popover>
            {NAV.map(([to, label]) => <NavLink key={to} to={to} className={({ isActive }) => `${item} ${isActive ? 'bg-brand-50 !text-brand-700' : ''}`}>{label}</NavLink>)}
          </nav>
          <div className="flex items-center gap-1 sm:gap-2">
            {me ? <Link to="/" className="btn-primary">Open SkillBridge</Link> : <><Link to="/login" className={`${item} hidden sm:inline-flex`}>Sign in</Link><Link to="/signup" className="btn-primary">Join free</Link></>}
            <button type="button" className={`${item} px-2.5 lg:hidden`} aria-expanded={open} aria-label={open ? 'Close menu' : 'Open menu'} onClick={() => setOpen(!open)}>{open ? <X aria-hidden className="h-6 w-6" /> : <Menu aria-hidden className="h-6 w-6" />}</button>
          </div>
        </div>
        {open && (
          <nav aria-label="Menu" className="absolute inset-x-0 top-16 h-[calc(100dvh-4rem)] overflow-y-auto bg-white px-4 pb-10 pt-2 sm:px-8 lg:hidden">
            {[...NAV, ['/questions', 'Questions'], ['/contact', 'Contact'], ...(me ? [] : [['/login', 'Sign in']])].map(([to, label]) => <Link key={to} to={to} className="flex min-h-12 items-center border-b border-gray-200 text-lg font-semibold">{label}</Link>)}
            <p className="mt-6 font-semibold text-gray-600">Features</p>
            {FEATURES.map((f) => <Link key={f.slug} to={`/features/${f.slug}`} className="flex min-h-12 items-center gap-3"><img src={`/site/${f.model}-cut.webp`} alt="" className="h-10 w-12 object-contain" />{f.name}</Link>)}
          </nav>
        )}
      </header>
      <main id="main" className="flex-1">{children}</main>
      <footer className="border-t border-gray-200 bg-white">
        <div className="mx-auto max-w-[1240px] px-4 py-14 sm:px-8">
          <div className="grid grid-cols-2 gap-x-6 gap-y-10 md:grid-cols-[1.5fr_1fr_1.2fr_1fr_1fr]">
            <div className="col-span-2 md:col-span-1"><Logo /><p className="mt-3 max-w-xs text-sm leading-6 text-gray-600">Students teaching students.</p></div>
            {FOOTER.map(([title, links]) => <div key={title}><h2 className="text-sm font-semibold">{title}</h2><ul className="mt-3 text-sm text-gray-700">{links.map(([to, label]) => <li key={to}><Link to={to} className="inline-block py-1.5 hover:underline">{label}</Link></li>)}</ul></div>)}
          </div>
          <div className="mt-12 flex flex-wrap justify-between gap-x-8 gap-y-3 border-t border-gray-200 pt-6 text-sm text-gray-600"><p>© {new Date().getFullYear()} SkillBridge</p>{config?.supportEmail && <a href={`mailto:${config.supportEmail}`} className="hover:underline">{config.supportEmail}</a>}</div>
        </div>
      </footer>
    </div>
  );
}

/** A form beside a picture, for signing in and related pages. */
export function AuthCard({ title, intro, children, below }: { title: string; intro?: ReactNode; children?: ReactNode; below?: ReactNode }) {
  useTitle(title);
  return (
    <div className="grid min-h-screen bg-white lg:grid-cols-[1fr_1.1fr]">
      <div className="flex flex-col px-4 py-6 sm:px-10">
        <Logo />
        <main className="mx-auto my-auto w-full max-w-md py-10">
          <h1 className="text-3xl font-bold">{title}</h1>
          {intro && <p className="mt-2 leading-7 text-gray-700">{intro}</p>}
          {children && <div className="mt-7">{children}</div>}
          {below && <p className="mt-6 text-sm text-gray-700">{below}</p>}
        </main>
        <div className="text-xs text-gray-600"><LegalLinks /></div>
      </div>
      <img src="/site/meet.webp" alt="" className="sticky top-0 hidden h-screen w-full object-cover object-[78%_50%] lg:block" />
    </div>
  );
}
