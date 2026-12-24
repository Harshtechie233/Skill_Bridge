export type Level = 'beginner' | 'intermediate' | 'advanced';
export type Skill = { id: number; name: string; category: string; level: Level };
export type SkillList = { categories: string[]; skills: { id: number; name: string; category: string }[] };

type Reputation = { rating: number | null; reviewCount: number; taught: number };
type SkillLists = { offers: Skill[]; wants: Skill[] };

export type Me = Reputation & SkillLists & {
  id: number; email: string; name: string; college: string; bio: string; availability: string;
  credits: number; held: number; unreadMessages: number; unreadNotifications: number;
  verified: number; emailUpdates: number; instantHelp: number; reminders: number;
  /** The last part of the photo's address. Changes with every new photo. */
  photo: string | null;
  /** The last part of the public passport address, or null while it is private. */
  passport: string | null;
  /** Set when the confirmed email belongs to a college we know. */
  verifiedCollege: string | null;
  /** Things waiting for an admin; null for everyone else. */
  adminTasks: number | null;
};
export type Person = Reputation & SkillLists & {
  id: number; name: string; photo: string | null; college: string; bio: string; teachesYou: number; learnsFromYou: number;
  verifiedCollege: string | null; sameCollege: number | null;
};
export type Review = {
  id: number; rating: number; comment: string; createdAt: number;
  reviewerId: number; reviewerName: string; skill: string; asTeacher: number;
};
export type Profile = Reputation & SkillLists & {
  id: number; name: string; photo: string | null; college: string; bio: string; availability: string; joinedAt: number; blocked: number; reviews: Review[];
  passport: string | null; verifiedCollege: string | null;
};
export type HelpRequest = Reputation & {
  id: number; title: string; details: string; minutes: number; credits: number; status: 'open' | 'matched' | 'closed';
  createdAt: number; skill: string; category: string; userId: number; userName: string;
  offers: number; offered: number; canHelp: number;
};
export type SessionStatus = 'pending' | 'accepted' | 'disputed' | 'completed' | 'declined' | 'cancelled' | 'expired';
export type Session = {
  id: number; status: SessionStatus; startsAt: number; minutes: number; credits: number; place: string; note: string;
  learning: number; proposedByMe: number; skill: string; requestTitle: string | null;
  otherId: number; otherName: string; reviewed: number; classId: number | null;
};
export type LedgerEntry = {
  id: number; amount: number; kind: 'welcome' | 'spent' | 'refund' | 'earned' | 'bonus'; createdAt: number;
  skill: string | null; otherName: string | null;
};
export type Conversation = { id: number; name: string; photo: string | null; body: string; createdAt: number; mine: number; unread: number };
export type Message = { id: number; mine: number; body: string; createdAt: number };
export type Notification = { id: number; body: string; link: string; createdAt: number; read: number };

export type Config = {
  supportEmail: string; sendsEmail: boolean; ai: boolean; aiLimit: number; seatLimit: number;
};
export type CircleMember = { userId: number; name: string; photo: string | null; skillId: number; skill: string; accepted?: number };
export type Circles = { mine: { id: number; status: 'open' | 'active'; members: CircleMember[] }[]; suggestions: CircleMember[][] };
export type Instant = {
  mine: { id: number; topic: string; skill: string; endsAt: number } | null;
  forMe: { id: number; topic: string; skill: string; userId: number; userName: string; endsAt: number }[];
};
export type GroupClass = {
  id: number; title: string; details: string; startsAt: number; minutes: number; credits: number; seats: number; taken: number;
  skill: string; category: string; teacherId: number; teacherName: string; mine: number; mySession: number | null; place: string;
  rating: number | null; reviewCount: number;
};
export type Demand = { id: number; name: string; category: string; wanted: number; taught: number; mine: number; bonus: boolean };
export type Passport = {
  name: string; photo: string | null; bio: string; joinedAt: number; college: string | null; rating: number | null; reviewCount: number; learners: number;
  skills: { name: string; sessions: number; learners: number; minutes: number }[];
  reviews: { id: number; rating: number; comment: string; skill: string; createdAt: number }[];
};
export type Notes = { enabled: boolean; left: number; notes: { kind: 'plan' | 'recap'; body: string; createdAt: number }[] };
export type Community = {
  questions: { id: number; name: string; email: string; message: string; createdAt: number }[];
  colleges: { id: number; name: string; domain: string; members: number }[];
};
/** Sent between the people in a call. */
export type Signal = { room: string; from: number; data: Record<string, unknown> };
export type Overview = { members: number; newMembers: number; completed: number; booked: number; openRequests: number; openReports: number; disputes: number };
export type Report = {
  id: number; reason: string; details: string; createdAt: number; resolvedAt: number | null; outcome: string;
  reporterId: number; reporterName: string; subjectId: number; subjectName: string; suspended: number; subjectReports: number;
};
export type Dispute = {
  id: number; startsAt: number; minutes: number; credits: number; skill: string;
  learnerId: number; learnerName: string; teacherId: number; teacherName: string;
};
export type Account = { photo: string | null; id: number; name: string; email: string; createdAt: number; verified: number; suspended: number; isAdmin: number };

export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

export async function api<T = unknown>(method: 'GET' | 'POST' | 'PUT', path: string, body?: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`/api${path}`, method === 'GET' ? undefined : {
      method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body ?? {}),
    });
  } catch {
    throw new ApiError(0, "Can't reach SkillBridge. Check your connection and try again.");
  }
  const data = await res.json().catch(() => null);
  if (!res.ok || data === null) {
    throw new ApiError(res.status, data?.error ?? "SkillBridge isn't responding. Try again in a moment.");
  }
  return data as T;
}

export const errorText = (err: unknown) => (err instanceof Error ? err.message : 'Something went wrong');

export const findSkill = (list: SkillList | undefined, name: string) =>
  list?.skills.find((s) => s.name.toLowerCase() === name.trim().toLowerCase());
