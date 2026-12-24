import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import type { Config } from '../api';
import { useFetch, useTitle } from '../state';
import { PublicPage } from '../Public';

const UPDATED = '24 December 2026';

function Document({ title, children }: { title: string; children: ReactNode }) {
  useTitle(title);
  return (
    <PublicPage>
      <article className="mx-auto max-w-3xl px-4 py-12 sm:px-6 sm:py-16">
        <h1 className="text-3xl font-semibold sm:text-4xl">{title}</h1>
        <p className="mb-8 mt-3 text-sm text-gray-600">Last updated {UPDATED}</p>
        <div className="prose-page">{children}</div>
      </article>
    </PublicPage>
  );
}

function Contact() {
  const { data } = useFetch<Config>('/config');
  return data?.supportEmail ? <a href={`mailto:${data.supportEmail}`}>{data.supportEmail}</a> : <>the support address given by whoever runs this site</>;
}

export function Terms() {
  return (
    <Document title="Terms of use">
      <p>These terms cover your use of SkillBridge, a place where students teach each other. By creating an account you agree to them.</p>
      <h2>Who can join</h2>
      <p>You must be 18 or older. Use your real name and an email address you control, keep one account, and keep your password to yourself.</p>
      <h2>What SkillBridge does</h2>
      <p>We help members find each other, arrange sessions and keep track of credits. Members teach as individuals. We don't employ them, check their qualifications, or take part in sessions, and we can't promise the result of any session.</p>
      <h2>Credits</h2>
      <ul>
        <li>One credit stands for 30 minutes of a member's time. New members receive 4.</li>
        <li>Credits have no money value. They can't be bought, sold, exchanged for cash or moved between accounts.</li>
        <li>A group class costs each learner 1 credit an hour. Instant help costs 1 credit.</li>
        <li>Teaching a skill that is in short supply can earn 1 extra credit.</li>
        <li>A learner's credits are held when a session is accepted. They go to the teacher when the learner confirms the session, or 3 days after it ends if nobody reports a problem.</li>
        <li>If a problem is reported, the credits stay on hold until the members settle it or an admin decides.</li>
        <li>Credits gained by faking sessions or using several accounts can be removed.</li>
      </ul>
      <h2>AI helper</h2>
      <p>The AI helper writes plans and practice questions. It can be wrong, so check what it says. Don't use it for graded work.</p>
      <h2>How to behave</h2>
      <p>Follow the <Link to="/guidelines">community guidelines</Link>. We may remove content, or suspend an account, when they are broken.</p>
      <h2>What you post</h2>
      <p>Your profile, requests, messages and reviews stay yours. You allow us to store them and show them to other members so the service works. Only post what you have the right to share.</p>
      <h2>Leaving</h2>
      <p>You can delete your account at any time in Settings. Open sessions are cancelled or closed, and unused credits are lost.</p>
      <h2>Our responsibility</h2>
      <p>SkillBridge is provided as it is. We work to keep it available and safe but can't guarantee it will never fail. As far as the law allows, we aren't responsible for what members do, or for indirect losses. Nothing here limits rights the law gives you.</p>
      <h2>Changes and contact</h2>
      <p>If we make an important change to these terms we will tell you before it applies. Questions go to <Contact />.</p>
    </Document>
  );
}

export function Privacy() {
  return (
    <Document title="Privacy policy">
      <p>This explains what SkillBridge keeps about you, why, and what you can do about it.</p>
      <h2>What we keep</h2>
      <ul>
        <li><strong>Your account:</strong> name, email address and a scrambled version of your password that can't be read back.</li>
        <li><strong>Your profile:</strong> photo, college, bio, availability and skills, if you add them. Photos are cropped and saved without the place they were taken.</li>
        <li><strong>What you do here:</strong> requests, sessions, credits, messages, reviews, and reports you make or that are made about you.</li>
        <li><strong>Technical details:</strong> your internet address is used for a short time to stop repeated sign-in attempts.</li>
      </ul>
      <h2>Who can see it</h2>
      <ul>
        <li>Signed-in members can see your profile, reviews and open requests. They never see your email address.</li>
        <li>Messages and session details are shown only to the people in them.</li>
        <li>Admins can see your name, email address, reports and disputed sessions, so they can keep the community safe. The admin area doesn't show private messages.</li>
        <li>If you make your skill passport public, anyone with its link can see your name, photo, bio, confirmed college, teaching record and reviews. You can turn it off at any time.</li>
        <li>If your email belongs to a college listed on SkillBridge, members see that college on your profile.</li>
        <li>If you use the AI helper, the skill, level, booking details and what you type are sent to Anthropic, which runs the AI. We don't add your name, email or messages. The other person in the session sees the result.</li>
        <li>In a video call, your picture, sound and drawings go between the people in the call and aren't recorded by us. Their devices can see your internet address, as with most direct calls.</li>
        <li>Our hosting and email providers process data for us. We don't sell your data or show adverts.</li>
      </ul>
      <h2>Cookies</h2>
      <p>We use one cookie, to keep you signed in. Your browser also remembers whether you chose light or dark colours. There is no tracking or analytics.</p>
      <h2>How long we keep it</h2>
      <p>We keep your data while you have an account. When you delete it, your name, email, password, photo, profile and skills are removed at once. Messages, reviews, requests and session records stay for the other people involved, under the name “Deleted account”. Backups may hold older copies for a limited time.</p>
      <p>If you write to us from the Contact page, we keep your name, email and message to reply to you.</p>
      <h2>Your choices</h2>
      <p>In Settings you can correct your details, download your data, turn off emails and reminders, and delete your account. For anything else, or to make a complaint, write to <Contact />.</p>
    </Document>
  );
}

export function Guidelines() {
  return (
    <Document title="Community guidelines">
      <p>SkillBridge works because people give each other their time. These rules keep it fair and safe.</p>
      <h2>Be respectful</h2>
      <ul>
        <li>No harassment, hate, threats or sexual content.</li>
        <li>Use a photo of yourself, or none. Admins remove photos that break these rules.</li>
        <li>Give feedback about the session, not the person.</li>
      </ul>
      <h2>Be reliable</h2>
      <ul>
        <li>Turn up on time. If you can't make it, cancel or suggest another time before the start.</li>
        <li>Be honest about your level, and confirm sessions that happened.</li>
      </ul>
      <h2>Keep it fair</h2>
      <ul>
        <li>Don't ask for money, sell things or send adverts.</li>
        <li>Don't fake sessions or reviews.</li>
        <li>Help people learn. Don't do graded work or exams for them.</li>
      </ul>
      <h2>Stay safe</h2>
      <ul>
        <li>Meet online or in a public place such as a library, and tell someone where you'll be.</li>
        <li>Don't share passwords, bank details or your home address.</li>
        <li>If something feels wrong, leave. Then block or report the person from the menu on their profile.</li>
      </ul>
      <p>Reports go to our admins, who may warn or suspend an account. In an emergency, call your local emergency number first.</p>
    </Document>
  );
}
