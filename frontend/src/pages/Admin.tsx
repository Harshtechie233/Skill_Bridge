import { useEffect, useState, type FormEvent } from 'react';
import { api, type Account, type Community as CommunityData, type Dispute, type Overview, type Report } from '../api';
import { useAction, useFetch, useMe } from '../state';
import { date, dateTime, plural } from '../format';
import { Badge, Empty, ErrorNote, Field, Modal, PageTitle, Pending, PersonLink, Tabs } from '../ui';
import NotFound from './NotFound';

type Tab = 'reports' | 'disputes' | 'members' | 'community';
type Ask = { title: string; text: string; button: string; path: string; done: string };

export default function Admin() {
  const me = useMe();
  return me.adminTasks === null ? <NotFound /> : <AdminArea />;
}

function AdminArea() {
  const { data } = useFetch<Overview>('/admin/overview');
  const [tab, setTab] = useState<Tab>('reports');
  const [ask, setAsk] = useState<Ask | null>(null);
  const stats = data && [
    ['Members', data.members, `${data.newMembers} new this week`], ['Sessions completed', data.completed, `${data.booked} booked now`],
    ['Open help requests', data.openRequests, 'waiting for a helper'], ['Needs attention', data.openReports + data.disputes, 'reports and disputes'],
  ] as const;
  const count = (n?: number) => (n ? ` (${n})` : '');
  return (
    <>
      <PageTitle title="Admin">Keep the community safe.</PageTitle>
      {stats && (
        <dl className="mb-8 grid grid-cols-2 gap-4 lg:grid-cols-4">
          {stats.map(([label, n, note]) => (
            <div key={label} className="card p-4"><dt className="text-sm text-gray-600">{label}</dt><dd className="mt-1 text-2xl font-semibold tabular-nums">{n}</dd><dd className="text-xs text-gray-600">{note}</dd></div>
          ))}
        </dl>
      )}
      <Tabs label="Admin section" value={tab} onChange={setTab} options={[['reports', `Reports${count(data?.openReports)}`], ['disputes', `Disputed sessions${count(data?.disputes)}`], ['members', 'Members'], ['community', 'Questions and colleges']]} />
      {tab === 'reports' ? <Reports ask={setAsk} /> : tab === 'disputes' ? <Disputes ask={setAsk} /> : tab === 'members' ? <Members ask={setAsk} /> : <Community />}
      {ask && <Confirm {...ask} onClose={() => setAsk(null)} />}
    </>
  );
}

const suspend = (id: number, name: string): Ask => ({
  title: `Suspend ${name}?`, button: 'Suspend account', path: `/admin/users/${id}/suspend`, done: `${name} is suspended`,
  text: 'They are signed out and hidden, and their open sessions are cancelled and refunded. You can restore the account later, but not the sessions.',
});

function Confirm({ title, text, button, path, done, onClose }: Ask & { onClose: () => void }) {
  const { busy, error, run } = useAction();
  return (
    <Modal title={title} onClose={onClose}>
      <p className="text-gray-700">{text}</p>
      <div className="mt-4"><ErrorNote>{error}</ErrorNote></div>
      <div className="mt-6 flex justify-end gap-2">
        <button className="btn-plain" onClick={onClose}>Go back</button>
        <button className="btn-primary" disabled={busy} onClick={async () => { if (await run(() => api('POST', path), done)) onClose(); }}>{button}</button>
      </div>
    </Modal>
  );
}

