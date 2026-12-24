import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { Star } from 'lucide-react';
import { api, type Config, type Session, type SessionStatus } from '../api';
import { useAction, useFetch, useNow } from '../state';
import { callIsOpen, dateTime, isLink, plural } from '../format';
import { Badge, Empty, ErrorNote, Field, Modal, PageTitle, Pending, PersonLink, Tabs } from '../ui';
import { SessionForm } from '../SessionForm';
import { SessionHelper } from '../SessionHelper';

const OPEN: SessionStatus[] = ['pending', 'accepted', 'disputed'];
type Dialog = { kind: 'move' | 'review' | 'helper'; session: Session } | { kind: 'confirm'; session: Session; action: string; title: string; text: string; button: string };

export default function Sessions() {
  const { data, error } = useFetch<Session[]>('/sessions');
  const { data: config } = useFetch<Config>('/config');
  const now = useNow();
  const [tab, setTab] = useState<'current' | 'past'>('current');
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const close = () => setDialog(null);
  const rows = data?.filter((s) => OPEN.includes(s.status) === (tab === 'current'));
  if (tab === 'current') rows?.sort((a, b) => a.startsAt - b.startsAt);

  return (
    <>
      <PageTitle title="Sessions">Everything you're teaching and learning.</PageTitle>
      <Tabs label="Which sessions" value={tab} onChange={setTab} options={[['current', 'Current'], ['past', 'Past']]} />
      {!rows ? <Pending error={error} /> : rows.length === 0 ? (
        <Empty title={tab === 'current' ? 'No sessions yet' : 'No past sessions'}>
          {tab === 'current' && <><Link to="/discover" className="link">Find someone</Link> to learn from, or <Link to="/requests" className="link">help with a request</Link>.</>}
        </Empty>
      ) : <ul className="space-y-4">{rows.map((s) => <SessionCard key={s.id} session={s} open={setDialog} now={now} ai={Boolean(config?.ai)} />)}</ul>}

      {dialog?.kind === 'move' && <SessionForm mode="move" sessionId={dialog.session.id} otherName={dialog.session.otherName} startsAt={dialog.session.startsAt} place={dialog.session.place} onClose={close} onDone={close} />}
      {dialog?.kind === 'helper' && <SessionHelper session={dialog.session} onClose={close} />}
      {dialog?.kind === 'review' && <ReviewForm session={dialog.session} onClose={close} />}
      {dialog?.kind === 'confirm' && <Confirm {...dialog} onClose={close} />}
    </>
  );
}

function statusText(s: Session, started: boolean) {
  switch (s.status) {
    case 'pending': return s.proposedByMe ? `Waiting for ${s.otherName}` : 'Waiting for your answer';
    case 'accepted': return !started ? 'Confirmed' : s.learning ? 'Did it happen?' : `Waiting for ${s.otherName} to confirm`;
    case 'disputed': return 'Problem reported, credits on hold';
    case 'completed': return 'Completed';
    case 'declined': return 'Declined';
    case 'cancelled': return 'Cancelled';
    case 'expired': return 'Expired without an answer';
  }
}

