import { useState, type ReactNode } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { BadgeCheck, Ban, CalendarPlus, Flag, MessageSquare, MoreHorizontal } from 'lucide-react';
import { api, type Profile } from '../api';
import { useAction, useFetch, useMe, useTitle } from '../state';
import { date, plural } from '../format';
import { Avatar, Empty, ErrorNote, Modal, Pending, PersonLink, Rating, SkillTags } from '../ui';
import { Popover, menuItem } from '../Menu';
import { ReportForm } from '../ReportForm';
import { SessionForm } from '../SessionForm';

export default function PersonPage() {
  const { id } = useParams();
  const me = useMe();
  const navigate = useNavigate();
  const { data: person, error } = useFetch<Profile>(`/users/${encodeURIComponent(id ?? '')}`);
  const { busy, error: failed, run } = useAction();
  const [dialog, setDialog] = useState<'book' | 'report' | 'block' | null>(null);
  useTitle(person?.name ?? 'Profile');
  if (!person) return <Pending error={error} />;
  const isMe = person.id === me.id;
  const close = () => setDialog(null);

  return (
    <>
      <div className="card flex flex-col gap-6 p-6 sm:flex-row sm:items-center sm:p-8">
        <Avatar name={person.name} photo={person.photo} size="lg" />
        <div className="min-w-0 flex-1">
          <h1 className="break-words text-2xl font-semibold">{person.name}</h1>
          {person.college && <p className="mt-0.5 text-gray-700">{person.college}</p>}
          {person.verifiedCollege && <p className="mt-1 flex items-center gap-1.5 text-sm font-medium text-brand-700"><BadgeCheck aria-hidden className="h-4 w-4" />{person.verifiedCollege}, email confirmed</p>}
          <p className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-gray-600">
            <Rating {...person} /><span>{plural(person.taught, 'session')} taught</span><span>Joined {date(person.joinedAt)}</span>{person.passport && <Link to={`/p/${person.passport}`} className="link">Skill passport</Link>}
          </p>
        </div>
        {isMe ? <Link to="/settings" className="btn-plain">Edit profile</Link> : person.blocked ? (
          <div className="flex items-center gap-3"><p className="text-sm text-gray-600">You blocked this person</p>
            <button className="btn-plain" disabled={busy} onClick={() => run(() => api('POST', `/users/${person.id}/unblock`), `${person.name} is unblocked`)}>Unblock</button></div>
        ) : (
          <div className="flex flex-wrap gap-2">
            {person.offers.length > 0 && <button className="btn-primary" onClick={() => setDialog('book')}><CalendarPlus aria-hidden className="h-4 w-4" />Book a session</button>}
            <Link to={`/messages/${person.id}`} className="btn-plain"><MessageSquare aria-hidden className="h-4 w-4" />Message</Link>
            <Popover label="More options" closeOnPick button={<MoreHorizontal className="h-5 w-5" />} buttonClass="btn-plain px-2.5" panelClass="absolute left-0 top-12 w-52 p-2 sm:left-auto sm:right-0">
              {() => <>
                <button type="button" className={menuItem} onClick={() => setDialog('block')}><Ban aria-hidden className="h-4 w-4" />Block {person.name.split(' ')[0]}</button>
                <button type="button" className={menuItem} onClick={() => setDialog('report')}><Flag aria-hidden className="h-4 w-4" />Report a problem</button>
              </>}
            </Popover>
          </div>
        )}
      </div>
      <div className="mt-3 empty:hidden"><ErrorNote>{failed}</ErrorNote></div>

      <div className="mt-6 grid items-start gap-6 lg:grid-cols-3">
        <div className="card space-y-6">
          <Section title="Teaches"><SkillTags skills={person.offers} showLevel highlight={new Set(me.wants.map((s) => s.id))} /></Section>
          <Section title="Wants to learn"><SkillTags skills={person.wants} showLevel highlight={new Set(me.offers.map((s) => s.id))} /></Section>
          {person.availability && <Section title="Usually free"><p className="text-sm text-gray-700">{person.availability}</p></Section>}
        </div>
        <div className="space-y-6 lg:col-span-2">
          {person.bio && <div className="card"><Section title="About"><p className="whitespace-pre-line break-words leading-7 text-gray-700">{person.bio}</p></Section></div>}
          <Section title={person.reviewCount ? `Reviews (${person.reviewCount})` : 'Reviews'}>
            {person.reviews.length === 0 ? <Empty title="No reviews yet" /> : (
              <ul className="card divide-y divide-gray-100 py-0">
                {person.reviews.map((r) => (
                  <li key={r.id} className="py-4">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                      <span><PersonLink id={r.reviewerId} name={r.reviewerName} /> <span className="text-gray-600">{r.asTeacher ? 'learned' : 'taught'} {r.skill}, {date(r.createdAt)}</span></span>
                      <span role="img" aria-label={`${r.rating} out of 5 stars`}><span className="text-amber-600">{'★'.repeat(r.rating)}</span><span className="text-gray-300">{'★'.repeat(5 - r.rating)}</span></span>
                    </div>
                    {r.comment && <p className="mt-2 break-words text-gray-700">{r.comment}</p>}
                    {me.adminTasks !== null && <button className="mt-2 text-sm font-semibold text-red-700 hover:underline" disabled={busy} onClick={() => { if (window.confirm('Remove this review for good?')) run(() => api('POST', `/admin/reviews/${r.id}/remove`), 'Review removed'); }}>Remove review</button>}
                  </li>
                ))}
              </ul>
            )}
          </Section>
        </div>
      </div>
      {dialog === 'book' && <SessionForm mode="book" teacherId={person.id} teacherName={person.name} skills={person.offers} onClose={close} onDone={() => navigate('/sessions')} />}
      {dialog === 'report' && <ReportForm id={person.id} name={person.name} onClose={close} />}
      {dialog === 'block' && (
        <Modal title={`Block ${person.name}?`} onClose={close}>
          <p className="text-gray-700">You won't see each other or be able to send messages, and unanswered session requests between you are withdrawn. Sessions already accepted stay booked until you cancel them.</p>
          <div className="mt-6 flex justify-end gap-2"><button className="btn-plain" onClick={close}>Go back</button>
            <button className="btn-danger" disabled={busy} onClick={async () => { await run(() => api('POST', `/users/${person.id}/block`), `${person.name} is blocked`); close(); }}>Block</button></div>
        </Modal>
      )}
    </>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return <section><h2 className="mb-2.5 font-semibold">{title}</h2>{children}</section>;
}
