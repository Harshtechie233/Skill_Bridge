import { useState, type FormEvent } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api, type Config } from '../api';
import { useAction, useFetch, useTitle } from '../state';
import { ErrorNote, Field } from '../ui';
import NotFound from '../pages/NotFound';
import { PublicPage } from '../Public';
import { FEATURES, QUESTIONS, SKILLS, feature } from './content';
import { Accordion, Arrow, Band, CreditCalculator, Facts, FeatureCard, Hero, Join, Shot, SitePage, Steps, wrap } from './parts';

export function Features() {
  useTitle('Features');
  return (
    <SitePage>
      <Hero title="Eight tools, one idea: students teach each other" intro="Find the right person, meet, learn, and keep a record of it." model="skills" alt="A laptop, a guitar, a camera and a stack of books"><Join big /><Arrow to="/how-it-works">How it works</Arrow></Hero>
      <Band><div className="grid gap-5 md:grid-cols-2 xl:grid-cols-4">{FEATURES.map((f, i) => <div key={f.slug} className="rise"><FeatureCard f={f} ground={(i + Math.floor(i / 4)) % 2 ? 'peach' : 'sky'} /></div>)}</div></Band>
    </SitePage>
  );
}

export function FeaturePage() {
  const f = feature(useParams().slug ?? '');
  return f ? <FeatureView key={f.slug} f={f} /> : <PublicPage><NotFound /></PublicPage>;
}
function FeatureView({ f }: { f: (typeof FEATURES)[number] }) {
  useTitle(f.name);
  return (
    <SitePage>
      <Hero title={f.title} intro={f.intro} model={f.model} alt={f.short} ground={FEATURES.indexOf(f) % 2 ? 'peach' : 'sky'}><Join big /><Arrow to="/features">All features</Arrow></Hero>
      <Band title="How it works"><Steps steps={f.steps} /></Band>
      <Band ground={FEATURES.indexOf(f) % 2 ? 'sky' : 'peach'}>
        <div className="mx-auto max-w-5xl"><Shot name={f.shot!} alt={f.shotAlt!} /></div>
      </Band>
      <Band><div className="grid gap-14 lg:grid-cols-2">
        <div><h2 className="mb-6 text-3xl font-bold">The details</h2><Facts facts={f.facts} /></div>
        <div><h2 className="mb-6 text-3xl font-bold">Questions</h2><Accordion items={f.questions} /><div className="mt-4"><Arrow to="/questions">All questions</Arrow></div></div>
      </div></Band>
      <Band title="Goes well with"><div className="grid gap-5 md:grid-cols-3">{f.next.map((s, i) => <FeatureCard key={s} f={feature(s)!} ground={i % 2 ? 'peach' : 'sky'} />)}</div></Band>
    </SitePage>
  );
}

export function HowItWorks() {
  useTitle('How it works');
  const parts: [string, string, string, string, string][] = [
    ['1', 'Create your account', 'Sign up with your email and confirm it. You start with 4 credits, enough for 2 hours of one-to-one learning.', '/signup', 'Create free account'],
    ['2', 'List your skills', 'Add what you can teach and what you want to learn, with your level for each. Say when you’re usually free.', '/skills', 'See the skills'],
    ['3', 'Find the right person', 'Look at your matches, join a skill circle, post a help request, or ask for help right now.', '/features/matching', 'How matching works'],
    ['4', 'Agree a time', 'Suggest a time and length. When the other person accepts, the learner’s credits are held.', '/how-credits-work', 'How credits work'],
    ['5', 'Meet and learn', 'Use the built-in video call and whiteboard, your own link, or meet in person.', '/features/video-calls', 'About video calls'],
    ['6', 'Confirm and review', 'The learner confirms the session and the teacher is paid. Both can leave a review, which builds your skill passport.', '/features/skill-passport', 'About the skill passport'],
  ];
  return (
    <SitePage>
      <Hero title="From sign-up to first lesson in six steps" intro="Teach something, earn credits, and spend them learning something else." model="bridge" alt="Two students walking across a blue bridge towards each other"><Join big /><Arrow to="/features">See the features</Arrow></Hero>
      <Band><ol className="divide-y divide-gray-200 border-y border-gray-200">{parts.map(([n, t, d, to, link]) => (
        <li key={n} className="rise grid gap-x-10 gap-y-2 py-8 md:grid-cols-[80px_1fr_1.3fr] md:py-10"><span aria-hidden className="text-5xl font-bold text-brand-600">{n}</span><h2 className="text-2xl font-bold">{t}</h2><div><p className="text-lg leading-8 text-gray-700">{d}</p><Arrow to={to}>{link}</Arrow></div></li>
      ))}</ol></Band>
      <Band ground="peach"><div className="mx-auto max-w-5xl"><Shot name="dashboard" alt="The SkillBridge home page with matches, credits and upcoming sessions" /></div></Band>
    </SitePage>
  );
}

