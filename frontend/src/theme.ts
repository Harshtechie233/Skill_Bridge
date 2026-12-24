import { useLayoutEffect, useSyncExternalStore } from 'react';

export type Theme = 'system' | 'light' | 'dark';
const KEY = 'skillbridge-theme';
const system = window.matchMedia('(prefers-color-scheme: dark)');
const listeners = new Set<() => void>();

/** Browsers can refuse storage. The choice then lasts until the page closes. */
const store = (key: string, value: string) => { try { localStorage.setItem(key, value); } catch { /* storage is off */ } };
const read = (): Theme => {
  try { const saved = localStorage.getItem(KEY); return saved === 'light' || saved === 'dark' ? saved : 'system'; } catch { return 'system'; }
};
let theme = read();

export function setTheme(next: Theme) { theme = next; store(KEY, next); listeners.forEach((fn) => fn()); }

function subscribe(fn: () => void) {
  const otherTab = (e: StorageEvent) => { if (e.key === KEY) { theme = read(); fn(); } };
  listeners.add(fn);
  system.addEventListener('change', fn);
  window.addEventListener('storage', otherTab);
  return () => { listeners.delete(fn); system.removeEventListener('change', fn); window.removeEventListener('storage', otherTab); };
}

export function useTheme() {
  const chosen = useSyncExternalStore(subscribe, () => theme);
  const dark = useSyncExternalStore(subscribe, () => theme === 'dark' || (theme === 'system' && system.matches));
  return { theme: chosen, dark };
}

/** The public website is designed around light scenes and calls are always dark, so only the app itself changes. */
const FIXED = /^\/(login|signup|forgot-password|reset-password|verify|terms|privacy|guidelines|features|how-it-works|how-credits-work|safety|skills|questions|about|contact|p|call)(\/|$)/;

export function usePageTheme(signedIn: boolean, ready: boolean, pathname: string) {
  const { dark } = useTheme();
  const on = dark && signedIn && !FIXED.test(pathname);
  useLayoutEffect(() => {
    if (!ready) return;
    document.documentElement.classList.toggle('dark', on);
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', on ? '#131b2b' : '#ffffff');
    store('skillbridge-dark', on ? '1' : '0');
  }, [on, ready]);
}
