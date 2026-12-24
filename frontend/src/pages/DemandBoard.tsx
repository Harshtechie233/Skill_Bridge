import { useState } from 'react';
import { Link } from 'react-router-dom';
import type { Demand } from '../api';
import { useFetch } from '../state';
import { plural } from '../format';
import { Badge, Empty, PageTitle, Pending } from '../ui';

export default function DemandBoard() {
  const { data, error } = useFetch<Demand[]>('/demand');
  const [category, setCategory] = useState('');
  const rows = data?.filter((d) => !category || d.category === category);
  return (
    <>
      <PageTitle title="Skills in demand" action={<Link to="/settings" className="btn-primary">Add a skill you teach</Link>}>
        What people want to learn, and how many can teach it. The first time you teach a scarce skill you earn 1 extra credit.
      </PageTitle>
      {!data || !rows ? <Pending error={error} /> : !data.length ? <Empty title="Nobody has listed what they want to learn yet" /> : (
        <>
          <select aria-label="Category" className="input mb-4 sm:w-56" value={category} onChange={(e) => setCategory(e.target.value)}>
            <option value="">All categories</option>{[...new Set(data.map((d) => d.category))].sort().map((c) => <option key={c}>{c}</option>)}
          </select>
          <ul className="divide-y divide-gray-100 overflow-hidden rounded-xl border border-gray-200 bg-white shadow-card">
            {rows.map((d) => (
              <li key={d.id} className="flex flex-wrap items-center gap-x-6 gap-y-2 px-5 py-4">
                <div className="min-w-0 flex-1 basis-40"><p className="font-semibold">{d.name}</p><p className="text-sm text-gray-600">{d.category}</p></div>
                <p className="text-sm text-gray-700"><strong className="tabular-nums">{d.wanted}</strong> {d.wanted === 1 ? 'wants' : 'want'} to learn, <strong className="tabular-nums">{d.taught}</strong> {d.taught === 1 ? 'teaches' : 'teach'}</p>
                <div className="flex w-32 justify-end">{d.mine ? <Badge tone="green">You teach this</Badge> : d.bonus ? <Badge tone="amber">+1 credit</Badge> : d.taught ? <Link to={`/discover?q=${encodeURIComponent(d.name)}`} className="link text-sm">See {plural(d.taught, 'teacher')}</Link> : <span className="text-sm text-gray-600">No teacher yet</span>}</div>
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  );
}
