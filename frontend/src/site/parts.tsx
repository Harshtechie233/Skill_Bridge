/* eslint-disable react-refresh/only-export-components */
import { useRef, useState, type PointerEvent, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Plus } from 'lucide-react';
import { useApp } from '../state';
import { PublicPage } from '../Public';
import { Scene } from './Scene';
import type { ModelName } from './three/models';
import type { Page } from './content';

export const render = (name: ModelName) => `/site/${name}.webp`;
/** The same picture without the empty space around it. */
export const cut = (name: ModelName) => `/site/${name}-cut.webp`;
export const wrap = 'mx-auto w-full max-w-[1240px] px-4 sm:px-8';
export const GROUNDS = { sky: 'bg-[#cfe3ff]', peach: 'bg-[#ffe3c8]', white: 'bg-white', navy: 'bg-brand-950 text-white [&_:focus-visible]:outline-white' };

export function Arrow({ to, children, light }: { to: string; children: ReactNode; light?: boolean }) {
  return <Link to={to} className={`group inline-flex min-h-11 items-center gap-2 font-semibold underline-offset-4 hover:underline ${light ? 'text-white' : 'text-brand-700'}`}>{children}<ArrowRight aria-hidden className="h-4 w-4 transition-transform group-hover:translate-x-1" /></Link>;
}
/** The main button. Members go to the app instead of the sign-up page. */
export function Join({ big, white, children = 'Create free account' }: { big?: boolean; white?: boolean; children?: ReactNode }) {
  const { me } = useApp();
  const style = `${white ? 'btn bg-white text-brand-800 hover:bg-brand-50' : 'btn-primary'} ${big ? 'min-h-12 px-6 text-base' : ''}`;
  return <Link to={me ? '/' : '/signup'} className={style}>{me ? 'Open SkillBridge' : children}</Link>;
}

