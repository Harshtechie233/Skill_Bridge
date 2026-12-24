import { useState } from 'react';
import { api, type Notes, type Session } from './api';
import { useAction, useFetch } from './state';
import { ErrorNote, Field, Modal, Pending, Tabs } from './ui';

const TEXT = {
  plan: { label: 'What should this session achieve? (optional)', hint: 'We add the skill, level, length and booking note.', placeholder: 'I want to write my first loop without help', button: 'Write a plan', max: 500 },
  recap: { label: 'Rough notes from the session', hint: 'A few lines are enough.', placeholder: 'for loops, range(), off by one mistakes, still confused about nested loops', button: 'Write recap and practice', max: 5000 },
};

/** Plans a session, or turns rough notes into a recap with practice questions. Both people see the result. */
export function SessionHelper({ session, onClose }: { session: Session; onClose: () => void }) {
  const { data, error } = useFetch<Notes>(`/sessions/${session.id}/notes`);
  const [kind, setKind] = useState<'plan' | 'recap'>(session.startsAt > Date.now() ? 'plan' : 'recap');
  const [input, setInput] = useState({ plan: '', recap: '' });
  const { busy, error: failed, run } = useAction();
  const note = data?.notes.find((n) => n.kind === kind);
  const text = TEXT[kind];
  return (
    <Modal title={`AI helper: ${session.skill}`} onClose={onClose}>
      {!data ? <Pending error={error} /> : (
        <>
          <Tabs label="What to write" value={kind} onChange={setKind} options={[['plan', 'Session plan'], ['recap', 'Recap and practice']]} />
          {note && <div className="mb-5 max-h-72 overflow-y-auto whitespace-pre-line break-words rounded-lg bg-gray-50 p-4 text-sm leading-6">{note.body}</div>}
          {data.enabled ? (
            <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); run(() => api('POST', `/sessions/${session.id}/ai/${kind}`, { input: input[kind] }), note ? 'Updated' : 'Ready'); }}>
              <Field label={text.label} hint={text.hint}>{(id) => <textarea id={id} className="input" rows={3} required={kind === 'recap'} minLength={kind === 'recap' ? 20 : undefined} maxLength={text.max} placeholder={text.placeholder} value={input[kind]} onChange={(e) => setInput({ ...input, [kind]: e.target.value })} />}</Field>
              <p className="text-sm text-gray-600">What you write here goes to Claude, an AI service by Anthropic. We don't add names, emails or chat messages, so leave private details out too. {session.otherName} will see the result. AI can be wrong, so check it.</p>
              <ErrorNote>{failed}</ErrorNote>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-sm text-gray-600">{data.left} left this month</p>
                <button className="btn-primary" disabled={busy || data.left < 1}>{busy ? 'Writing…' : note ? 'Write again' : text.button}</button>
              </div>
            </form>
          ) : !note && <p className="text-sm text-gray-700">The AI helper isn't switched on yet.</p>}
        </>
      )}
    </Modal>
  );
}
