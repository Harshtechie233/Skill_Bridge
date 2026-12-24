import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { Zap } from 'lucide-react';
import { api, type HelpRequest, type SkillList } from '../api';
import { useAction, useFetch, useMe } from '../state';
import { LENGTHS, plural, shortTime } from '../format';
import { Badge, Empty, ErrorNote, Field, Modal, PageTitle, Pending, PersonLink, Rating, Tabs } from '../ui';
import { SkillInput } from '../SkillInput';
import { SessionForm } from '../SessionForm';
import { InstantForm } from '../Instant';

export default function Requests() {
  const [tab, setTab] = useState<'open' | 'mine'>('open');
  const [asking, setAsking] = useState(false);
  const [urgent, setUrgent] = useState(false);
  const [helping, setHelping] = useState<HelpRequest | null>(null);
  const { data, error } = useFetch<HelpRequest[]>(tab === 'mine' ? '/requests?mine=1' : '/requests');
  const { busy, error: closeError, run } = useAction();

  return (
    <>
      <PageTitle title="Help requests" action={<div className="flex flex-wrap gap-2"><button className="btn-plain" onClick={() => setUrgent(true)}><Zap aria-hidden className="h-4 w-4" />Get help now</button><button className="btn-primary" onClick={() => setAsking(true)}>Ask for help</button></div>}>
        Help someone to earn credits, or ask for help yourself.
      </PageTitle>
      <Tabs label="Which requests" value={tab} onChange={setTab} options={[['open', 'From others'], ['mine', 'Mine']]} />
      <ErrorNote>{closeError}</ErrorNote>
      {!data ? <Pending error={error} /> : data.length === 0 ? (
        <Empty title={tab === 'mine' ? "You haven't asked for help yet" : 'No open requests right now'}>
          {tab === 'mine' ? 'Post what you need and let people offer a time.' : 'Check back later, or post your own.'}
        </Empty>
      ) : (
        <ul className="space-y-4">
          {data.map((r) => (
            <li key={r.id} className="card flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
              <div className="min-w-0">
                <h2 className="break-words text-lg font-semibold">{r.title}</h2>
                <p className="mt-0.5 text-sm text-gray-600">{r.skill}, {r.minutes} minutes, {plural(r.credits, 'credit')}. Posted {shortTime(r.createdAt)}.</p>
                {r.details && <p className="mt-2 whitespace-pre-line break-words text-gray-700">{r.details}</p>}
                {tab === 'open' && <p className="mt-3 flex flex-wrap items-center gap-3 text-sm"><PersonLink id={r.userId} name={r.userName} /><Rating {...r} /></p>}
              </div>
              <div className="shrink-0">
                {tab === 'open' ? (
                  r.offered ? <Badge tone="blue">You offered to help</Badge>
                    : <button className={r.canHelp ? 'btn-primary' : 'btn-plain'} onClick={() => setHelping(r)}>Offer to help</button>
                ) : r.status === 'open' ? (
                  <div className="flex flex-wrap gap-2">
                    {r.offers > 0 && <Link to="/sessions" className="btn-primary">See {plural(r.offers, 'offer')}</Link>}
                    <button className="btn-plain" disabled={busy} onClick={() => run(() => api('POST', `/requests/${r.id}/close`), 'Request closed')}>Close request</button>
                  </div>
                ) : <Badge tone={r.status === 'matched' ? 'green' : 'gray'}>{r.status === 'matched' ? 'Helper found' : 'Closed'}</Badge>}
              </div>
            </li>
          ))}
        </ul>
      )}
      {urgent && <InstantForm onClose={() => setUrgent(false)} />}
      {asking && <AskForm onClose={() => setAsking(false)} onDone={() => { setAsking(false); setTab('mine'); }} />}
      {helping && <SessionForm mode="offer" requestId={helping.id} learnerName={helping.userName} minutes={helping.minutes} onClose={() => setHelping(null)} onDone={() => setHelping(null)} />}
    </>
  );
}

function AskForm({ onClose, onDone }: { onClose: () => void; onDone: () => void }) {
  const me = useMe();
  const skills = useFetch<SkillList>('/skills');
  const { busy, error, run } = useAction();
  const [skill, setSkill] = useState({ name: '', category: 'Other' });
  const [title, setTitle] = useState('');
  const [details, setDetails] = useState('');
  const [minutes, setMinutes] = useState(30);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (await run(() => api('POST', '/requests', { title, details, minutes, skill: skill.name, category: skill.category }), 'Request posted')) onDone();
  };
  return (
    <Modal title="Ask for help" onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <Field label="What do you need help with?">{(id) => <input id={id} className="input" required minLength={5} maxLength={100} placeholder="Understanding recursion before my exam" value={title} onChange={(e) => setTitle(e.target.value)} />}</Field>
        <SkillInput label="Skill" list={skills.data} value={skill} onChange={setSkill} required />
        <Field label="Length" hint={`You have ${plural(me.credits, 'credit')}. They are only used once you accept an offer.`}>
          {(id) => <select id={id} className="input" value={minutes} onChange={(e) => setMinutes(Number(e.target.value))}>{LENGTHS.map((l) => <option key={l.minutes} value={l.minutes}>{l.label}</option>)}</select>}
        </Field>
        <Field label="Details (optional)">{(id) => <textarea id={id} className="input" rows={4} maxLength={1000} placeholder="What have you tried, and when are you free?" value={details} onChange={(e) => setDetails(e.target.value)} />}</Field>
        <ErrorNote>{error}</ErrorNote>
        <div className="flex justify-end gap-2"><button type="button" className="btn-plain" onClick={onClose}>Cancel</button><button className="btn-primary" disabled={busy}>Post request</button></div>
      </form>
    </Modal>
  );
}
