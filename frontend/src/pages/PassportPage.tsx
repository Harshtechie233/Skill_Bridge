import { useParams } from 'react-router-dom';
import { BadgeCheck, Star } from 'lucide-react';
import type { Passport } from '../api';
import { useFetch, useTitle } from '../state';
import { date, hours, plural } from '../format';
import { Avatar, Pending } from '../ui';
import { PublicPage } from '../Public';

/** Anyone with the link can open this, so it shows only what the server chose to publish. */
export default function PassportPage() {
  const { slug = '' } = useParams();
  const { data: p, error } = useFetch<Passport>(`/passport/${encodeURIComponent(slug)}`);
  useTitle(p ? `${p.name}'s skill passport` : 'Skill passport');
  const minutes = p?.skills.reduce((n, s) => n + s.minutes, 0) ?? 0;
  const sessions = p?.skills.reduce((n, s) => n + s.sessions, 0) ?? 0;
  return (
    <PublicPage>
      <article className="mx-auto max-w-3xl px-4 py-12 sm:px-6">
        {!p ? <Pending error={error} /> : (
          <>
            <p className="text-sm font-semibold text-brand-700">Skill passport</p>
            <div className="mt-3 flex items-center gap-5">
              <Avatar name={p.name} src={p.photo ? `/api/passport/${slug}/photo/${p.photo}` : undefined} size="lg" />
              <div className="min-w-0"><h1 className="break-words text-3xl font-semibold">{p.name}</h1>
                {p.college && <p className="mt-1 flex items-center gap-1.5 text-sm text-gray-700"><BadgeCheck aria-hidden className="h-4 w-4 text-brand-600" />{p.college}, college email confirmed</p>}
                <p className="mt-1 text-sm text-gray-600">Member since {date(p.joinedAt)}</p></div>
            </div>
            {p.bio && <p className="mt-6 whitespace-pre-line break-words leading-7 text-gray-700">{p.bio}</p>}
            <dl className="mt-8 grid grid-cols-3 divide-x divide-gray-200 rounded-xl border border-gray-200 py-5 text-center">
              {([['Time taught', hours(minutes)], ['People taught', p.learners], ['Rating', p.rating?.toFixed(1) ?? '–']] as const).map(([label, value]) => (
                <div key={label} className="px-2"><dt className="text-sm text-gray-600">{label}</dt><dd className="mt-1 text-xl font-semibold tabular-nums">{value}</dd></div>
              ))}
            </dl>
            <h2 className="mt-10 text-xl font-semibold">Skills taught</h2>
            {p.skills.length ? (
              <ul className="mt-3 divide-y divide-gray-100 border-y border-gray-200">
                {p.skills.map((s) => <li key={s.name} className="flex flex-wrap justify-between gap-2 py-3"><span className="font-semibold">{s.name}</span><span className="text-sm text-gray-600">{plural(s.sessions, 'session')}, {hours(s.minutes)}, {plural(s.learners, 'learner')}</span></li>)}
              </ul>
            ) : <p className="mt-2 text-gray-600">No sessions taught yet.</p>}
            {p.reviews.length > 0 && (
              <>
                <h2 className="mt-10 text-xl font-semibold">What learners said</h2>
                <ul className="mt-4 space-y-5">{p.reviews.map((r) => (
                  <li key={r.id} className="border-l-2 border-brand-200 pl-4"><p className="break-words text-gray-800">{r.comment}</p>
                    <p className="mt-1 flex items-center gap-1 text-sm text-gray-600"><Star aria-hidden className="h-4 w-4 fill-amber-400 text-amber-400" />{r.rating} out of 5, {r.skill}, {date(r.createdAt)}</p></li>
                ))}</ul>
              </>
            )}
            <p className="mt-10 border-t border-gray-200 pt-5 text-sm leading-6 text-gray-600">Counts {plural(sessions, 'session')} completed on SkillBridge and reviews by the people taught. It is a record of peer teaching, not a formal qualification.</p>
          </>
        )}
      </article>
    </PublicPage>
  );
}