function Reports({ ask }: { ask: (a: Ask) => void }) {
  const [resolved, setResolved] = useState(false);
  const [resolving, setResolving] = useState<Report | null>(null);
  const { data, error } = useFetch<Report[]>(`/admin/reports${resolved ? '?resolved=1' : ''}`);
  return (
    <>
      <label className="mb-4 flex items-center gap-2 text-sm text-gray-700"><input type="checkbox" className="h-4 w-4 accent-brand-600" checked={resolved} onChange={(e) => setResolved(e.target.checked)} />Show resolved reports</label>
      {!data ? <Pending error={error} /> : !data.length ? <Empty title={resolved ? 'Nothing resolved yet' : 'No open reports'} /> : (
        <ul className="space-y-4">
          {data.map((r) => (
            <li key={r.id} className="card">
              <div className="flex flex-wrap items-center gap-2"><Badge tone="red">{r.reason}</Badge>{Boolean(r.suspended) && <Badge>Suspended</Badge>}<span className="text-sm text-gray-600">{dateTime(r.createdAt)}</span></div>
              <p className="mt-3 text-sm text-gray-700"><PersonLink id={r.reporterId} name={r.reporterName} /> reported <PersonLink id={r.subjectId} name={r.subjectName} /> ({plural(r.subjectReports, 'report')} in total)</p>
              <p className="mt-2 whitespace-pre-line break-words">{r.details}</p>
              {r.resolvedAt ? <p className="mt-3 border-t border-gray-200 pt-3 text-sm text-gray-700">Resolved {date(r.resolvedAt)}: {r.outcome}</p> : (
                <div className="mt-4 flex flex-wrap gap-2">
                  <button className="btn-primary" onClick={() => setResolving(r)}>Mark resolved</button>
                  {!r.suspended && <button className="btn-danger" onClick={() => ask(suspend(r.subjectId, r.subjectName))}>Suspend {r.subjectName}</button>}
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
      {resolving && <Resolve report={resolving} onClose={() => setResolving(null)} />}
    </>
  );
}

function Resolve({ report, onClose }: { report: Report; onClose: () => void }) {
  const { busy, error, run } = useAction();
  const [outcome, setOutcome] = useState('');
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (await run(() => api('POST', `/admin/reports/${report.id}/resolve`, { outcome }), 'Report resolved')) onClose();
  };
  return (
    <Modal title="Mark resolved" onClose={onClose}>
      <form onSubmit={submit} className="space-y-5">
        <Field label="What did you do?" hint="Only admins see this.">{(id) => <textarea id={id} className="input" rows={3} required maxLength={300} value={outcome} onChange={(e) => setOutcome(e.target.value)} />}</Field>
        <ErrorNote>{error}</ErrorNote>
        <div className="flex justify-end gap-2"><button type="button" className="btn-plain" onClick={onClose}>Cancel</button><button className="btn-primary" disabled={busy}>Mark resolved</button></div>
      </form>
    </Modal>
  );
}

function Disputes({ ask }: { ask: (a: Ask) => void }) {
  const { data, error } = useFetch<Dispute[]>('/admin/disputes');
  if (!data) return <Pending error={error} />;
  if (!data.length) return <Empty title="No disputed sessions" />;
  const settle = (d: Dispute, outcome: 'refund' | 'pay') => {
    const to = outcome === 'refund' ? d.learnerName : d.teacherName;
    ask({ title: `Give the credits to ${to}?`, text: `${plural(d.credits, 'credit')} will go to ${to} and both people will be told. This can't be undone.`, button: outcome === 'refund' ? 'Refund' : 'Pay', path: `/admin/disputes/${d.id}/${outcome}`, done: 'Session settled' });
  };
  return (
    <ul className="space-y-4">
      {data.map((d) => (
        <li key={d.id} className="card">
          <h2 className="font-semibold">{d.skill}, {dateTime(d.startsAt)}</h2>
          <p className="mt-1 text-sm text-gray-700">Learner <PersonLink id={d.learnerId} name={d.learnerName} />, teacher <PersonLink id={d.teacherId} name={d.teacherName} />. {plural(d.credits, 'credit')} on hold.</p>
          <div className="mt-4 flex flex-wrap gap-2"><button className="btn-plain" onClick={() => settle(d, 'refund')}>Refund {d.learnerName}</button><button className="btn-plain" onClick={() => settle(d, 'pay')}>Pay {d.teacherName}</button></div>
        </li>
      ))}
    </ul>
  );
}

function Members({ ask }: { ask: (a: Ask) => void }) {
  const [q, setQ] = useState('');
  const [search, setSearch] = useState('');
  useEffect(() => {
    const timer = setTimeout(() => setSearch(q.trim()), 250);
    return () => clearTimeout(timer);
  }, [q]);
  const { data, error } = useFetch<Account[]>(`/admin/users?q=${encodeURIComponent(search)}`);
  return (
    <>
      <input type="search" aria-label="Search by name or email" placeholder="Search by name or email" className="input mb-4 sm:max-w-sm" maxLength={100} value={q} onChange={(e) => setQ(e.target.value)} />
      {!data ? <Pending error={error} /> : !data.length ? <Empty title="Nobody found" /> : (
        <div className="overflow-x-auto rounded-xl border border-gray-200 bg-white shadow-card">
          <table className="w-full min-w-[40rem] text-left text-sm">
            <thead className="border-b border-gray-200 bg-gray-50 text-gray-600"><tr>{['Name', 'Email', 'Joined', 'Status', ''].map((h) => <th key={h} scope="col" className="px-4 py-3 font-medium">{h || <span className="sr-only">Actions</span>}</th>)}</tr></thead>
            <tbody className="divide-y divide-gray-100">
              {data.map((u) => (
                <tr key={u.id}>
                  <td className="px-4 py-3">{u.suspended ? <span className="font-semibold">{u.name}</span> : <PersonLink id={u.id} name={u.name} />}</td>
                  <td className="px-4 py-3 text-gray-700">{u.email}</td>
                  <td className="whitespace-nowrap px-4 py-3 text-gray-700">{date(u.createdAt)}</td>
                  <td className="px-4 py-3">{u.suspended ? <Badge tone="red">Suspended</Badge> : u.isAdmin ? <Badge tone="blue">Admin</Badge> : u.verified ? <Badge tone="green">Active</Badge> : <Badge tone="amber">Email not confirmed</Badge>}</td>
                  <td className="space-x-4 whitespace-nowrap px-4 py-3 text-right">
                    {u.photo && <button className="link" onClick={() => ask({ title: `Remove ${u.name}'s photo?`, text: 'Their initials are shown instead. They can add another photo.', button: 'Remove photo', path: `/admin/users/${u.id}/remove-photo`, done: 'Photo removed' })}>Remove photo</button>}
                    {u.suspended ? <button className="link" onClick={() => ask({ title: `Restore ${u.name}?`, text: 'They will be able to sign in and be found again.', button: 'Restore account', path: `/admin/users/${u.id}/restore`, done: `${u.name} is restored` })}>Restore</button>
                      : !u.isAdmin && <button className="font-semibold text-red-700 hover:underline" onClick={() => ask(suspend(u.id, u.name))}>Suspend</button>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}

function Community() {
  const { data, error } = useFetch<CommunityData>('/admin/community');
  const { busy, error: failed, run } = useAction();
  const [college, setCollege] = useState({ name: '', domain: '' });
  if (!data) return <Pending error={error} />;
  const add = async (e: FormEvent) => { e.preventDefault(); if (await run(() => api('POST', '/admin/colleges', college), 'College added')) setCollege({ name: '', domain: '' }); };
  return (
    <div className="space-y-10">
      <ErrorNote>{failed}</ErrorNote>
      <section>
        <h2 className="mb-3 text-lg font-semibold">Questions</h2>
        {!data.questions.length ? <Empty title="No open questions">They come from the Contact page.</Empty> : (
          <ul className="space-y-4">{data.questions.map((q) => (
            <li key={q.id} className="card"><p className="break-words text-sm text-gray-700">{q.name}, <a className="link" href={`mailto:${q.email}`}>{q.email}</a>, {date(q.createdAt)}</p>
              <p className="mt-2 whitespace-pre-line break-words text-gray-700">{q.message}</p>
              <button className="btn-plain mt-4" disabled={busy} onClick={() => run(() => api('POST', `/admin/questions/${q.id}/done`), 'Question closed')}>Mark done</button></li>
          ))}</ul>
        )}
      </section>
      <section>
        <h2 className="mb-1 text-lg font-semibold">Colleges</h2>
        <p className="mb-4 text-sm text-gray-600">Students with a confirmed address at one of these domains get a college badge and can look for people at their own college.</p>
        {data.colleges.length > 0 && <ul className="mb-6 space-y-4">{data.colleges.map((c) => <li key={c.id} className="card"><h3 className="font-semibold">{c.name}</h3><p className="mt-1 break-words text-sm text-gray-700">@{c.domain}, {plural(c.members, 'student')}</p></li>)}</ul>}
        <form onSubmit={add} className="card grid items-end gap-4 sm:grid-cols-[1fr_1fr_auto]">
          <Field label="College name">{(id) => <input id={id} className="input" required minLength={2} maxLength={120} value={college.name} onChange={(e) => setCollege({ ...college, name: e.target.value })} />}</Field>
          <Field label="Email domain">{(id) => <input id={id} className="input" required maxLength={100} placeholder="college.ac.in" value={college.domain} onChange={(e) => setCollege({ ...college, domain: e.target.value })} />}</Field>
          <button className="btn-primary" disabled={busy}>Add college</button>
        </form>
      </section>
    </div>
  );
}
