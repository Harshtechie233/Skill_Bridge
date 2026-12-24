import { Link } from 'react-router-dom';
import type { LedgerEntry } from '../api';
import { useFetch, useMe } from '../state';
import { date } from '../format';
import { PageTitle, Pending } from '../ui';

const describe = (e: LedgerEntry) => ({
  welcome: 'Welcome credits',
  spent: `Booked ${e.skill} with ${e.otherName}`,
  refund: `Refund for ${e.skill} with ${e.otherName}`,
  earned: `Taught ${e.skill} to ${e.otherName}`,
  bonus: `Extra credit for teaching ${e.skill}, a skill in demand`,
}[e.kind]);

export default function Credits() {
  const me = useMe();
  const { data, error } = useFetch<LedgerEntry[]>('/ledger');
  return (
    <>
      <PageTitle title="Credits" action={<Link to="/requests" className="btn-primary">Earn more by helping</Link>}>1 credit is 30 minutes of someone's time.</PageTitle>
      <dl className="mb-8 grid grid-cols-2 gap-4 sm:max-w-xl">
        <div className="card"><dt className="text-sm text-gray-600">Ready to spend</dt><dd className="mt-1 text-3xl font-semibold tabular-nums">{me.credits}</dd></div>
        <div className="card"><dt className="text-sm text-gray-600">Held for booked sessions</dt><dd className="mt-1 text-3xl font-semibold tabular-nums">{me.held}</dd></div>
      </dl>
      <h2 className="mb-3 text-lg font-semibold">History</h2>
      {!data ? <Pending error={error} /> : (
        <div className="overflow-hidden rounded-xl border border-gray-200 bg-white shadow-card">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-gray-200 bg-gray-50 text-gray-600"><tr><th scope="col" className="px-4 py-3 font-medium">Activity</th><th scope="col" className="px-4 py-3 font-medium">Date</th><th scope="col" className="px-4 py-3 text-right font-medium">Credits</th></tr></thead>
            <tbody className="divide-y divide-gray-100">
              {data.map((e) => (
                <tr key={e.id}>
                  <td className="px-4 py-3 font-medium">{describe(e)}</td>
                  <td className="whitespace-nowrap px-4 py-3 text-gray-600">{date(e.createdAt)}</td>
                  <td className={`px-4 py-3 text-right font-semibold tabular-nums ${e.amount > 0 ? 'text-green-800' : ''}`}>{e.amount > 0 ? '+' : '−'}{Math.abs(e.amount)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
