import { useRef, useState, type FormEvent } from 'react';
import { Link, NavLink } from 'react-router-dom';
import { Plus, X } from 'lucide-react';
import { api, findSkill, type Level, type Me, type SkillList } from '../api';
import { useAction, useApp, useFetch, useMe } from '../state';
import { Avatar, ErrorNote, Field, PageTitle } from '../ui';
import { squarePhoto } from '../photo';
import { SkillInput } from '../SkillInput';
import { Account } from './Account';

type Entry = { name: string; category: string; level: Level };
const LEVELS: Level[] = ['beginner', 'intermediate', 'advanced'];

export default function Settings({ tab }: { tab: 'profile' | 'account' }) {
  const me = useMe();
  return (
    <div className="max-w-4xl">
      <PageTitle title="Settings" action={<Link to={`/people/${me.id}`} className="btn-plain">See public profile</Link>}>Your profile and your account.</PageTitle>
      <nav aria-label="Settings" className="mb-6 flex gap-6 border-b border-gray-200">
        {[['/settings', 'Profile'], ['/settings/account', 'Account and privacy']].map(([to, label]) => (
          <NavLink key={to} to={to} end className={({ isActive }) => `-mb-px border-b-2 px-0.5 py-2.5 text-sm font-semibold -outline-offset-2 ${isActive ? 'border-brand-600 text-brand-700' : 'border-transparent text-gray-600 hover:border-gray-300 hover:text-gray-900'}`}>{label}</NavLink>
        ))}
      </nav>
      {tab === 'profile' ? <ProfileForm /> : <Account />}
    </div>
  );
}

function ProfileForm() {
  const me = useMe();
  const { setMe } = useApp();
  const skills = useFetch<SkillList>('/skills');
  const { busy, error, run } = useAction();
  const [dirty, setDirty] = useState(false);
  const [form, setForm] = useState({ name: me.name, college: me.college, bio: me.bio, availability: me.availability });
  const [offers, setOffers] = useState<Entry[]>(me.offers);
  const [wants, setWants] = useState<Entry[]>(me.wants);

  const touch = () => setDirty(true);
  const set = (key: keyof typeof form) => (e: { target: { value: string } }) => { touch(); setForm({ ...form, [key]: e.target.value }); };
  const change = (fn: (v: Entry[]) => void) => (v: Entry[]) => { touch(); fn(v); };
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const ok = await run(async () => setMe(await api<Me>('PUT', '/me', { ...form, offers, wants })), 'Profile saved');
    if (ok) setDirty(false);
  };

  return (
    <div className="space-y-6">
        <PhotoPicker />
        <SkillEditor title="Skills you can teach" list={skills.data} value={offers} onChange={change(setOffers)} other={wants} />
        <SkillEditor title="Skills you want to learn" list={skills.data} value={wants} onChange={change(setWants)} other={offers} />
        <form id="profile" onSubmit={submit}>
          <div className="card space-y-4">
            <h2 className="text-lg font-semibold">About you</h2>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Name">{(id) => <input id={id} className="input" required maxLength={60} autoComplete="name" value={form.name} onChange={set('name')} />}</Field>
              <Field label="College and course">{(id) => <input id={id} className="input" maxLength={100} value={form.college} onChange={set('college')} />}</Field>
            </div>
            <Field label="Bio">{(id) => <textarea id={id} className="input" rows={4} maxLength={600} placeholder="How do you like to teach and learn?" value={form.bio} onChange={set('bio')} />}</Field>
            <Field label="When are you usually free?">{(id) => <input id={id} className="input" maxLength={200} placeholder="Weekday evenings" value={form.availability} onChange={set('availability')} />}</Field>
          </div>
        </form>
        <div className="sticky bottom-16 space-y-3 border-t border-gray-200 bg-gray-50 py-4 lg:bottom-0">
          <ErrorNote>{error}</ErrorNote>
          <div className="flex items-center gap-4">
            <button form="profile" className="btn-primary" disabled={busy}>Save profile</button>
            <p role="status" className="text-sm font-medium text-gray-700">{dirty && 'You have unsaved changes'}</p>
          </div>
        </div>
    </div>
  );
}

