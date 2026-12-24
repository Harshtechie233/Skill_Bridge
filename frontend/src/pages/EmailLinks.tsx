import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api, errorText, type Config, type Me } from '../api';
import { useAction, useApp, useFetch } from '../state';
import { ErrorNote, Field, Loading } from '../ui';
import { AuthCard } from '../Public';

export function ForgotPassword() {
  const { busy, error, run } = useAction();
  const { data: config } = useFetch<Config>('/config');
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (await run(() => api('POST', '/forgot-password', { email }))) setSent(true);
  };
  const back = <Link to="/login" className="link">Back to sign in</Link>;
  if (sent) {
    return (
      <AuthCard title="Check your email" below={back}
        intro={<>If an account uses <strong className="break-all">{email}</strong>, we sent it a link to choose a new password. The link works for 1 hour. Check your spam folder if you don't see it.</>}>
        {config && !config.sendsEmail && <p className="rounded-lg bg-gray-100 px-3 py-2.5 text-sm text-gray-800">This copy of SkillBridge has no email service yet, so the link was printed in the server's terminal instead.</p>}
      </AuthCard>
    );
  }
  return (
    <AuthCard title="Reset your password" intro="Enter your email and we'll send you a link to choose a new password." below={back}>
      <form onSubmit={submit} className="space-y-5">
        <Field label="Email">{(id) => <input id={id} type="email" className="input" required maxLength={200} autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />}</Field>
        <ErrorNote>{error}</ErrorNote>
        <button className="btn-primary w-full" disabled={busy}>Send link</button>
      </form>
    </AuthCard>
  );
}

export function ResetPassword() {
  const { setMe } = useApp();
  const navigate = useNavigate();
  const { busy, error, run } = useAction();
  const [token] = useState(() => window.location.hash.slice(1));
  const [password, setPassword] = useState('');
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (await run(async () => setMe(await api<Me>('POST', '/reset-password', { token, password })), 'Password changed')) navigate('/', { replace: true });
  };
  return (
    <AuthCard title="Choose a new password" intro="This signs you out on every other device." below={<Link to="/forgot-password" className="link">Ask for a new link</Link>}>
      <form onSubmit={submit} className="space-y-5">
        <Field label="New password" hint="At least 8 characters">{(id) => <input id={id} type="password" className="input" required minLength={8} autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} />}</Field>
        <ErrorNote>{error}</ErrorNote>
        <button className="btn-primary w-full" disabled={busy}>Save password</button>
      </form>
    </AuthCard>
  );
}

export function VerifyEmail() {
  const { me, refresh } = useApp();
  const [state, setState] = useState<'working' | 'done' | { error: string }>('working');
  const started = useRef(false);
  useEffect(() => {
    // The link works once, so make sure it is only sent once.
    if (started.current) return;
    started.current = true;
    api('POST', '/verify', { token: window.location.hash.slice(1) })
      .then(() => { setState('done'); refresh(); })
      .catch((err) => setState({ error: errorText(err) }));
  }, [refresh]);
  if (state === 'working') return <AuthCard title="Confirming your email"><Loading /></AuthCard>;
  if (state === 'done') return <AuthCard title="Email confirmed" intro="You can now book sessions and message other students."><Link to="/" className="btn-primary w-full">{me ? 'Continue' : 'Sign in'}</Link></AuthCard>;
  return (
    <AuthCard title="Couldn't confirm your email">
      <ErrorNote>{state.error}</ErrorNote>
      <p className="mt-4 text-sm text-gray-600">Sign in and choose “Send again” at the top of the page to get a new link.</p>
      <Link to="/" className="btn-primary mt-6 w-full">Go to SkillBridge</Link>
    </AuthCard>
  );
}
