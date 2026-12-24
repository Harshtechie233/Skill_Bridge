import { useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ArrowDown } from 'lucide-react';
import { api, type CircleMember, type Circles as Data } from '../api';
import { useAction, useFetch, useMe } from '../state';
import { Avatar, Badge, Empty, ErrorNote, PageTitle, Pending } from '../ui';

export default function Circles() {
  const me = useMe();
  const { data, error } = useFetch<Data>('/circles');
  const { busy, error: failed, run } = useAction();
  const act = (id: number, answer: 'accept' | 'leave', done: string) => run(() => api('POST', `/circles/${id}/${answer}`), done);
  return (
    <>
      <PageTitle title="Skill circles">No direct swap? Three or four people can each teach the next one, so everybody learns.</PageTitle>
      <div className="mb-4 empty:mb-0"><ErrorNote>{failed}</ErrorNote></div>
      {!data ? <Pending error={error} /> : (
        <div className="space-y-10">
          {data.mine.length > 0 && (
            <section>
              <h2 className="mb-3 text-lg font-semibold">Your circles</h2>
              <ul className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                {data.mine.map((c) => {
                  const at = c.members.findIndex((m) => m.userId === me.id);
                  const teacher = c.members[(at + c.members.length - 1) % c.members.length];
                  const joined = c.members[at].accepted;
                  return (
                    <Circle key={c.id} members={c.members} badge={c.status === 'active' ? <Badge tone="green">Everyone joined</Badge> : joined ? <Badge tone="blue">Waiting for others</Badge> : <Badge tone="amber">Waiting for you</Badge>}>
                      {c.status === 'active' && <Link to={`/people/${teacher.userId}`} className="btn-primary">Book {teacher.name.split(' ')[0]} for {teacher.skill}</Link>}
                      {!joined && <button className="btn-primary" disabled={busy} onClick={() => act(c.id, 'accept', 'You joined the circle')}>Join circle</button>}
                      <Leave joined={Boolean(joined)} busy={busy} onLeave={() => act(c.id, 'leave', 'You left the circle')} />
                    </Circle>
                  );
                })}
              </ul>
            </section>
          )}
          <section>
            <h2 className="mb-3 text-lg font-semibold">Circles you could start</h2>
            {data.suggestions.length ? (
              <ul className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                {data.suggestions.map((members) => (
                  <Circle key={members.map((m) => m.userId).join()} members={members}>
                    <button className="btn-primary" disabled={busy} onClick={() => run(() => api('POST', '/circles', { members: members.map(({ userId, skillId }) => ({ userId, skillId })) }), 'Invitations sent')}>Invite everyone</button>
                  </Circle>
                ))}
              </ul>
            ) : (
              <Empty title="No circle found yet">{me.offers.length && me.wants.length ? 'More skills on your profile means more chances of a circle. We look again each time you open this page.' : <><Link to="/settings" className="link">Add skills you teach and want to learn</Link> and we'll look for circles.</>}</Empty>
            )}
          </section>
        </div>
      )}
    </>
  );
}

function Leave({ joined, busy, onLeave }: { joined: boolean; busy: boolean; onLeave: () => void }) {
  const [sure, setSure] = useState(false);
  if (!sure) return <button className="btn-plain" onClick={() => setSure(true)}>{joined ? 'Leave' : 'Decline'}</button>;
  return <button className="btn-danger" disabled={busy} onClick={onLeave}>End it for everyone</button>;
}

function Circle({ members, badge, children }: { members: CircleMember[]; badge?: ReactNode; children: ReactNode }) {
  const me = useMe();
  const name = (m: CircleMember) => (m.userId === me.id ? 'You' : m.name);
  return (
    <li className="card flex flex-col">
      {badge && <div className="mb-4">{badge}</div>}
      <ol className="mb-5">
        {members.map((m, i) => (
          <li key={m.userId}>
            <div className="flex items-center gap-3">
              <Avatar name={m.name} photo={m.photo} />
              <div className="min-w-0"><p className="truncate font-semibold">{m.userId === me.id ? 'You' : <Link to={`/people/${m.userId}`} className="hover:underline">{m.name}</Link>}</p>
                <p className="text-sm text-gray-600">{m.userId === me.id ? 'teach' : 'teaches'} <strong className="font-semibold text-gray-900">{m.skill}</strong> to {name(members[(i + 1) % members.length]).replace('You', 'you')}</p></div>
            </div>
            {i < members.length - 1 && <ArrowDown aria-hidden className="my-1 ml-3.5 h-4 w-4 text-brand-600" />}
          </li>
        ))}
      </ol>
      <div className="mt-auto flex flex-wrap gap-2">{children}</div>
    </li>
  );
}