function SessionCard({ session: s, open, now, ai }: { session: Session; open: (d: Dialog) => void; now: number; ai: boolean }) {
  const { busy, error, run } = useAction();
  const started = s.startsAt <= now;
  const builtInCall = s.status === 'accepted' && !s.place;
  const act = (action: string, done: string) => run(() => api('POST', `/sessions/${s.id}/${action}`), done);
  const confirm = (action: string, title: string, text: string, button: string) => open({ kind: 'confirm', session: s, action, title, text, button });
  const myTurn = (s.status === 'pending' && !s.proposedByMe) || (s.status === 'accepted' && started && Boolean(s.learning));

  return (
    <li className="card">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-4">
          <div aria-hidden className="w-14 shrink-0 overflow-hidden rounded-lg border border-gray-200 text-center">
            <p className="bg-gray-100 py-0.5 text-xs font-semibold text-gray-700">{new Date(s.startsAt).toLocaleDateString(undefined, { month: 'short' })}</p>
            <p className="py-1 text-xl font-semibold tabular-nums">{new Date(s.startsAt).getDate()}</p>
          </div>
          <div className="min-w-0">
          <h2 className="text-lg font-semibold">{s.learning ? 'Learning' : 'Teaching'} {s.skill}</h2>
          <p className="text-gray-700">with <PersonLink id={s.otherId} name={s.otherName} /></p>
          </div>
        </div>
        <Badge tone={myTurn ? 'amber' : s.status === 'disputed' ? 'red' : s.status === 'accepted' ? 'green' : s.status === 'pending' ? 'blue' : 'gray'}>{statusText(s, started)}</Badge>
      </div>
      <p className="mt-4 text-sm text-gray-700">{dateTime(s.startsAt)}, {s.minutes} minutes, {s.learning ? 'costs' : 'earns'} {plural(s.credits, 'credit')}</p>
      {s.place && <p className="mt-1 break-words text-sm text-gray-700">{isLink(s.place) ? <a href={s.place} target="_blank" rel="noopener noreferrer" className="font-medium text-brand-700 underline">{s.place}</a> : `Where: ${s.place}`}</p>}
      {builtInCall && <p className="mt-1 text-sm text-gray-700">Built-in video call{callIsOpen(s, now) ? ' is open' : started ? ' has ended' : ', opens 15 minutes before the start'}</p>}
      {s.requestTitle && <p className="mt-1 text-sm text-gray-600">{s.classId ? 'Group class' : 'For the request'} “{s.requestTitle}”</p>}
      {s.note && <p className="mt-2 whitespace-pre-line break-words border-l-2 border-gray-300 pl-3 text-sm text-gray-700">{s.note}</p>}
      {s.status === 'accepted' && started && Boolean(s.learning) && <p className="mt-3 text-sm text-gray-600">Confirm to pay {s.otherName}. Without an answer, the credits go to them 3 days after the session ends.</p>}

      <div className="mt-5 flex flex-wrap gap-2 border-t border-gray-100 pt-4">
        {builtInCall && callIsOpen(s, now) && <Link to={`/call/${s.classId ? `c${s.classId}` : `s${s.id}`}`} className="btn-primary">Join call</Link>}
        {s.status === 'pending' && !s.proposedByMe && <button className="btn-primary" disabled={busy} onClick={() => act('accept', 'Session confirmed')}>Accept</button>}
        {(s.status === 'accepted' || s.status === 'disputed') && started && Boolean(s.learning) && <button className="btn-primary" disabled={busy} onClick={async () => { if (await act('complete', `${s.otherName} has been paid`)) open({ kind: 'review', session: s }); }}>Yes, it happened</button>}
        {s.status === 'completed' && !s.reviewed && <button className="btn-primary" onClick={() => open({ kind: 'review', session: s })}>Leave a review</button>}
        {ai && ['accepted', 'completed'].includes(s.status) && <button className="btn-plain" onClick={() => open({ kind: 'helper', session: s })}>AI helper</button>}
        {!s.classId && (s.status === 'pending' || (s.status === 'accepted' && !started)) && <button className="btn-plain" onClick={() => open({ kind: 'move', session: s })}>Suggest another time</button>}
        {s.status === 'accepted' && !started && <a href={`/api/sessions/${s.id}/calendar`} download className="btn-plain">Add to calendar</a>}
        <Link to={`/messages/${s.otherId}`} className="btn-plain">Message</Link>
        {s.status === 'pending' && !s.proposedByMe && <button className="btn-danger" disabled={busy} onClick={() => act('decline', 'Session declined')}>Decline</button>}
        {((s.status === 'pending' && Boolean(s.proposedByMe)) || (s.status === 'accepted' && !started)) && (
          <button className="btn-danger" onClick={() => confirm('cancel', 'Cancel this session?', s.status === 'accepted' ? `The ${plural(s.credits, 'credit')} will go back to ${s.learning ? 'you' : s.otherName}.` : `${s.otherName} will be told you cancelled.`, 'Cancel session')}>Cancel session</button>
        )}
        {s.status === 'accepted' && started && Boolean(s.learning) && <button className="btn-danger" onClick={() => confirm('dispute', 'Report a problem?', `The credits stay on hold until ${s.otherName} refunds you, you confirm the session, or an admin decides. Try messaging them first.`, 'Report problem')}>Report a problem</button>}
        {(s.status === 'accepted' || s.status === 'disputed') && started && !s.learning && <button className="btn-danger" onClick={() => confirm('cancel', "Didn't happen?", `This gives ${plural(s.credits, 'credit')} back to ${s.otherName}. You won't earn anything for this session.`, 'Refund credits')}>Refund {s.otherName}</button>}
      </div>
      <div className="mt-3 empty:hidden"><ErrorNote>{error}</ErrorNote></div>
    </li>
  );
}

function Confirm({ session, action, title, text, button, onClose }: Extract<Dialog, { kind: 'confirm' }> & { onClose: () => void }) {
  const { busy, error, run } = useAction();
  const go = async () => { if (await run(() => api('POST', `/sessions/${session.id}/${action}`), action === 'dispute' ? 'Problem reported' : 'Session cancelled')) onClose(); };
  return (
    <Modal title={title} onClose={onClose}>
      <p className="mb-4 text-gray-700">{text}</p>
      <ErrorNote>{error}</ErrorNote>
      <div className="mt-4 flex justify-end gap-2"><button className="btn-plain" onClick={onClose}>Go back</button><button className="btn-danger" disabled={busy} onClick={go}>{button}</button></div>
    </Modal>
  );
}

function ReviewForm({ session, onClose }: { session: Session; onClose: () => void }) {
  const { busy, error, run } = useAction();
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState('');
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (await run(() => api('POST', `/sessions/${session.id}/review`, { rating, comment }), 'Review posted')) onClose();
  };
  return (
    <Modal title={`Review ${session.otherName}`} onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <fieldset>
          <legend className="mb-1 text-sm font-medium">Rating</legend>
          <div className="flex gap-1">
            {[1, 2, 3, 4, 5].map((n) => (
              <label key={n} className="cursor-pointer rounded p-1 focus-within:outline focus-within:outline-2 focus-within:outline-brand-600">
                <input type="radio" name="rating" value={n} checked={rating === n} onChange={() => setRating(n)} required className="sr-only" aria-label={plural(n, 'star')} />
                <Star aria-hidden className={`h-8 w-8 ${n <= rating ? 'fill-amber-400 text-amber-400' : 'text-gray-400'}`} />
              </label>
            ))}
          </div>
        </fieldset>
        <Field label="Comment (optional)" hint="Shown on their profile with your name.">{(id) => <textarea id={id} className="input" rows={3} maxLength={500} value={comment} onChange={(e) => setComment(e.target.value)} />}</Field>
        <ErrorNote>{error}</ErrorNote>
        <div className="flex justify-end gap-2"><button type="button" className="btn-plain" onClick={onClose}>Cancel</button><button className="btn-primary" disabled={busy || !rating}>Post review</button></div>
      </form>
    </Modal>
  );
}