function PhotoPicker() {
  const me = useMe();
  const { setMe } = useApp();
  const { busy, error, run } = useAction();
  const input = useRef<HTMLInputElement>(null);
  const upload = (file: File) => run(async () => setMe(await api<Me>('PUT', '/me/photo', { photo: await squarePhoto(file) })), 'Photo saved');
  const remove = () => run(async () => setMe(await api<Me>('POST', '/me/photo/remove')), 'Photo removed');
  return (
    <section className="card space-y-4">
      <div className="flex flex-wrap items-center gap-5">
        <Avatar name={me.name} photo={me.photo} size="lg" />
        <div className="min-w-0 flex-1 basis-60"><h2 className="text-lg font-semibold">Your photo</h2><p className="mt-1 text-sm text-gray-600">Helps people recognise you. Members see it, and so does anyone with your passport link. The middle of the picture is used.</p></div>
        <div className="flex flex-wrap gap-2">
          <input ref={input} type="file" accept="image/*" aria-label="Choose a photo" tabIndex={-1} className="sr-only"
            onChange={(e) => { const file = e.target.files?.[0]; e.target.value = ''; if (file) upload(file); }} />
          <button type="button" className="btn-plain" disabled={busy} onClick={() => input.current?.click()}>{me.photo ? 'Change photo' : 'Add a photo'}</button>
          {me.photo && <button type="button" className="btn-danger" disabled={busy} onClick={remove}>Remove</button>}
        </div>
      </div>
      <ErrorNote>{error}</ErrorNote>
    </section>
  );
}

function SkillEditor({ title, list, value, onChange, other }: { title: string; list: SkillList | undefined; value: Entry[]; onChange: (v: Entry[]) => void; other: Entry[] }) {
  const [draft, setDraft] = useState({ name: '', category: 'Other' });
  const [level, setLevel] = useState<Level>('beginner');
  const [error, setError] = useState('');
  const add = (e: FormEvent) => {
    e.preventDefault();
    const known = findSkill(list, draft.name);
    const name = known?.name ?? draft.name.trim();
    const same = (s: Entry) => s.name.toLowerCase() === name.toLowerCase();
    if (!name) return;
    if (value.some(same)) return setError(`${name} is already in this list.`);
    if (other.some(same)) return setError(`${name} is in your other list. Remove it there first.`);
    if (value.length >= 15) return setError('You can add up to 15 skills.');
    onChange([...value, { name, category: known?.category ?? draft.category, level }]);
    setDraft({ name: '', category: 'Other' });
    setError('');
  };
  return (
    <section className="card space-y-4">
      <h2 className="text-lg font-semibold">{title}</h2>
      {value.length > 0 && (
        <ul className="flex flex-wrap gap-2">
          {value.map((s) => (
            <li key={s.name} className="flex items-center gap-1 rounded-lg bg-brand-50 py-1 pl-3 pr-1 text-sm text-brand-900 ring-1 ring-inset ring-brand-200">
              <span><span className="font-semibold">{s.name}</span> · {s.level}</span>
              <button type="button" aria-label={`Remove ${s.name}`} onClick={() => onChange(value.filter((x) => x !== s))} className="rounded p-1 hover:bg-brand-200"><X className="h-4 w-4" /></button>
            </li>
          ))}
        </ul>
      )}
      <form onSubmit={add} className="flex flex-col gap-3 sm:flex-row sm:items-start">
        <div className="flex-1"><SkillInput label="Skill" list={list} value={draft} onChange={(v) => { setDraft(v); setError(''); }} /></div>
        <div className="sm:w-40">
          <Field label="Level">{(id) => <select id={id} className="input" value={level} onChange={(e) => setLevel(e.target.value as Level)}>{LEVELS.map((l) => <option key={l} value={l}>{l[0].toUpperCase() + l.slice(1)}</option>)}</select>}</Field>
        </div>
        <button className="btn-plain sm:mt-6" disabled={!draft.name.trim()}><Plus aria-hidden className="h-4 w-4" />Add</button>
      </form>
      <ErrorNote>{error}</ErrorNote>
    </section>
  );
}
