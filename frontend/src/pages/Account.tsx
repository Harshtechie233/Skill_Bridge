import { useState, type FormEvent, type ReactNode } from 'react';
import { api, type Me } from '../api';
import { useAction, useApp, useFetch, useMe } from '../state';
import { setTheme, useTheme, type Theme } from '../theme';
import { Badge, ErrorNote, Field, Modal, Pending } from '../ui';

function Panel({ title, text, children }: { title: string; text?: ReactNode; children: ReactNode }) {
  return (
    <section className="card grid gap-5 p-6 lg:grid-cols-[16rem_1fr] lg:gap-10">
      <div><h2 className="font-semibold">{title}</h2>{text && <p className="mt-1 text-sm leading-6 text-gray-600">{text}</p>}</div>
      <div className="min-w-0">{children}</div>
    </section>
  );
}

export function Account() {
  return <div className="space-y-6"><EmailForm /><PasswordForm /><Appearance /><Preferences /><PassportPanel /><Blocked /><YourData /></div>;
}

function EmailForm() {
  const me = useMe();
  const { setMe } = useApp();
  const { busy, error, run } = useAction();
  const [form, setForm] = useState({ email: '', password: '' });
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (await run(async () => setMe(await api<Me>('PUT', '/me/email', form)), 'Email changed')) setForm({ email: '', password: '' });
  };
  return (
    <Panel title="Email address" text="You sign in with it and get updates there. Other members never see it.">
      <p className="mb-5 flex flex-wrap items-center gap-2 text-sm"><strong className="break-all">{me.email}</strong>{me.verified ? <Badge tone="green">Confirmed</Badge> : <Badge tone="amber">Not confirmed</Badge>}</p>
      <form onSubmit={submit} className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="New email">{(id) => <input id={id} type="email" className="input" required maxLength={200} autoComplete="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />}</Field>
          <Field label="Your password">{(id) => <input id={id} type="password" className="input" required autoComplete="current-password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />}</Field>
        </div>
        <ErrorNote>{error}</ErrorNote>
        <button className="btn-plain" disabled={busy}>Change email</button>
      </form>
    </Panel>
  );
}

function PasswordForm() {
  const { busy, error, run } = useAction();
  const [form, setForm] = useState({ current: '', next: '' });
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (await run(() => api('PUT', '/me/password', form), 'Password changed')) setForm({ current: '', next: '' });
  };
  return (
    <Panel title="Password" text="Changing it signs you out everywhere else.">
      <form onSubmit={submit} className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Current password">{(id) => <input id={id} type="password" className="input" required autoComplete="current-password" value={form.current} onChange={(e) => setForm({ ...form, current: e.target.value })} />}</Field>
          <Field label="New password" hint="At least 8 characters">{(id) => <input id={id} type="password" className="input" required minLength={8} autoComplete="new-password" value={form.next} onChange={(e) => setForm({ ...form, next: e.target.value })} />}</Field>
        </div>
        <ErrorNote>{error}</ErrorNote>
        <button className="btn-plain" disabled={busy}>Change password</button>
      </form>
    </Panel>
  );
}

const THEMES: [Theme, string][] = [['system', 'Match my device'], ['light', 'Light'], ['dark', 'Dark']];

function Appearance() {
  const { theme } = useTheme();
  return (
    <Panel title="Appearance" text="Saved on this device.">
      <fieldset className="flex flex-wrap gap-x-6 gap-y-3">
        <legend className="sr-only">Colours</legend>
        {THEMES.map(([value, label]) => (
          <label key={value} className="flex items-center gap-2 text-sm font-medium">
            <input type="radio" name="theme" className="h-4 w-4 accent-brand-600" checked={theme === value} onChange={() => setTheme(value)} />{label}
          </label>
        ))}
      </fieldset>
    </Panel>
  );
}

function Preferences() {
  const me = useMe();
  const { setMe } = useApp();
  const { busy, error, run } = useAction();
  const save = (change: object) => run(async () => setMe(await api<Me>('PUT', '/me/preferences', change)), 'Preference saved');
  return (
    <Panel title="Alerts" text="Security emails, such as password resets, are always sent.">
      <label className="flex items-start gap-3 text-sm">
        <input type="checkbox" className="mt-0.5 h-4 w-4 accent-brand-600" checked={Boolean(me.emailUpdates)} disabled={busy}
          onChange={(e) => save({ emailUpdates: e.target.checked })} />
        <span><span className="font-medium">Email me about sessions and reviews</span><span className="block text-gray-600">When someone books, answers, moves or cancels, or leaves you a review.</span></span>
      </label>
      <label className="mt-4 flex items-start gap-3 text-sm">
        <input type="checkbox" className="mt-0.5 h-4 w-4 accent-brand-600" checked={Boolean(me.reminders)} disabled={busy} onChange={(e) => save({ reminders: e.target.checked })} />
        <span><span className="font-medium">Remind me before sessions and classes</span><span className="block text-gray-600">A day before and an hour before. By email too, if those are on.</span></span>
      </label>
      <label className="mt-4 flex items-start gap-3 text-sm">
        <input type="checkbox" className="mt-0.5 h-4 w-4 accent-brand-600" checked={Boolean(me.instantHelp)} disabled={busy} onChange={(e) => save({ instantHelp: e.target.checked })} />
        <span><span className="font-medium">Show me people who need help right now</span><span className="block text-gray-600">Only while you have SkillBridge open, and only for skills you teach.</span></span>
      </label>
      <div className="mt-3 empty:hidden"><ErrorNote>{error}</ErrorNote></div>
    </Panel>
  );
}

