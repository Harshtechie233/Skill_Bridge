import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowLeftRight, BadgeCheck } from 'lucide-react';
import type { Person, SkillList } from '../api';
import { useFetch, useMe } from '../state';
import { Avatar, Empty, PageTitle, Pending, Rating, SkillTags } from '../ui';

export default function Discover() {
  const [params] = useSearchParams();
  const [q, setQ] = useState(params.get('q')?.slice(0, 60) ?? '');
  const [search, setSearch] = useState(q.trim());
  const [category, setCategory] = useState('');
  const [campus, setCampus] = useState(false);
  const me = useMe();
  const [page, setPage] = useState(0);
  const skills = useFetch<SkillList>('/skills');
  const { data, error } = useFetch<{ users: Person[]; more: boolean }>(`/users?${new URLSearchParams({ q: search, category, page: String(page), campus: campus ? '1' : '' })}`);

  useEffect(() => {
    const timer = setTimeout(() => { setSearch(q.trim()); if (q.trim() !== search) setPage(0); }, 250);
    return () => clearTimeout(timer);
  }, [q, search]);

  return (
    <>
      <PageTitle title="Find people">Students who can teach you, best matches first.</PageTitle>
      <div className="card mb-6 flex flex-col gap-3 p-4 sm:flex-row">
        <input type="search" aria-label="Search by skill or name" placeholder="Search by skill or name" className="input sm:flex-1" maxLength={60} value={q} onChange={(e) => setQ(e.target.value)} />
        <select aria-label="Category" className="input sm:w-56" value={category} onChange={(e) => { setCategory(e.target.value); setPage(0); }}>
          <option value="">All categories</option>
          {skills.data?.categories.map((c) => <option key={c}>{c}</option>)}
        </select>
        {me.verifiedCollege && <label className="flex min-h-10 items-center gap-2 text-sm"><input type="checkbox" className="h-4 w-4 accent-brand-600" checked={campus} onChange={(e) => { setCampus(e.target.checked); setPage(0); }} />Only {me.verifiedCollege}</label>}
      </div>
      {!data ? <Pending error={error} /> : data.users.length === 0 ? (
        <Empty title="Nobody found">
          {search || category ? 'Try another search, or ' : 'Be the first to ask: '}
          <Link to="/requests" className="link">post a help request</Link>.
        </Empty>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{data.users.map((p) => <PersonCard key={p.id} person={p} />)}</div>
      )}
      {(page > 0 || data?.more) && (
        <div className="mt-6 flex justify-center gap-2">
          <button className="btn-plain" disabled={page === 0} onClick={() => setPage(page - 1)}>Previous</button>
          <button className="btn-plain" disabled={!data?.more} onClick={() => setPage(page + 1)}>Next</button>
        </div>
      )}
    </>
  );
}

export function PersonCard({ person }: { person: Person }) {
  const me = useMe();
  const iWant = new Set(me.wants.map((s) => s.id));
  const iOffer = new Set(me.offers.map((s) => s.id));
  return (
    <Link to={`/people/${person.id}`} className="card-link flex flex-col gap-4">
      <div className="flex items-center gap-3">
        <Avatar name={person.name} photo={person.photo} />
        <div className="min-w-0">
          <p className="truncate font-semibold">{person.name}</p>
          {(person.verifiedCollege || person.college) && <p className="flex items-center gap-1 text-sm text-gray-600">{person.verifiedCollege && <BadgeCheck aria-label="Confirmed college" className="h-4 w-4 shrink-0 text-brand-600" />}<span className="truncate">{person.verifiedCollege ?? person.college}</span></p>}
        </div>
      </div>
      {person.teachesYou > 0 && person.learnsFromYou > 0 && (
        <p className="flex items-center gap-1.5 text-sm font-medium text-brand-700"><ArrowLeftRight aria-hidden className="h-4 w-4" />Two-way match</p>
      )}
      <div><p className="mb-1 text-sm text-gray-600">Teaches</p><SkillTags skills={person.offers} highlight={iWant} /></div>
      {person.wants.length > 0 && <div><p className="mb-1 text-sm text-gray-600">Wants to learn</p><SkillTags skills={person.wants} highlight={iOffer} /></div>}
      <div className="mt-auto border-t border-gray-100 pt-3"><Rating {...person} /></div>
    </Link>
  );
}
