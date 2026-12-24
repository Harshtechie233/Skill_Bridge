import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Coins, Flag, Star, UserX } from 'lucide-react';
import { useTitle } from '../state';
import { PublicPage } from '../Public';
import type { Stage } from './three/stage';
import { Scene } from './Scene';
import { FEATURES, QUESTIONS, SKILLS } from './content';
import { Accordion, Arrow, Band, Closing, CreditCalculator, FeatureCard, Join, Shot, cut, render, wrap } from './parts';

const CHAPTERS = [
  { title: 'You already know something worth teaching', text: 'Python, an instrument, a language, how to survive an accounts exam. If you can explain it to a friend, you can teach it here.', to: '/skills', link: 'See the skills' },
  { title: 'Someone nearby knows what you want', text: 'They want to learn too. SkillBridge puts the people who fit both ways at the top of your list.', to: '/features/matching', link: 'How matching works' },
  { title: 'Meet in the middle', text: 'Teach for 30 minutes and earn 1 credit. Spend it learning from anyone. Your time is the currency, so no money changes hands.', to: '/how-credits-work', link: 'How credits work' },
  { title: 'No direct swap? Make a circle', text: 'Three or four people can each teach the next one. Everybody teaches, and everybody learns.', to: '/features/skill-circles', link: 'How skill circles work' },
];

const TOUR = [
  ['dashboard', 'Home', 'Your matches, credits and next sessions in one place.', '/how-it-works'], ['discover', 'Find people', 'Two-way matches first, with levels and reviews.', '/features/matching'],
  ['call', 'Video call', 'Talk, draw on a shared whiteboard and show your screen.', '/features/video-calls'], ['classes', 'Classes', 'Join a small class, or open your own.', '/features/group-classes'],
  ['passport', 'Passport', 'A public record of what you taught.', '/features/skill-passport'],
];

