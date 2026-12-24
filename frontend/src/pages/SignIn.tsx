import { useState, type FormEvent } from 'react';
import { Link, Navigate, useLocation } from 'react-router-dom';
import { api, type Me } from '../api';
import { useAction, useApp } from '../state';
import { ErrorNote, Field } from '../ui';
import { AuthCard } from '../Public';

export default function SignIn({ mode }: { mode: 'login' | 'signup' }) {
  const { me, setMe } = useApp();
  const { busy, error, run } = useAction();
  const from = (useLocation().state as { from?: string } | null)?.from ?? '/';
  const [form, setForm] = useState({ name: '', email: '', password: '' });
  const signup = mode === 'signup';
  if (me) return <Navigate to={signup ? '/settings' : from} replace />;

  const set = (key: keyof typeof form) => (e: { target: { value: string } }) => setForm({ ...form, [key]: e.target.value });
  const submit = (e: FormEvent) => {
    e.preventDefault();
    run(async () => setMe(await api<Me>('POST', signup ? '/signup' : '/login', form)));
  };

  return (
    <AuthCard title={signup ? 'Create your account' : 'Sign in'} intro={signup ? 'You start with 4 credits, enough for 2 hours of learning.' : 'Welcome back to SkillBridge.'}
      below={<>{signup ? 'Already have an account? ' : 'New to SkillBridge? '}<Link to={signup ? '/login' : '/signup'} className="link">{signup ? 'Sign in' : 'Create an account'}</Link></>}>
      <form onSubmit={submit} className="space-y-5">
        {signup && <Field label="Full name">{(id) => <input id={id} className="input" required maxLength={60} autoComplete="name" value={form.name} onChange={set('name')} />}</Field>}
        <Field label="Email">{(id) => <input id={id} type="email" className="input" required maxLength={200} autoComplete="email" value={form.email} onChange={set('email')} />}</Field>
        <Field label="Password" hint={signup ? 'At least 8 characters' : <Link to="/forgot-password" className="link">Forgot your password?</Link>}>
          {(id) => <input id={id} type="password" className="input" required minLength={signup ? 8 : undefined} autoComplete={signup ? 'new-password' : 'current-password'} value={form.password} onChange={set('password')} />}
        </Field>
        <ErrorNote>{error}</ErrorNote>
        <button className="btn-primary w-full" disabled={busy}>{signup ? 'Create account' : 'Sign in'}</button>
        {signup && <p className="text-xs leading-5 text-gray-600">By creating an account you confirm you are 18 or older and agree to the <Link to="/terms" className="link">Terms</Link> and <Link to="/privacy" className="link">Privacy Policy</Link>.</p>}
      </form>
    </AuthCard>
  );
}
