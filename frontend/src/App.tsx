import { Suspense, lazy, useEffect } from 'react';
import { Navigate, Outlet, Route, Routes, useLocation } from 'react-router-dom';
import { useApp } from './state';
import { usePageTheme } from './theme';
import { ErrorNote, Loading } from './ui';
import Layout from './Layout';
import SignIn from './pages/SignIn';
import Dashboard from './pages/Dashboard';
import Discover from './pages/Discover';
import PersonPage from './pages/PersonPage';
import Requests from './pages/Requests';
import Sessions from './pages/Sessions';
import Messages from './pages/Messages';
import Credits from './pages/Credits';
import Settings from './pages/Settings';
import Admin from './pages/Admin';
import NotFound from './pages/NotFound';
import Call from './pages/Call';
import Circles from './pages/Circles';
import Classes from './pages/Classes';
import DemandBoard from './pages/DemandBoard';
import PassportPage from './pages/PassportPage';
import { ForgotPassword, ResetPassword, VerifyEmail } from './pages/EmailLinks';
import { Guidelines, Privacy, Terms } from './pages/Legal';

// The public site loads on its own, so members never download it.
const Landing = lazy(() => import('./site/Landing'));
const site = <K extends keyof typeof import('./site/pages')>(name: K) => lazy(() => import('./site/pages').then((m) => ({ default: m[name] })));
const Features = site('Features'), FeaturePage = site('FeaturePage'), HowItWorks = site('HowItWorks'), HowCreditsWork = site('HowCreditsWork');
const Safety = site('Safety'), Skills = site('Skills'), Questions = site('Questions'), About = site('About'), Contact = site('Contact');

export default function App() {
  const { me, loading, error, refresh } = useApp();
  const { pathname } = useLocation();
  usePageTheme(Boolean(me), !loading, pathname);
  useEffect(() => { window.scrollTo(0, 0); }, [pathname]);

  if (loading) return <Loading />;
  if (error && !me) {
    return (
      <div className="mx-auto max-w-md space-y-4 px-4 py-20 text-center">
        <ErrorNote>{error}</ErrorNote>
        <button className="btn-primary" onClick={refresh}>Try again</button>
      </div>
    );
  }

  return (
    <Suspense fallback={<Loading />}><Routes>
      <Route path="/" element={me ? <Layout><Dashboard /></Layout> : <Landing />} />
      <Route path="/login" element={<SignIn key="login" mode="login" />} />
      <Route path="/signup" element={<SignIn key="signup" mode="signup" />} />
      <Route path="/forgot-password" element={<ForgotPassword />} />
      <Route path="/reset-password" element={<ResetPassword />} />
      <Route path="/verify" element={<VerifyEmail />} />
      <Route path="/terms" element={<Terms />} />
      <Route path="/privacy" element={<Privacy />} />
      <Route path="/guidelines" element={<Guidelines />} />
      <Route path="/features" element={<Features />} />
      <Route path="/features/:slug" element={<FeaturePage />} />
      <Route path="/how-it-works" element={<HowItWorks />} />
      <Route path="/how-credits-work" element={<HowCreditsWork />} />
      <Route path="/safety" element={<Safety />} />
      <Route path="/skills" element={<Skills />} />
      <Route path="/questions" element={<Questions />} />
      <Route path="/about" element={<About />} />
      <Route path="/contact" element={<Contact />} />
      <Route path="/p/:slug" element={<PassportPage />} />
      <Route path="/call/:room" element={me ? <Call /> : <Navigate to="/login" replace state={{ from: pathname }} />} />
      <Route element={<SignedIn />}>
        <Route path="/classes" element={<Classes />} />
        <Route path="/circles" element={<Circles />} />
        <Route path="/demand" element={<DemandBoard />} />
        <Route path="/discover" element={<Discover />} />
        <Route path="/people/:id" element={<PersonPage />} />
        <Route path="/requests" element={<Requests />} />
        <Route path="/sessions" element={<Sessions />} />
        <Route path="/messages" element={<Messages />} />
        <Route path="/messages/:id" element={<Messages />} />
        <Route path="/credits" element={<Credits />} />
        <Route path="/settings" element={<Settings tab="profile" />} />
        <Route path="/settings/account" element={<Settings tab="account" />} />
        <Route path="/admin" element={<Admin />} />
      </Route>
      <Route path="*" element={me ? <Layout><NotFound /></Layout> : <NotFound />} />
    </Routes></Suspense>
  );
}

function SignedIn() {
  const { me } = useApp();
  const { pathname } = useLocation();
  if (!me) return <Navigate to="/login" replace state={{ from: pathname }} />;
  return <Layout><Outlet /></Layout>;
}