export function HowCreditsWork() {
  useTitle('How credits work');
  return (
    <SitePage>
      <Hero title="Your time is the currency" intro="Teach for 30 minutes, earn 1 credit. Learn for 30 minutes, spend 1 credit. Everyone’s time counts the same." model="credits" alt="Stacks of gold credits marked with a bridge" ground="peach"><Join big /><Arrow to="/questions">Questions about credits</Arrow></Hero>
      <Band title="What a credit buys"><Facts facts={[['One-to-one session', '1 credit for each 30 minutes'], ['Group class', '1 credit an hour for each learner'], ['Instant help', '1 credit for a 30-minute call'], ['When you join', '4 credits to start with'], ['Teaching a scarce skill for the first time', '1 extra credit, up to 5 times']]} /></Band>
      <Band ground="navy" title="See what your teaching buys"><CreditCalculator /></Band>
      <Band title="Where credits go"><Steps steps={[['Held', 'When a session is accepted, the learner’s credits are set aside. Nobody can spend them.'], ['Released', 'The learner confirms the session, or 3 days pass after it ends with no problem reported. The teacher is paid.'], ['Kept safe', 'If someone reports a problem, the credits stay on hold until it’s settled or an admin decides.']]} />
        <p className="mt-12 max-w-2xl border-l-4 border-[#ffb020] pl-5 text-lg leading-8">Credits aren’t money. You can’t buy, sell or cash them in.</p></Band>
    </SitePage>
  );
}

export function Safety() {
  useTitle('Safety');
  return (
    <SitePage>
      <Hero title="Built so you can trust a stranger with an hour" intro="Rules in the app protect your time, your credits and your details." model="safety" alt="Two students beside a large blue shield"><Arrow to="/guidelines">Community guidelines</Arrow><Arrow to="/contact">Contact us</Arrow></Hero>
      <Band title="What protects you"><Facts facts={[['Confirmed email', 'People must confirm their email address before they can contact or book anyone.'], ['Held credits', 'A teacher is paid only after the session. Report a problem and the credits stay on hold.'], ['Honest reviews', 'Only people who completed a session together can review each other.'], ['Block', 'Someone you block can’t find you, message you or book you.'], ['Report', 'You can report a person. Admins look at reports and can suspend accounts.'], ['Private details', 'Members never see your email address. We don’t record calls, sell data or show adverts.']]} /></Band>
      <Band ground="peach" title="Meeting in person"><Steps steps={[['Choose a public place', 'A library, a canteen or a common room. Not someone’s home for a first meeting.'], ['Tell a friend', 'Say who you’re meeting, where, and when you expect to finish.'], ['Leave if it feels wrong', 'You don’t owe anyone the session. Report the problem afterwards and your credits stay on hold.']]} /></Band>
      <Band title="Your data, your decision" intro="Download your data, turn off emails or delete your account in Settings."><Arrow to="/privacy">Read the privacy policy</Arrow></Band>
    </SitePage>
  );
}

export function Skills() {
  useTitle('Skills');
  return (
    <SitePage>
      <Hero title="Teach one of these. Learn another." intro="These are here from the start. If yours is missing, type it in and it’s added." model="skills" alt="A laptop, a guitar, a camera and a stack of books" ground="peach"><Join big>Add your skills</Join><Arrow to="/features/skills-in-demand">Which skills are in demand</Arrow></Hero>
      <Band><div className="divide-y divide-gray-200 border-y border-gray-200">{SKILLS.map(([name, list]) => (
        <section key={name} className="rise grid gap-x-10 gap-y-3 py-7 md:grid-cols-[280px_1fr]"><h2 className="text-2xl font-bold">{name}</h2><ul className="flex flex-wrap gap-x-6 gap-y-2 text-lg text-gray-700 sm:text-xl">{list.map((s) => <li key={s}>{s}</li>)}</ul></section>
      ))}</div></Band>
    </SitePage>
  );
}

