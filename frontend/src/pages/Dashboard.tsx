import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Zap } from 'lucide-react';
import type { Circles, HelpRequest, Person, Session } from '../api';
import { useFetch, useMe } from '../state';
import { dateTime, plural } from '../format';
import { Empty, PageTitle, Pending } from '../ui';
import { PersonCard } from './Discover';
import { InstantForm } from '../Instant';

export default function Dashboard() {
  const me = useMe();
  const sessions = useFetch<Session[]>('/sessions');
  const matches = useFetch<{ users: Person[] }>('/users?matches=1');
  const requests = useFetch<HelpRequest[]>('/requests');
  const circles = useFetch<Circles>('/circles');
  const [urgent, setUrgent] = useState(false);
  const invited = circles.data?.mine.filter((c) => !c.members.find((m) => m.userId === me.id)?.accepted).length ?? 0;
  const possible = circles.data?.suggestions.length ?? 0;
  const needsProfile = !me.offers.length || !me.wants.length;
  const waiting = sessions.data?.filter((s) => s.status === 'pending' && !s.proposedByMe) ?? [];
  const booked = sessions.data?.filter((s) => s.status === 'accepted').length ?? 0;
  const upcoming = sessions.data?.filter((s) => s.status === 'accepted').sort((a, b) => a.startsAt - b.startsAt).slice(0, 4) ?? [];
  const canHelp = requests.data?.filter((r) => r.canHelp && !r.offered).slice(0, 3) ?? [];

  return (
    <>
      <PageTitle title={`Hi, ${me.name.split(' ')[0]}`} action={<button className="btn-primary" onClick={() => setUrgent(true)}><Zap aria-hidden className="h-4 w-4" />Get help now</button>}>
        Here's what's happening with your sessions.
      </PageTitle>
      <dl className="mb-8 grid grid-cols-2 gap-4 lg:grid-cols-4">
        {([
          ['/credits', 'Credits to spend', me.credits, me.held > 0 ? `${me.held} more on hold` : '1 credit is 30 minutes'],
          ['/sessions', 'Booked sessions', booked, waiting.length ? `${waiting.length} waiting for your answer` : 'nothing waiting for you'],
          [`/people/${me.id}`, 'Sessions taught', me.taught, 'since you joined'],
          [`/people/${me.id}`, 'Your rating', me.rating?.toFixed(1) ?? '–', me.reviewCount ? `from ${plural(me.reviewCount, 'review')}` : 'no reviews yet'],
        ] as const).map(([to, label, value, note]) => (
          <Link key={label} to={to} className="card-link p-4">
            <dt className="text-sm text-gray-600">{label}</dt>
            <dd className="mt-1 text-2xl font-semibold tabular-nums">{value}</dd>
            <dd className="mt-0.5 text-xs text-gray-600">{note}</dd>
          </Link>
        ))}
      </dl>
      {needsProfile && (
        <div className="mb-8 flex flex-wrap items-center justify-between gap-4 rounded-xl border border-brand-200 bg-brand-50 p-5">
          <p className="text-brand-950">Add {!me.offers.length && !me.wants.length ? 'the skills you can teach and want to learn' : !me.offers.length ? 'a skill you can teach' : 'a skill you want to learn'} so we can match you with people.</p>
          <Link to="/settings" className="btn-primary">Add skills</Link>
        </div>
      )}
      {(invited > 0 || possible > 0) && (
        <Link to="/circles" className="card-link mb-8 flex flex-wrap items-center justify-between gap-3">
          <p><strong className="font-semibold">{invited ? `${plural(invited, 'circle')} waiting for your answer.` : `We found ${plural(possible, 'skill circle')} for you.`}</strong> <span className="text-gray-600">Each person teaches the next, so everyone learns.</span></p>
          <span className="link text-sm">See circles</span>
        </Link>
      )}
      {urgent && <InstantForm onClose={() => setUrgent(false)} />}
      <div className="grid gap-8 lg:grid-cols-3">
        <section className="lg:col-span-2">
          <Heading to="/discover" link="Find more people">Your best matches</Heading>
          {!matches.data ? <Pending error={matches.error} /> : matches.data.users.length ? (
            <div className="grid gap-4 sm:grid-cols-2">{matches.data.users.slice(0, 4).map((p) => <PersonCard key={p.id} person={p} />)}</div>
          ) : <Empty title="No matches yet">{needsProfile ? 'Matches appear once your skills are in.' : 'Nobody here shares your skills yet. Try posting a help request.'}</Empty>}
        </section>
        <div className="space-y-8">
          <section>
            <Heading to="/sessions" link="All sessions">Coming up</Heading>
            {!sessions.data ? <Pending error={sessions.error} /> : (
              <div className="space-y-3">
                {waiting.length > 0 && <Link to="/sessions" className="block rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm font-semibold text-amber-950 hover:bg-amber-100">{plural(waiting.length, 'session')} waiting for your answer</Link>}
                {upcoming.map((s) => (
                  <Link key={s.id} to="/sessions" className="card-link block p-4">
                    <p className="font-semibold">{s.learning ? 'Learning' : 'Teaching'} {s.skill}</p>
                    <p className="mt-0.5 text-sm text-gray-600">with {s.otherName}, {dateTime(s.startsAt)}</p>
                  </Link>
                ))}
                {!waiting.length && !upcoming.length && <Empty title="Nothing booked" />}
              </div>
            )}
          </section>
          {canHelp.length > 0 && (
            <section>
              <Heading to="/requests" link="All requests">You could help with</Heading>
              <div className="space-y-3">
                {canHelp.map((r) => (
                  <Link key={r.id} to="/requests" className="card-link block p-4">
                    <p className="font-semibold">{r.title}</p>
                    <p className="text-sm text-gray-600">{r.skill}, earns {plural(r.credits, 'credit')}</p>
                  </Link>
                ))}
              </div>
            </section>
          )}
        </div>
      </div>
    </>
  );
}

function Heading({ children, to, link }: { children: string; to: string; link: string }) {
  return (
    <div className="mb-3 flex items-baseline justify-between gap-4">
      <h2 className="text-lg font-semibold">{children}</h2>
      <Link to={to} className="link text-sm">{link}</Link>
    </div>
  );
}
