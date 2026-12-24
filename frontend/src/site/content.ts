import type { ModelName } from './three/models';

export type Page = {
  slug: string; name: string; model: ModelName; short: string; title: string; intro: string; steps: [string, string][];
  shot?: string; shotAlt?: string; facts: [string, string][]; questions: [string, string][]; next: string[];
};

/** Every number here comes from the rules in backend/src. Change both together. */
export const FEATURES: Page[] = [
  {
    slug: 'matching', name: 'Two-way matches', model: 'matching', short: 'Find someone who teaches what you want and wants what you teach.',
    title: 'Meet the student who needs what you know', intro: 'List what you can teach and what you want to learn. People who fit both ways come to the top of your list.',
    steps: [['Add your skills', 'Choose from the list or add your own, and say how good you are: beginner, intermediate or advanced.'], ['See who fits', 'Two-way matches come first. After them come people who teach something you want.'], ['Send a message or book', 'Read their reviews, ask a question, then suggest a time that suits you both.']],
    shot: 'discover', shotAlt: 'The Find people page, with a two-way match at the top',
    facts: [['Cost', 'Free to search, message and match'], ['Session price', '1 credit for each 30 minutes'], ['Your campus', 'Show only people from your own college, if it is on SkillBridge'], ['Privacy', 'Members never see your email address']],
    questions: [['Do I have to swap with the same person?', 'No. You can teach one person and learn from another. Credits keep it fair.'], ['What if my skill is not listed?', 'Type it in and it is added.']], next: ['skill-circles', 'instant-help', 'skills-in-demand'],
  },
  {
    slug: 'skill-circles', name: 'Skill circles', model: 'circles', short: 'No direct swap? Three or four people each teach the next.',
    title: 'When two people don’t match, four might', intro: 'You want calculus. The person who teaches it wants guitar, not Python. SkillBridge finds the people who complete the loop.',
    steps: [['We find the loop', 'SkillBridge looks for three or four people who can each teach the next one.'], ['Invite everyone', 'One tap invites the whole circle. Each person says yes or no.'], ['Book your sessions', 'When everyone has joined, you book the person who teaches you. The person you teach books you.']],
    shot: 'circles', shotAlt: 'A suggested circle of three students, each teaching the next',
    facts: [['Size', '3 or 4 people'], ['Starts when', 'Everyone has accepted'], ['Open invitations', 'Up to 3 circles at a time'], ['If someone leaves', 'The circle ends and everyone is told']],
    questions: [['Does everyone need to meet together?', 'No. Each session is between two people, at a time they choose.'], ['Does a circle cost extra?', 'No. Sessions cost the same credits as any other.']], next: ['matching', 'skills-in-demand', 'group-classes'],
  },
  {
    slug: 'instant-help', name: 'Instant help', model: 'instant', short: 'Stuck now? Ask everyone online who teaches it.',
    title: 'Stuck at 11 pm? Ask who’s online', intro: 'Say what you’re stuck on. Everyone online who teaches that skill sees it, and the first to accept joins you on a call.',
    steps: [['Say what’s wrong', 'Pick the skill and describe the problem in a line or two.'], ['Someone accepts', 'Your request stays open for 10 minutes. You can cancel it at any time.'], ['Start talking', 'Both of you go straight to a video call with a shared whiteboard.']],
    shot: 'instant', shotAlt: 'An alert that another student needs help now, with a button to help and earn 1 credit',
    facts: [['Length', '30 minutes'], ['Price', '1 credit'], ['Request open for', '10 minutes'], ['Not in the mood?', 'Turn instant help off in your settings']],
    questions: [['What if nobody answers?', 'The request ends after 10 minutes and you pay nothing. You can post an ordinary help request instead.'], ['Can I choose who helps me?', 'Instant help goes to the first person who accepts. To choose, book a session.']], next: ['video-calls', 'matching', 'ai-helper'],
  },
  {
    slug: 'group-classes', name: 'Group classes', model: 'classes', short: 'Teach several people at once, or learn for half the price.',
    title: 'One teacher, a few learners, half the price', intro: 'Open a class on something you teach. Learners pay half of what a one-to-one hour costs, and you earn from every seat.',
    steps: [['Open a class', 'Choose a skill, a time, 1 or 2 hours, and how many seats you want.'], ['Learners take seats', 'Each person’s credits are held until the class has happened.'], ['Teach and earn', 'You get 1 credit an hour for every learner who came.']],
    shot: 'classes', shotAlt: 'The Group classes page with several upcoming classes',
    facts: [['Learner pays', '1 credit an hour'], ['Seats', '2 to 10'], ['Length', '1 or 2 hours'], ['Where', 'Built-in video for up to 6 people, or your own link or room']],
    questions: [['What if I cancel my class?', 'Cancel before it starts and every learner gets their credits back.'], ['Can I teach in person?', 'Yes. Put the room or place in the class details. Only people with a seat see it.']], next: ['video-calls', 'ai-helper', 'skills-in-demand'],
  },
  {
    slug: 'video-calls', name: 'Video and whiteboard', model: 'video', short: 'Talk, draw and share your screen in the browser.',
    title: 'A classroom that opens in your browser', intro: 'Every session has its own video call. Draw on the same whiteboard, show your screen, and carry on if you lose connection.',
    steps: [['Check your camera', 'See yourself first, and choose whether to join with your camera and microphone on.'], ['Teach on the whiteboard', 'Everyone in the call can draw. The drawing is still there if you reload.'], ['Share your screen', 'Show code, slides or a design file. Nothing to install.']],
    shot: 'call', shotAlt: 'A video call with a shared whiteboard',
    facts: [['People', 'Up to 6 in one call'], ['Opens', '15 minutes before the session'], ['Recording', 'We don’t record calls'], ['Rather use something else?', 'Add your own meeting link, or meet in person']],
    questions: [['Do I need an app?', 'No. It runs in an up-to-date browser.'], ['Who can join my call?', 'Only the people in that session or class.']], next: ['instant-help', 'group-classes', 'ai-helper'],
  },
  {
    slug: 'skill-passport', name: 'Skill passport', model: 'passport', short: 'A public record of what you’ve taught, for your CV.',
    title: 'Show what you’ve taught, not just what you’ve studied', intro: 'Your passport adds up the hours you taught, the people you helped and what they said. Share the link on your CV or profile.',
    steps: [['Teach', 'Only completed sessions count, so the numbers mean something.'], ['Collect reviews', 'Learners can review you after a session. Nobody else can.'], ['Share the link', 'Turn the passport on and copy its address. Turn it off whenever you like.']],
    shot: 'passport', shotAlt: 'A public skill passport showing hours taught, people taught and reviews',
    facts: [['Shows', 'Hours, sessions, learners, rating and reviews'], ['College badge', 'Appears if your college is on SkillBridge and you confirmed its email'], ['Off by default', 'Nothing is public until you switch it on'], ['Price', 'Free']],
    questions: [['Is it a qualification?', 'No. It is a record of peer teaching, and the page says so.'], ['Can I edit the numbers?', 'No. They come from completed sessions.']], next: ['skills-in-demand', 'group-classes', 'matching'],
  },
  {
    slug: 'skills-in-demand', name: 'Skills in demand', model: 'demand', short: 'See what people want, and earn extra for rare skills.',
    title: 'Find out what other students wish you taught', intro: 'See how many people want each skill and how many can teach it. When a skill is scarce, teaching it earns an extra credit.',
    steps: [['Look at the gaps', 'Skills with the most learners waiting come first.'], ['Add one you know', 'You may already know something people are looking for.'], ['Earn the bonus', 'The first time you teach a scarce skill you get 1 extra credit.']],
    shot: 'demand', shotAlt: 'A list of skills with how many people want and teach each one',
    facts: [['Bonus', '1 extra credit'], ['A skill is scarce when', 'At least 3 people want it, and at least 3 for every teacher'], ['Limit', '5 bonuses for each person'], ['Categories', '10, from programming to crafts']],
    questions: [['Do I need to be an expert?', 'No. Say your level honestly. A beginner who just learned something can be a good guide.']], next: ['matching', 'skill-passport', 'group-classes'],
  },
  {
    slug: 'ai-helper', name: 'AI session helper', model: 'ai', short: 'Get a session plan before, and practice questions after.',
    title: 'Walk in with a plan, leave with practice', intro: 'The helper writes a plan that fits the skill, level and length of your session. Afterwards it turns your notes into a recap and practice questions.',
    steps: [['Before: make a plan', 'Say what the session should achieve, or leave it blank.'], ['During: a person teaches', 'The helper prepares. The teaching stays between the two of you.'], ['After: recap and practise', 'Paste rough notes and get a summary with questions to try.']],
    shot: 'ai', shotAlt: 'The AI helper showing a session plan',
    facts: [['Limit', '10 uses every 30 days for each person'], ['Who sees it', 'Both people in the session'], ['What is sent', 'Skill, level, length, booking details and what you type. Never names or emails']],
    questions: [['Which AI is it?', 'Claude, made by Anthropic.'], ['Can it be wrong?', 'Yes. Check what it says, and don’t use it for graded work.']], next: ['video-calls', 'group-classes', 'instant-help'],
  },
];
export const feature = (slug: string) => FEATURES.find((f) => f.slug === slug);

