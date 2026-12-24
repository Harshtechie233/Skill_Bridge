import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { api, type Config, type GroupClass } from '../api';
import { useAction, useFetch, useMe, useNow } from '../state';
import { callIsOpen, dateTime, isLink, plural, toInputTime } from '../format';
import { Badge, Empty, ErrorNote, Field, Modal, PageTitle, Pending, PersonLink, Rating } from '../ui';

export default function Classes() {
  const me = useMe();
  const { data, error } = useFetch<GroupClass[]>('/classes');
  const [opening, setOpening] = useState(false);
  return (
    <>
      <PageTitle title="Group classes" action={<button className="btn-primary" onClick={() => setOpening(true)}>Open a class</button>}>
        One teacher, a few learners, half the price of a one-to-one session.
      </PageTitle>
      {!data ? <Pending error={error} /> : !data.length ? (
        <Empty title="No classes coming up">Teach something once to several people and earn a credit an hour from each.</Empty>
      ) : <ul className="grid gap-4 lg:grid-cols-2">{data.map((c) => <ClassCard key={c.id} c={c} />)}</ul>}
      {opening && (me.offers.length ? <ClassForm onClose={() => setOpening(false)} /> : (
        <Modal title="Add a skill first" onClose={() => setOpening(false)}><p className="text-gray-700">You can open a class in any skill you teach. <Link to="/settings" className="link">Add your skills</Link>, then come back.</p></Modal>
      ))}
    </>
  );
}

function ClassCard({ c }: { c: GroupClass }) {
  const now = useNow();
  const { busy, error, run } = useAction();
  const [asking, setAsking] = useState(false);
  const left = c.seats - c.taken;
  const started = c.startsAt <= now;
  const inClass = Boolean(c.mine || c.mySession);
  const leave = () => run(() => api('POST', c.mine ? `/classes/${c.id}/cancel` : `/sessions/${c.mySession}/cancel`), c.mine ? 'Class cancelled and everyone refunded' : 'You left the class and got your credits back');
  return (
    <li className="card flex flex-col">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <h2 className="min-w-0 break-words text-lg font-semibold">{c.title}</h2>
        {c.mine ? <Badge tone="blue">Your class</Badge> : c.mySession ? <Badge tone="green">You have a seat</Badge> : left ? <Badge>{plural(left, 'seat')} left</Badge> : <Badge tone="amber">Full</Badge>}
      </div>
      <p className="mt-1 text-sm text-gray-600">{c.skill}, {dateTime(c.startsAt)}, {c.minutes / 60 === 1 ? '1 hour' : `${c.minutes / 60} hours`}, {plural(c.credits, 'credit')}</p>
      {!c.mine && <p className="mt-2 flex flex-wrap items-center gap-3 text-sm"><PersonLink id={c.teacherId} name={c.teacherName} /><Rating rating={c.rating} reviewCount={c.reviewCount} /></p>}
      {c.details && <p className="mt-3 whitespace-pre-line break-words text-sm leading-6 text-gray-700">{c.details}</p>}
      {c.place && <p className="mt-3 break-words text-sm text-gray-700">{isLink(c.place) ? <a href={c.place} target="_blank" rel="noopener noreferrer" className="link">{c.place}</a> : `Where: ${c.place}`}</p>}
      {inClass && !c.place && <p className="mt-3 text-sm text-gray-600">Built-in video call, open from 15 minutes before the start.</p>}
      {Boolean(c.mine) && <p className="mt-3 text-sm font-medium">{c.taken} of {plural(c.seats, 'seat')} taken</p>}
      <div className="mt-auto flex flex-wrap gap-2 pt-5">
        {!inClass && left > 0 && !started && <button className="btn-primary" disabled={busy} onClick={() => run(() => api('POST', `/classes/${c.id}/join`), "You're in. See you there")}>Join for {plural(c.credits, 'credit')}</button>}
        {inClass && !c.place && callIsOpen(c, now) && <Link to={`/call/c${c.id}`} className="btn-primary">Join call</Link>}
        {inClass && !started && <a href={`/api/classes/${c.id}/calendar`} download className="btn-plain">Add to calendar</a>}
        {inClass && !started && <button className="btn-danger" onClick={() => setAsking(true)}>{c.mine ? 'Cancel class' : 'Leave class'}</button>}
      </div>
      <div className="mt-3 empty:hidden"><ErrorNote>{error}</ErrorNote></div>
      {asking && (
        <Modal title={c.mine ? 'Cancel this class?' : 'Leave this class?'} onClose={() => setAsking(false)}>
          <p className="text-gray-700">{c.mine ? 'Everyone who joined is told and gets their credits back.' : `Your ${plural(c.credits, 'credit')} will come back to you.`}</p>
          <div className="mt-6 flex justify-end gap-2"><button className="btn-plain" onClick={() => setAsking(false)}>Go back</button>
            <button className="btn-danger" disabled={busy} onClick={async () => { await leave(); setAsking(false); }}>{c.mine ? 'Cancel class' : 'Leave class'}</button></div>
        </Modal>
      )}
    </li>
  );
}