export function Hero({ title, intro, model, alt, ground = 'sky', children }: { title: string; intro: string; model: ModelName; alt: string; ground?: 'sky' | 'peach'; children?: ReactNode }) {
  return (
    <section className={GROUNDS[ground]}>
      <div className={`${wrap} grid items-center gap-x-10 pt-12 lg:grid-cols-[1fr_1.1fr] lg:pt-0`}>
        <div className="lg:py-20">
          <h1 className="max-w-xl text-balance text-4xl font-bold leading-[1.06] sm:text-5xl">{title}</h1>
          <p className="mt-5 max-w-lg text-lg leading-8 text-gray-800">{intro}</p>
          {children && <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-3">{children}</div>}
        </div>
        <Scene eager name={model} poster={render(model)} alt={alt} className="h-[340px] sm:h-[460px] lg:h-[600px]" />
      </div>
    </section>
  );
}

export function Band({ title, intro, ground = 'white', children, id }: { title?: string; intro?: ReactNode; ground?: keyof typeof GROUNDS; children: ReactNode; id?: string }) {
  return (
    <section id={id} className={`scroll-mt-16 ${GROUNDS[ground]}`}>
      <div className={`${wrap} py-16 lg:py-24`}>
        {title && <h2 className="max-w-3xl text-balance text-3xl font-bold leading-tight sm:text-4xl">{title}</h2>}
        {intro && <p className={`mt-4 max-w-2xl text-lg leading-8 ${ground === 'navy' ? 'text-brand-100' : 'text-gray-700'}`}>{intro}</p>}
        <div className={title ? 'mt-10' : ''}>{children}</div>
      </div>
    </section>
  );
}

export function Steps({ steps }: { steps: [string, string][] }) {
  return (
    <ol className="grid gap-x-10 gap-y-8 md:grid-cols-3">{steps.map(([title, text], i) => (
      <li key={title} className="rise border-t-2 border-brand-600 pt-5"><span aria-hidden className="text-4xl font-bold text-brand-600">{i + 1}</span><h3 className="mt-2 text-xl font-semibold">{title}</h3><p className="mt-2 leading-7 text-gray-700">{text}</p></li>
    ))}</ol>
  );
}

export function Facts({ facts }: { facts: [string, ReactNode][] }) {
  return <dl className="divide-y divide-gray-200 border-y border-gray-200">{facts.map(([k, v]) => <div key={k} className="grid gap-x-8 gap-y-1 py-4 sm:grid-cols-[1fr_1.4fr]"><dt className="font-semibold">{k}</dt><dd className="text-gray-700">{v}</dd></div>)}</dl>;
}

export function Accordion({ items }: { items: [string, string][] }) {
  return (
    <div className="divide-y divide-gray-300 border-y border-gray-300">{items.map(([q, a]) => (
      <details key={q} className="group">
        <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-4 py-4 text-lg font-semibold [&::-webkit-details-marker]:hidden">{q}<Plus aria-hidden className="h-5 w-5 shrink-0 text-brand-600 transition-transform group-open:rotate-45" /></summary>
        <p className="max-w-2xl pb-6 leading-7 text-gray-700">{a}</p>
      </details>
    ))}</div>
  );
}

/** Leans a card towards the pointer, so it feels like an object. Touch screens and reduced motion keep it flat. */
export function Tilt({ children, className = '', rest = '', strength = 8 }: { children: ReactNode; className?: string; rest?: string; strength?: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const lean = (e: PointerEvent) => {
    if (e.pointerType !== 'mouse' || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const box = e.currentTarget.getBoundingClientRect(), x = (e.clientX - box.left) / box.width - 0.5, y = (e.clientY - box.top) / box.height - 0.5;
    ref.current!.style.transform = `rotateY(${x * strength}deg) rotateX(${-y * strength}deg)`;
  };
  return (
    <div className={`[perspective:1400px] ${className}`} onPointerMove={lean} onPointerLeave={() => { ref.current!.style.transform = rest; }}>
      <div ref={ref} className="h-full transition-transform duration-300 ease-out [transform-style:preserve-3d] motion-reduce:!transform-none" style={{ transform: rest }}>{children}</div>
    </div>
  );
}

export function FeatureCard({ f, tall, ground = 'sky' }: { f: Page; tall?: boolean; ground?: 'sky' | 'peach' }) {
  return (
    <Tilt className="h-full">
      <Link to={`/features/${f.slug}`} className={`group flex h-full flex-col overflow-hidden rounded-3xl p-6 ${GROUNDS[ground]} text-gray-900`}>
        <h3 className="text-2xl font-bold">{f.name}</h3>
        <p className="mt-1.5 max-w-sm leading-7 text-gray-800">{f.short}</p>
        <img src={cut(f.model)} alt="" loading="lazy" className={`mx-auto mt-auto w-full object-contain transition-transform duration-500 group-hover:scale-105 ${tall ? 'h-72 sm:h-[22rem]' : 'h-60'}`} />
        <span className="flex min-h-11 items-center gap-2 font-semibold text-brand-700">See how it works<ArrowRight aria-hidden className="h-4 w-4 transition-transform group-hover:translate-x-1" /></span>
      </Link>
    </Tilt>
  );
}

export function Shot({ name, alt, lean = true }: { name: string; alt: string; lean?: boolean }) {
  return (
    <figure>
      <Tilt rest={lean ? 'rotateY(-9deg) rotateX(4deg)' : ''} strength={6}>
        <div className="overflow-hidden rounded-2xl border-[6px] border-brand-950 bg-brand-950 shadow-[0_40px_60px_-30px_rgb(17_31_69/0.55)]"><img src={`/site/shot-${name}.webp`} alt={alt} width={1280} height={800} loading="lazy" className="block w-full rounded-lg" /></div>
      </Tilt>
      <figcaption className="mt-5 text-sm text-gray-600">SkillBridge, with sample people</figcaption>
    </figure>
  );
}

const hoursText = (n: number) => `${n % 1 ? n.toFixed(1) : n} ${n === 1 ? 'hour' : 'hours'}`;
export function CreditCalculator() {
  const [hours, setHours] = useState(2), [learners, setLearners] = useState(1);
  const credits = learners === 1 ? hours * 2 : hours * learners;
  const slider = (id: string, label: string, value: number, max: number, set: (n: number) => void, text: string) => (
    <div><label htmlFor={id} className="flex justify-between gap-4 font-semibold"><span>{label}</span><span className="tabular-nums">{text}</span></label>
      <input id={id} type="range" min={1} max={max} value={value} onChange={(e) => set(Number(e.target.value))} className="mt-3 h-11 w-full accent-brand-600" /></div>
  );
  return (
    <div className="grid overflow-hidden rounded-3xl bg-white text-gray-900 md:grid-cols-2">
      <div className="space-y-6 p-6 sm:p-10">
        {slider('teach-hours', 'You teach each week', hours, 10, setHours, hoursText(hours))}
        {slider('teach-learners', 'Learners at a time', learners, 10, setLearners, learners === 1 ? 'One to one' : `Class of ${learners}`)}
        {learners > 5 && <p className="text-sm text-gray-700">Classes of more than 5 need your own meeting link or a room.</p>}
      </div>
      <div aria-live="polite" className="bg-[#ffb020] p-6 sm:p-10">
        <p className="font-semibold">You earn each week</p>
        <p className="mt-1 text-6xl font-bold tabular-nums">{credits} <span className="text-2xl">credits</span></p>
        <p className="mt-6 text-lg leading-8">Spend them on <strong>{hoursText(credits / 2)}</strong> of one-to-one lessons, or <strong>{hoursText(credits)}</strong> of group classes.</p>
      </div>
    </div>
  );
}

export function Closing() {
  return (
    <section className="relative overflow-hidden bg-brand-950 text-white [&_:focus-visible]:outline-white">
      <div className={`${wrap} grid items-center gap-8 pt-16 md:grid-cols-2 md:pt-0`}>
        <div className="md:py-20"><h2 className="text-balance text-3xl font-bold leading-tight sm:text-5xl">What could you teach this week?</h2><p className="mt-4 text-lg text-brand-100">Start with 4 credits, enough for 2 hours of learning.</p>
          <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-3"><Join big white /><Arrow to="/skills" light>See the skills</Arrow></div></div>
        <img src={cut('skills')} alt="" loading="lazy" className="mx-auto h-72 w-full object-contain md:h-[420px]" />
      </div>
    </section>
  );
}

export function SitePage({ children }: { children: ReactNode }) {
  return <PublicPage>{children}<Closing /></PublicPage>;
}