export const SKILLS: [string, string[]][] = [
  ['Programming', ['Python', 'JavaScript', 'Java', 'C++', 'React', 'SQL', 'Git', 'Data Structures']], ['Data & AI', ['Machine Learning', 'Data Analysis', 'Excel', 'Statistics']],
  ['Design', ['UI/UX Design', 'Figma', 'Photoshop', 'Video Editing']], ['Languages', ['English', 'Hindi', 'French', 'German', 'Spanish', 'Japanese']],
  ['Maths & Science', ['Calculus', 'Linear Algebra', 'Physics', 'Chemistry', 'Biology']], ['Business', ['Accounting', 'Marketing', 'Public Speaking', 'Interview Preparation']],
  ['Music & Arts', ['Guitar', 'Piano', 'Singing', 'Drawing', 'Photography']], ['Writing', ['Essay Writing', 'Creative Writing', 'Resume Writing']], ['Crafts', ['Pottery', 'Knitting', 'Woodworking']],
];

export const QUESTIONS: [string, [string, string][]][] = [
  ['Getting started', [
    ['Does it cost anything?', 'Swapping skills is free. It runs on credits, which you earn by teaching.'],
    ['Who can join?', 'Students aged 18 or older.'],
    ['What if I have nothing to teach?', 'You start with 4 credits, enough for 2 hours. After that, think small: helping someone practise a language or checking an essay counts.'],
    ['Do I need my college to join first?', 'No. Any student can sign up. If your college is on SkillBridge, you also get a badge and can look for people on your campus.'],
  ]],
  ['Credits', [
    ['What is a credit worth?', '30 minutes of someone’s time, one to one. It has no money value and can’t be bought or sold.'],
    ['When does my teacher get paid?', 'When you confirm the session happened, or 3 days after it ends if nobody reports a problem.'],
    ['How do I earn more?', 'Teach. You earn 1 credit for each 30 minutes, and 1 credit an hour from every learner in a class.'],
  ]],
  ['Sessions', [
    ['Where do sessions happen?', 'In the built-in video call, on another video service, or in person. You choose when you book.'],
    ['What if the other person doesn’t turn up?', 'Report the problem from the session. The credits stay on hold until you’re refunded or an admin settles it.'],
    ['Will I be reminded?', 'Yes, a day before and an hour before. You can also add a session to your phone or computer calendar.'],
    ['Are calls recorded?', 'Not by us.'],
  ]],
  ['Your data', [
    ['Who can see my email address?', 'Other members can’t. Admins can, to keep the community safe.'],
    ['Can I delete my account?', 'Yes, in Settings, at any time. You can download your data first.'],
  ]],
];