function ClassForm({ onClose }: { onClose: () => void }) {
  const me = useMe();
  const { data: config } = useFetch<Config>('/config');
  const { busy, error, run } = useAction();
  const limit = config?.seatLimit ?? 5;
  const [form, setForm] = useState(() => {
    const day = new Date();
    day.setDate(day.getDate() + 3);
    day.setHours(17, 0, 0, 0);
    return { skillId: me.offers[0].id, title: '', details: '', when: toInputTime(day.getTime()), minutes: 60, seats: 5, place: '' };
  });
  const set = (key: keyof typeof form) => (e: { target: { value: string } }) => setForm({ ...form, [key]: typeof form[key] === 'number' ? Number(e.target.value) : e.target.value });
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const { when, ...rest } = form;
    if (await run(() => api('POST', '/classes', { ...rest, startsAt: new Date(when).getTime() }), 'Class opened')) onClose();
  };
  const bigClass = form.seats > 5;
  return (
    <Modal title="Open a class" onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <Field label="Title">{(id) => <input id={id} className="input" required minLength={5} maxLength={100} placeholder="Your first five guitar chords" value={form.title} onChange={set('title')} />}</Field>
        <Field label="Skill">{(id) => <select id={id} className="input" value={form.skillId} onChange={set('skillId')}>{me.offers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select>}</Field>
        <Field label="Date and time" hint="In your own time zone">{(id) => <input id={id} type="datetime-local" className="input" required value={form.when} onChange={set('when')} />}</Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Length">{(id) => <select id={id} className="input" value={form.minutes} onChange={set('minutes')}><option value={60}>1 hour · 1 credit each</option><option value={120}>2 hours · 2 credits each</option></select>}</Field>
          <Field label="Seats" hint={`Up to ${limit}`}>
            {(id) => <select id={id} className="input" value={form.seats} onChange={set('seats')}>{Array.from({ length: limit - 1 }, (_, i) => i + 2).map((n) => <option key={n}>{n}</option>)}</select>}
          </Field>
        </div>
        <Field label={bigClass ? 'Meeting link or place' : 'Meeting link or place (optional)'} hint={bigClass ? 'Built-in video works for up to 5 learners, so add a link or place.' : 'Leave empty to use the built-in video call.'}>
          {(id) => <input id={id} className="input" required={bigClass} maxLength={300} value={form.place} onChange={set('place')} />}
        </Field>
        <Field label="What will people learn? (optional)">{(id) => <textarea id={id} className="input" rows={3} maxLength={1000} value={form.details} onChange={set('details')} />}</Field>
        <ErrorNote>{error}</ErrorNote>
        <div className="flex justify-end gap-2"><button type="button" className="btn-plain" onClick={onClose}>Cancel</button><button className="btn-primary" disabled={busy}>Open class</button></div>
      </form>
    </Modal>
  );
}