export function Questions() {
  useTitle('Questions');
  return (
    <SitePage>
      <Hero title="Questions, answered" intro="Can’t find yours? Send it to us." model="contact" alt="An envelope with speech bubbles"><Link to="/contact" className="btn-primary min-h-12 px-6 text-base">Contact us</Link></Hero>
      {QUESTIONS.map(([title, items], i) => <Band key={title} title={title} ground={i % 2 ? 'sky' : 'white'}><Accordion items={items} /></Band>)}
    </SitePage>
  );
}

export function About() {
  useTitle('About');
  return (
    <SitePage>
      <Hero title="Every campus is full of teachers" intro="They just aren’t called that. SkillBridge helps students find each other and share what they know." model="bridge" alt="Two students walking across a blue bridge towards each other" ground="peach"><Join big /><Arrow to="/contact">Contact us</Arrow></Hero>
      <Band title="Why it works this way"><div className="grid gap-x-16 gap-y-10 md:grid-cols-2">{[
        ['An hour is an hour', 'A credit is worth the same whether you teach machine learning or knitting. Nobody is priced out of learning.'],
        ['Everyone can teach', 'Someone who learned a thing last month often explains it best. Levels are honest, not a barrier.'],
        ['People first', 'The AI helper plans and recaps. The teaching happens between two people.'],
        ['No adverts, no data sales', 'We don’t show adverts or sell what you share. Credits can’t be bought.'],
      ].map(([t, d]) => <div key={t} className="rise"><h3 className="text-2xl font-bold">{t}</h3><p className="mt-2 text-lg leading-8 text-gray-700">{d}</p></div>)}</div></Band>
      <Band ground="sky" title="See how it fits together" intro="Six steps from signing up to your first lesson."><Arrow to="/how-it-works">How it works</Arrow></Band>
    </SitePage>
  );
}

function QuestionForm() {
  const { busy, error, run } = useAction();
  const [sent, setSent] = useState(false);
  const [form, setForm] = useState({ name: '', email: '', message: '' });
  const set = (key: keyof typeof form) => (e: { target: { value: string } }) => setForm({ ...form, [key]: e.target.value });
  const submit = async (e: FormEvent) => { e.preventDefault(); if (await run(() => api('POST', '/contact', form))) setSent(true); };
  if (sent) return <div role="status"><h2 className="text-2xl font-bold">Thank you</h2><p className="mt-2 leading-7 text-gray-700">We have your message and will reply to {form.email}.</p></div>;
  return (
    <form onSubmit={submit} className="space-y-5">
      <h2 className="text-2xl font-bold">Send a message</h2>
      <Field label="Your name">{(id) => <input id={id} className="input" required maxLength={80} autoComplete="name" value={form.name} onChange={set('name')} />}</Field>
      <Field label="Email">{(id) => <input id={id} type="email" className="input" required maxLength={200} autoComplete="email" value={form.email} onChange={set('email')} />}</Field>
      <Field label="Message">{(id) => <textarea id={id} className="input" rows={5} required minLength={5} maxLength={1500} value={form.message} onChange={set('message')} />}</Field>
      <ErrorNote>{error}</ErrorNote>
      <button className="btn-primary min-h-12 w-full text-base" disabled={busy}>Send</button>
    </form>
  );
}

export function Contact() {
  useTitle('Contact');
  const { data: c } = useFetch<Config>('/config');
  return (
    <PublicPage>
      <Hero title="Talk to us" intro="Ask a question, report a fault or tell us what’s missing." model="contact" alt="An envelope with speech bubbles" ground="peach"><Arrow to="/questions">See common questions</Arrow></Hero>
      <section className={`${wrap} grid gap-14 py-16 lg:grid-cols-2 lg:py-24`}>
        <QuestionForm />
        <div><h2 className="mb-6 text-2xl font-bold">Other ways</h2><Facts facts={[...(c?.supportEmail ? [['Email', <a key="e" className="link break-all" href={`mailto:${c.supportEmail}`}>{c.supportEmail}</a>] as [string, JSX.Element]] : []), ['A problem with a session', 'Sign in, open the session and choose Report a problem. Your credits stay on hold.'], ['Your data', <Link key="p" className="link" to="/privacy">Read the privacy policy</Link>]]} /></div>
      </section>
    </PublicPage>
  );
}