function PassportPanel() {
  const me = useMe();
  const { refresh, toast } = useApp();
  const { busy, error, run } = useAction();
  const url = `${window.location.origin}/p/${me.passport}`;
  const turn = (on: boolean) => run(() => api('PUT', '/me/passport', { on }), on ? 'Your passport is public' : 'Your passport is private');
  const copy = async () => {
    try { await navigator.clipboard.writeText(url); toast('Link copied'); } catch { refresh(); }
  };
  return (
    <Panel title="Skill passport" text="A public page showing what you've taught here, for your CV or LinkedIn.">
      {me.passport ? (
        <div className="space-y-4">
          <p className="text-sm text-gray-700">Anyone with this link can see your name, photo, bio, confirmed college, teaching record and reviews, without reviewers' names.</p>
          <input readOnly aria-label="Passport link" className="input" value={url} onFocus={(e) => e.target.select()} />
          <div className="flex flex-wrap gap-2"><button className="btn-primary" onClick={copy}>Copy link</button><a href={url} target="_blank" rel="noopener" className="btn-plain">Open</a><button className="btn-danger" disabled={busy} onClick={() => turn(false)}>Make private</button></div>
          <p className="text-sm text-gray-600">Making it private stops the link. Turning it on again gives you a new one.</p>
        </div>
      ) : (
        <div className="space-y-4"><p className="text-sm text-gray-700">Private. If you turn it on, anyone with the link can see your name, photo, bio, confirmed college, teaching record and reviews.</p>
          <button className="btn-plain" disabled={busy} onClick={() => turn(true)}>Make public</button></div>
      )}
      <div className="mt-3 empty:hidden"><ErrorNote>{error}</ErrorNote></div>
    </Panel>
  );
}

function Blocked() {
  const { data, error } = useFetch<{ id: number; name: string }[]>('/blocks');
  const { busy, error: failed, run } = useAction();
  return (
    <Panel title="Blocked people" text="They can't find, message or book you.">
      {!data ? <Pending error={error} /> : !data.length ? <p className="text-sm text-gray-600">You haven't blocked anyone.</p> : (
        <ul className="divide-y divide-gray-100">
          {data.map((p) => (
            <li key={p.id} className="flex items-center justify-between gap-4 py-2 text-sm"><span className="font-medium">{p.name}</span>
              <button className="btn-plain" disabled={busy} onClick={() => run(() => api('POST', `/users/${p.id}/unblock`), `${p.name} is unblocked`)}>Unblock</button></li>
          ))}
        </ul>
      )}
      <ErrorNote>{failed}</ErrorNote>
    </Panel>
  );
}

function YourData() {
  const [deleting, setDeleting] = useState(false);
  return (
    <Panel title="Your data" text="Take a copy with you, or close your account.">
      <div className="flex flex-wrap gap-2">
        <a href="/api/me/export" download className="btn-plain">Download my data</a>
        <button className="btn-danger" onClick={() => setDeleting(true)}>Delete account</button>
      </div>
      {deleting && <DeleteAccount onClose={() => setDeleting(false)} />}
    </Panel>
  );
}

function DeleteAccount({ onClose }: { onClose: () => void }) {
  const me = useMe();
  const { busy, error, run } = useAction();
  const [password, setPassword] = useState('');
  const submit = (e: FormEvent) => {
    e.preventDefault();
    run(async () => { await api('POST', '/me/delete', { password }); window.location.assign('/'); });
  };
  return (
    <Modal title="Delete your account?" onClose={onClose}>
      <form onSubmit={submit} className="space-y-5">
        <ul className="list-disc space-y-1.5 pl-5 text-sm leading-6 text-gray-700">
          <li>Your profile, photo, email and skills are removed. This can't be undone.</li>
          <li>Upcoming sessions are cancelled. Sessions you already took are paid to the teacher.</li>
          <li>Your {me.credits} unused credits are lost.</li>
          <li>Messages and reviews stay for the other person, under “Deleted account”.</li>
        </ul>
        <Field label="Enter your password to confirm">{(id) => <input id={id} type="password" className="input" required autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />}</Field>
        <ErrorNote>{error}</ErrorNote>
        <div className="flex justify-end gap-2"><button type="button" className="btn-plain" onClick={onClose}>Keep my account</button><button className="btn bg-red-700 text-white hover:bg-red-800" disabled={busy}>Delete account</button></div>
      </form>
    </Modal>
  );
}
