import { useEffect, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { Zap } from 'lucide-react';
import { api, type Instant, type SkillList } from './api';
import { live, useAction, useApp, useFetch, useMe, useNow, type InstantMatch } from './state';
import { plural } from './format';
import { ErrorNote, Field, Modal } from './ui';
import { SkillInput } from './SkillInput';

/** Shown on every page: people who need help right now, and your own call for help. */
export function InstantBar() {
  const navigate = useNavigate();
  const { toast } = useApp();
  const now = useNow();
  const { data } = useFetch<Instant>('/instant');
  const { busy, error, run } = useAction();
  useEffect(() => {
    const matched = (e: Event) => {
      const { room, name } = (e as CustomEvent<InstantMatch>).detail;
      toast(`${name} is ready to help`);
      navigate(`/call/${room}`);
    };
    live.addEventListener('instant', matched);
    return () => live.removeEventListener('instant', matched);
  }, [navigate, toast]);

  const mine = data?.mine && data.mine.endsAt > now ? data.mine : null;
  const ask = data?.forMe.find((r) => r.endsAt > now);
  if (!mine && !ask && !error) return null;
  return (
    <div className="border-b border-brand-200 bg-brand-50">
      <div className="mx-auto flex max-w-6xl flex-col gap-3 px-4 py-3 text-sm text-brand-950 sm:px-6">
        {mine && (
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <span aria-hidden className="h-5 w-5 shrink-0 animate-spin rounded-full border-2 border-brand-200 border-t-brand-600" />
            <p className="flex-1 basis-60">Looking for a {mine.skill} teacher. Keep SkillBridge open: the call starts when someone accepts.</p>
            <button className="font-semibold underline underline-offset-2" disabled={busy} onClick={() => run(() => api('POST', `/instant/${mine.id}/cancel`), 'Stopped looking')}>Stop looking</button>
          </div>
        )}
        {ask && (
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <Zap aria-hidden className="h-5 w-5 shrink-0 text-brand-600" />
            <p className="min-w-0 flex-1 basis-60 break-words"><strong>{ask.userName} needs {ask.skill} help now:</strong> {ask.topic}</p>
            <button className="btn-primary" disabled={busy} onClick={() => run(async () => {
              const { room } = await api<{ room: string }>('POST', `/instant/${ask.id}/accept`);
              navigate(`/call/${room}`);
            })}>Help now, earn 1 credit</button>
          </div>
        )}
        <ErrorNote>{error}</ErrorNote>
      </div>
    </div>
  );
}

export function InstantForm({ onClose }: { onClose: () => void }) {
  const me = useMe();
  const { toast } = useApp();
  const skills = useFetch<SkillList>('/skills');
  const { busy, error, run } = useAction();
  const [skill, setSkill] = useState({ name: '', category: 'Other' });
  const [topic, setTopic] = useState('');
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const ok = await run(async () => {
      const { online } = await api<{ online: number }>('POST', '/instant', { skill: skill.name, category: skill.category, topic });
      toast(online ? `${plural(online, 'teacher')} online now. We're asking them` : "No one who teaches this is online yet. We'll ask anyone who joins in the next 10 minutes");
    });
    if (ok) onClose();
  };
  return (
    <Modal title="Get help now" onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <p className="text-sm text-gray-600">We ask everyone online who teaches this skill. The first to accept starts a 30-minute video call with you. It costs 1 credit, and you have {me.credits}.</p>
        <SkillInput label="Skill" list={skills.data} value={skill} onChange={setSkill} required />
        <Field label="What are you stuck on?">{(id) => <textarea id={id} className="input" rows={3} required minLength={5} maxLength={200} placeholder="My loop never stops and I can't see why" value={topic} onChange={(e) => setTopic(e.target.value)} />}</Field>
        <ErrorNote>{error}</ErrorNote>
        <div className="flex justify-end gap-2"><button type="button" className="btn-plain" onClick={onClose}>Cancel</button><button className="btn-primary" disabled={busy}>Ask for help</button></div>
      </form>
    </Modal>
  );
}