/** The page scrolls through one 3D scene: a chapter of text for each camera position. */
function Journey() {
  const section = useRef<HTMLElement>(null);
  const stage = useRef<Stage | null>(null);
  const follow = useCallback(() => {
    const el = section.current;
    if (el) stage.current?.go((-el.getBoundingClientRect().top / (el.offsetHeight - window.innerHeight)) * CHAPTERS.length);
  }, []);
  const onStage = useCallback((s: Stage | null) => { stage.current = s; follow(); }, [follow]);
  useEffect(() => {
    window.addEventListener('scroll', follow, { passive: true }); window.addEventListener('resize', follow);
    return () => { window.removeEventListener('scroll', follow); window.removeEventListener('resize', follow); };
  }, [follow]);
  return (
    <section ref={section} className="relative -mt-16 bg-[#7fb8f0]">
      <Scene eager name="world" poster="/site/world.webp" alt="Two students on small islands joined by a blue bridge, one beside a laptop and one beside a guitar" onStage={onStage} className="!sticky top-0 h-screen h-[100svh]" />
      <div className="relative -mt-[100vh] -mt-[100svh]">
        <div className={`${wrap} flex min-h-[100svh] flex-col pt-28 lg:pt-[max(6.5rem,13svh)]`}>
          <h1 className="text-[clamp(1.6rem,8.2vw,2.6rem)] font-extrabold leading-[1.02] text-brand-950 sm:text-[min(7vw,3.6rem)] lg:text-[4.6rem]"><span className="block">Teach what you know.</span> <span className="block">Learn what you don’t.</span></h1>
          <p className="mt-5 max-w-xl text-lg font-medium leading-7 text-brand-950 sm:leading-8">SkillBridge is where students swap skills. Help someone with Python, and spend what you earn on guitar lessons.</p>
          <div className="mt-6 flex flex-wrap gap-3"><Join big /><Link to="/how-it-works" className="btn-plain min-h-12 border-white px-6 text-base">How it works</Link></div>
        </div>
        {CHAPTERS.map((c) => (
          <div key={c.title} className={`${wrap} pointer-events-none flex min-h-[100svh] items-end pb-8 lg:items-center lg:pb-0`}>
            <div className="pointer-events-auto w-full max-w-md rounded-3xl bg-white p-6 shadow-[0_24px_50px_-24px_rgb(17_31_69/0.5)] sm:p-9">
              <h2 className="text-balance text-2xl font-bold leading-tight sm:text-4xl">{c.title}</h2>
              <p className="mt-3 leading-7 text-gray-700 sm:text-lg sm:leading-8">{c.text}</p>
              <div className="mt-3"><Arrow to={c.to}>{c.link}</Arrow></div>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

function Tour() {
  const [open, setOpen] = useState(0);
  const [shot, name, text, to] = TOUR[open];
  return (
    <div className="grid items-center gap-10 lg:grid-cols-[320px_1fr] lg:gap-16">
      <div className="flex gap-2 overflow-x-auto pb-2 lg:flex-col lg:overflow-visible lg:pb-0">{TOUR.map(([id, label, about], i) => (
        <button key={id} type="button" aria-pressed={i === open} onClick={() => setOpen(i)} className={`min-h-11 shrink-0 rounded-2xl px-5 py-3 text-left transition-colors ${i === open ? 'bg-brand-600 text-white' : 'bg-white/60 text-gray-900 hover:bg-white'}`}>
          <span className="block font-semibold">{label}</span><span className={`mt-1 hidden text-sm leading-6 lg:block ${i === open ? 'text-white' : 'text-gray-700'}`}>{about}</span></button>
      ))}</div>
      <div className="min-w-0"><Shot key={shot} name={shot} alt={`${name}: ${text}`} /><div className="mt-2"><Arrow to={to}>More about {name === 'Home' ? 'how it works' : name.toLowerCase()}</Arrow></div></div>
    </div>
  );
}

const SAFETY = [
  [Coins, 'Credits wait until it happens', 'Your teacher is paid after the session, not before.'], [Star, 'Reviews from real sessions', 'Only people who learned together can review each other.'],
  [UserX, 'Block anyone', 'They can’t find you, message you or book you.'], [Flag, 'Report a problem', 'Admins look at reports and can suspend accounts.'],
] as const;

export default function Landing() {
  useTitle('Students teaching students');
  return (
    <PublicPage>
      <Journey />
      <Band title="Everything a good swap needs" intro="Eight tools that take you from “I wish I could” to a finished lesson.">
        <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-6">{FEATURES.map((f, i) => <div key={f.slug} className={`rise ${i < 2 || i > 4 ? (i > 4 ? 'lg:col-span-2' : 'lg:col-span-3') : 'lg:col-span-2'}`}><FeatureCard f={f} tall={i < 2} ground={[1, 2, 4, 6].includes(i) ? 'peach' : 'sky'} /></div>)}</div>
        <div className="mt-8"><Arrow to="/features">See all features</Arrow></div>
      </Band>
      <Band ground="peach" title="Take a look inside"><Tour /></Band>
      <Band ground="navy" title="An hour you give is an hour you get" intro="Move the sliders to see what your teaching buys."><CreditCalculator /><div className="mt-6"><Arrow to="/how-credits-work" light>How credits work</Arrow></div></Band>
      <Band title="From calculus to knitting" intro="Learn from this list, or add a skill of your own.">
        <ul className="flex flex-wrap gap-x-7 gap-y-2 text-2xl font-bold leading-tight text-brand-950 sm:text-4xl">{SKILLS.flatMap(([, s]) => s.slice(0, 3)).map((s, i) => <li key={s} className={i % 5 === 1 ? 'text-brand-600' : ''}>{s}</li>)}</ul>
        <div className="mt-8"><Arrow to="/skills">See every category</Arrow></div>
      </Band>
      <Band ground="sky">
        <div className="grid items-center gap-10 lg:grid-cols-2">
          <Scene name="safety" poster={render('safety')} alt="Two students beside a large shield" className="h-[340px] lg:h-[520px]" />
          <div><h2 className="text-balance text-3xl font-bold leading-tight sm:text-4xl">Learning from someone new should feel safe</h2>
            <ul className="mt-8 space-y-6">{SAFETY.map(([Icon, t, d]) => <li key={t} className="flex gap-4"><Icon aria-hidden className="mt-0.5 h-6 w-6 shrink-0 text-brand-600" /><div><h3 className="font-semibold">{t}</h3><p className="mt-1 leading-7 text-gray-800">{d}</p></div></li>)}</ul>
            <div className="mt-6"><Arrow to="/safety">How we keep you safe</Arrow></div></div>
        </div>
      </Band>
      <section className="grid md:grid-cols-2">
        {([['bg-white', 'Every campus is full of teachers', 'They just aren’t called that. See why SkillBridge works the way it does.', '/about', 'About SkillBridge', 'bridge'], ['bg-[#ffe3c8]', 'Something missing?', 'Ask a question, report a fault or suggest an idea.', '/contact', 'Contact us', 'contact']] as const).map(([bg, t, d, to, link, m]) => (
          <div key={to} className={`${bg} flex flex-col items-center px-4 pb-8 pt-16 text-center sm:px-10`}><h2 className="max-w-md text-balance text-3xl font-bold leading-tight">{t}</h2><p className="mt-4 max-w-md text-lg leading-8 text-gray-700">{d}</p><div className="mt-3"><Arrow to={to}>{link}</Arrow></div><img src={cut(m)} alt="" loading="lazy" className="mt-4 h-80 w-full object-contain" /></div>
        ))}
      </section>
      <Band title="Common questions"><div className="grid gap-x-16 lg:grid-cols-[1fr_auto]"><Accordion items={[QUESTIONS[0][1][0], QUESTIONS[0][1][2], ...QUESTIONS[2][1].slice(0, 2)]} /><div className="mt-6 lg:mt-0"><Arrow to="/questions">All questions</Arrow><br /><Arrow to="/contact">Ask us something</Arrow></div></div></Band>
      <Closing />
    </PublicPage>
  );
}
