import { useState, type FormEvent } from 'react';
import { api, type Skill } from './api';
import { useAction, useMe } from './state';
import { LENGTHS, plural, toInputTime } from './format';
import { ErrorNote, Field, Modal } from './ui';

type Props = { onClose: () => void; onDone: () => void } & (
  | { mode: 'book'; teacherId: number; teacherName: string; skills: Skill[] }
  | { mode: 'offer'; requestId: number; learnerName: string; minutes: number }
  | { mode: 'move'; sessionId: number; otherName: string; startsAt: number; place: string }
);

const TITLES = { book: 'Book a session', offer: 'Offer to help', move: 'Suggest a new time' };

/** One form for proposing a time: booking a teacher, offering help, or rescheduling. */
export function SessionForm(props: Props) {
  const me = useMe();
  const { busy, error, run } = useAction();
  const [skillId, setSkillId] = useState(props.mode === 'book' ? props.skills[0]?.id : 0);
  const [minutes, setMinutes] = useState(60);
  const [when, setWhen] = useState(() => {
    if (props.mode === 'move') return toInputTime(props.startsAt);
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    tomorrow.setHours(17, 0, 0, 0);
    return toInputTime(tomorrow.getTime());
  });
  const [place, setPlace] = useState(props.mode === 'move' ? props.place : '');
  const [note, setNote] = useState('');

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const startsAt = new Date(when).getTime();
    const ok = await run(() => {
      if (props.mode === 'book') return api('POST', '/sessions', { teacherId: props.teacherId, skillId, minutes, startsAt, place, note });
      if (props.mode === 'offer') return api('POST', `/requests/${props.requestId}/offer`, { startsAt, place, note });
      return api('POST', `/sessions/${props.sessionId}/reschedule`, { startsAt, place });
    }, props.mode === 'book' ? `Request sent to ${props.teacherName}` : props.mode === 'offer' ? `Offer sent to ${props.learnerName}` : `New time sent to ${props.otherName}`);
    if (ok) props.onDone();
  };

  const explain = props.mode === 'book'
    ? `You have ${plural(me.credits, 'credit')}. They are only used once ${props.teacherName} accepts.`
    : props.mode === 'offer'
      ? `You'll earn ${plural(props.minutes / 30, 'credit')} for ${props.minutes} minutes once ${props.learnerName} accepts and the session is done.`
      : `${props.otherName} will need to accept the new time.`;

  return (
    <Modal title={TITLES[props.mode]} onClose={props.onClose}>
      <form onSubmit={submit} className="space-y-4">
        <p className="text-sm text-gray-600">{explain}</p>
        {props.mode === 'book' && (
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Skill">
              {(id) => (
                <select id={id} className="input" value={skillId} onChange={(e) => setSkillId(Number(e.target.value))}>
                  {props.skills.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                </select>
              )}
            </Field>
            <Field label="Length">
              {(id) => (
                <select id={id} className="input" value={minutes} onChange={(e) => setMinutes(Number(e.target.value))}>
                  {LENGTHS.map((l) => <option key={l.minutes} value={l.minutes}>{l.label}</option>)}
                </select>
              )}
            </Field>
          </div>
        )}
        <Field label="Date and time" hint="In your own time zone">
          {(id) => <input id={id} type="datetime-local" className="input" required value={when} onChange={(e) => setWhen(e.target.value)} />}
        </Field>
        <Field label="Meeting link or place (optional)" hint="Leave empty to use the built-in video call.">
          {(id) => <input id={id} className="input" maxLength={300} placeholder="A video call link, or the library, 2nd floor" value={place} onChange={(e) => setPlace(e.target.value)} />}
        </Field>
        {props.mode !== 'move' && (
          <Field label="Note (optional)">
            {(id) => <textarea id={id} className="input" rows={3} maxLength={500} placeholder="What should you cover?" value={note} onChange={(e) => setNote(e.target.value)} />}
          </Field>
        )}
        <ErrorNote>{error}</ErrorNote>
        <div className="flex justify-end gap-2">
          <button type="button" className="btn-plain" onClick={props.onClose}>Cancel</button>
          <button className="btn-primary" disabled={busy}>{props.mode === 'book' ? 'Send request' : props.mode === 'offer' ? 'Send offer' : 'Suggest time'}</button>
        </div>
      </form>
    </Modal>
  );
}
