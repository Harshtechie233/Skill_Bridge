import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { AlertCircle, Star, X } from 'lucide-react';
import type { Skill } from './api';
import { plural } from './format';
import { useTitle } from './state';

export function Logo({ to = '/' }: { to?: string }) {
  return (
    <Link to={to} className="inline-flex items-center gap-2.5 text-lg font-bold tracking-tight text-gray-900">
      <img src="/favicon.svg" alt="" className="h-8 w-8" />SkillBridge
    </Link>
  );
}

const AVATAR_COLOURS = [
  'bg-brand-100 text-brand-800', 'bg-teal-100 text-teal-800', 'bg-amber-100 text-amber-900',
  'bg-rose-100 text-rose-800', 'bg-violet-100 text-violet-800', 'bg-sky-100 text-sky-800',
];

/** Someone's photo, or their initials. `src` is for pages that need no sign-in. */
export function Avatar({ name, photo, src = photo ? `/api/photos/${photo}` : undefined, size = 'md' }: { name: string; photo?: string | null; src?: string; size?: 'sm' | 'md' | 'lg' }) {
  const [failed, setFailed] = useState('');
  const initials = name.split(/\s+/).slice(0, 2).map((w) => [...w][0] ?? '').join('').toUpperCase();
  const colour = AVATAR_COLOURS[[...name].reduce((n, c) => n + c.charCodeAt(0), 0) % AVATAR_COLOURS.length];
  const sizes = { sm: 'h-8 w-8 text-xs', md: 'h-11 w-11 text-sm', lg: 'h-20 w-20 text-2xl' };
  if (src && failed !== src) return <img src={src} alt="" onError={() => setFailed(src)} className={`shrink-0 rounded-full object-cover ${sizes[size]}`} />;
  return <span aria-hidden className={`inline-flex shrink-0 items-center justify-center rounded-full font-semibold ${colour} ${sizes[size]}`}>{initials}</span>;
}

export function Rating({ rating, reviewCount }: { rating: number | null; reviewCount: number }) {
  if (!rating) return <span className="text-sm text-gray-600">No reviews yet</span>;
  return (
    <span className="inline-flex items-center gap-1 text-sm text-gray-600">
      <Star aria-hidden className="h-4 w-4 fill-amber-400 text-amber-400" />
      <span className="font-semibold text-gray-900">{rating.toFixed(1)}</span>
      <span>({plural(reviewCount, 'review')})</span>
    </span>
  );
}

export function SkillTags({ skills, highlight, showLevel }: { skills: Skill[]; highlight?: Set<number>; showLevel?: boolean }) {
  if (!skills.length) return <p className="text-sm text-gray-600">None added yet</p>;
  return (
    <ul className="flex flex-wrap gap-1.5">
      {skills.map((s) => (
        <li key={s.id} className={`rounded-md px-2 py-1 text-xs font-medium ring-1 ring-inset ${highlight?.has(s.id) ? 'bg-brand-50 text-brand-800 ring-brand-300' : 'bg-gray-50 text-gray-700 ring-gray-200'}`}>
          {s.name}{showLevel && <span className="font-normal"> · {s.level}</span>}
        </li>
      ))}
    </ul>
  );
}

const TONES = {
  gray: 'bg-gray-100 text-gray-700', blue: 'bg-brand-50 text-brand-800', green: 'bg-green-50 text-green-800',
  amber: 'bg-amber-50 text-amber-900', red: 'bg-red-50 text-red-800',
};
export type Tone = keyof typeof TONES;
export function Badge({ tone = 'gray', children }: { tone?: Tone; children: ReactNode }) {
  return <span className={`inline-flex items-center rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset ring-black/10 ${TONES[tone]}`}>{children}</span>;
}

export function ErrorNote({ children }: { children?: ReactNode }) {
  return children ? (
    <p role="alert" className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2.5 text-sm text-red-800">
      <AlertCircle aria-hidden className="mt-0.5 h-4 w-4 shrink-0" />{children}
    </p>
  ) : null;
}

export function Loading() {
  return (
    <div role="status" className="flex justify-center py-16">
      <span aria-hidden className="h-7 w-7 animate-spin rounded-full border-[3px] border-gray-200 border-t-brand-600" />
      <span className="sr-only">Loading</span>
    </div>
  );
}

/** Shows loading and error states for a useFetch result until there is data. */
export function Pending({ error }: { error?: string }) {
  return error ? <ErrorNote>{error}</ErrorNote> : <Loading />;
}

export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="rounded-xl border border-dashed border-gray-300 bg-white px-6 py-12 text-center">
      <p className="font-semibold text-gray-900">{title}</p>
      {children && <div className="mx-auto mt-1 max-w-sm text-sm text-gray-600">{children}</div>}
    </div>
  );
}

export function PageTitle({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) {
  useTitle(title);
  return (
    <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
      <div>
        <h1 className="text-2xl font-semibold text-gray-900">{title}</h1>
        {children && <p className="mt-1 text-sm text-gray-600">{children}</p>}
      </div>
      {action}
    </div>
  );
}

export function Field({ label, hint, children }: { label: string; hint?: ReactNode; children: (id: string) => ReactNode }) {
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-sm font-medium text-gray-800">{label}</label>
      {children(id)}
      {hint && <p className="mt-1.5 text-sm text-gray-600">{hint}</p>}
    </div>
  );
}

export function Tabs<T extends string>({ value, onChange, options, label }: { value: T; onChange: (v: T) => void; options: [T, string][]; label: string }) {
  return (
    <div role="group" aria-label={label} className="mb-6 flex gap-6 overflow-x-auto overflow-y-hidden border-b border-gray-200">
      {options.map(([key, text]) => (
        <button key={key} type="button" aria-pressed={value === key} onClick={() => onChange(key)}
          className={`-mb-px shrink-0 border-b-2 px-0.5 py-2.5 text-sm font-semibold -outline-offset-2 ${value === key ? 'border-brand-600 text-brand-700' : 'border-transparent text-gray-600 hover:border-gray-300 hover:text-gray-900'}`}>
          {text}
        </button>
      ))}
    </div>
  );
}

export function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    // Start in the form, not on the close button.
    dialog?.querySelector<HTMLElement>('input, select, textarea')?.focus();
    return () => dialog?.close();
  }, []);
  return (
    <dialog ref={ref} aria-labelledby={titleId} onCancel={(e) => { e.preventDefault(); onClose(); }}
      className="m-auto w-[calc(100%-2rem)] max-w-lg rounded-xl bg-white p-0 text-gray-900 shadow-2xl">
      <div className="flex items-center justify-between gap-4 border-b border-gray-200 px-6 py-4">
        <h2 id={titleId} className="text-lg font-semibold">{title}</h2>
        <button type="button" onClick={onClose} aria-label="Close" className="-mr-2 rounded-lg p-2 text-gray-600 hover:bg-gray-100"><X className="h-5 w-5" /></button>
      </div>
      <div className="p-6">{children}</div>
    </dialog>
  );
}

export function PersonLink({ id, name }: { id: number; name: string }) {
  return <Link to={`/people/${id}`} className="font-semibold text-gray-900 underline-offset-2 hover:underline">{name}</Link>;
}
