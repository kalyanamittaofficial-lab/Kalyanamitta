import React, { useEffect, useState } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { supabase } from './utils/supabase';
import { runAutoSchedulerTick } from './utils/sakachchaService';
import Layout from './components/Layout';
import Home from './pages/Home';
import Live from './pages/Live';
import Meditation from './pages/Meditation';
import Words from './pages/Words';
import Sermons from './pages/Sermons';
import Path from './pages/Path';
import BlogArchive from './pages/BlogArchive';
import SingleBlog from './pages/SingleBlog';
import Community from './pages/Community';
import Profile from './pages/Profile';
import DharmaDhana from './pages/DharmaDhana';
import BookReader from './components/BookReader';
import OtherChantings from './pages/OtherChantings';
import LifeCycle from './pages/LifeCycle';
import Login from './pages/Login';
import Register from './pages/Register';
import Dashboard from './pages/Dashboard';
import ResourceLanding from './pages/ResourceLanding';
import Onboarding from './pages/Onboarding';
import History from './pages/History';
import HistoryChapter from './pages/HistoryChapter';
import Sasanaya from './pages/Sasanaya';
import Notices from './pages/Notices';
import PracticeGuide from './pages/PracticeGuide';
import ComingSoon from './pages/ComingSoon';
import CommunityJoin from './pages/CommunityJoin';

const AdminLayout = React.lazy(() => import('./pages/Admin/AdminLayout'));
const AdminDashboard = React.lazy(() => import('./pages/Admin/AdminDashboard'));
const AdminLogin = React.lazy(() => import('./pages/Admin/AdminLogin'));
const NoticeManager = React.lazy(() => import('./pages/Admin/NoticeManager'));
const TeamManager = React.lazy(() => import('./pages/Admin/TeamManager'));
const LiveBroadcastManager = React.lazy(() => import('./pages/Admin/LiveBroadcastManager'));
const CommunityManager = React.lazy(() => import('./pages/Admin/CommunityManager'));
const AnumodanaManager = React.lazy(() => import('./pages/Admin/AnumodanaManager'));
const SakachchaScheduleManager = React.lazy(() => import('./pages/Admin/SakachchaScheduleManager'));
const DharmaSakachchaHub = React.lazy(() => import('./pages/DharmaSakachchaHub'));
const AnumodanaWebView = React.lazy(() => import('./pages/AnumodanaWebView'));

function ProtectedRoute({ children }) {
  const [isAuthenticated, setIsAuthenticated] = useState(null);

  useEffect(() => {
    // Check if user is logged in
    const checkAuth = async () => {
      const { data: { session } } = await supabase.auth.getSession();
      setIsAuthenticated(!!session);
    };

    checkAuth();

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      setIsAuthenticated(!!session);
    });

    return () => subscription.unsubscribe();
  }, []);

  if (isAuthenticated === null) return <div className="flex-center" style={{minHeight: '100vh'}}>Loading...</div>;
  return isAuthenticated ? children : <Navigate to="/login" replace />;
}

function App() {
  useEffect(() => {
    // Initialize theme from local storage or default to light
    const savedTheme = localStorage.getItem('theme');
    if (savedTheme) {
      document.documentElement.setAttribute('data-theme', savedTheme);
    } else {
      document.documentElement.setAttribute('data-theme', 'light');
      localStorage.setItem('theme', 'light');
    }
    runAutoSchedulerTick();
    const schedulerTimer = setInterval(() => runAutoSchedulerTick(), 20000);
    return () => clearInterval(schedulerTimer);
    if (false) {
    }
  }, []);

  return (
    <BrowserRouter>
      <React.Suspense fallback={<div style={{height: '100vh', background: 'var(--bg-main)'}} />}>
        <Routes>
          {/* SECURE ADMIN PORTAL */}
          <Route path="/portal-ops/login" element={<AdminLogin />} />
          <Route path="/portal-ops" element={<AdminLayout />}>
            <Route index element={<AdminDashboard />} />
            <Route path="notices" element={<NoticeManager />} />
            <Route path="community" element={<CommunityManager />} />
            <Route path="anumodana" element={<AnumodanaManager />} />
            <Route path="sakachcha" element={<SakachchaScheduleManager />} />
            <Route path="team" element={<TeamManager />} />
            <Route path="live" element={<LiveBroadcastManager />} />
          </Route>

          {/* STANDALONE IMMERSIVE UI */}
          <Route path="/live" element={<Live />} />
          <Route path="/join" element={<CommunityJoin />} />
          <Route path="/community-join" element={<CommunityJoin />} />
          <Route path="/anumodana/:id" element={<AnumodanaWebView />} />

          <Route path="/" element={<Layout />}>
            <Route index element={<Home />} />
          <Route path="words" element={<Words />} />
          <Route path="history" element={<History />} />
          <Route path="history/:chapterId" element={<HistoryChapter />} />
          <Route path="sermons" element={<Sermons />} />
          <Route path="meditation" element={<Meditation />} />
          <Route path="path" element={<Path />} />
          <Route path="practice/:factorId/:stepId" element={<PracticeGuide />} />
          <Route path="life" element={<BlogArchive />} />
          <Route path="life/:slug" element={<SingleBlog />} />
          <Route path="lifecycle" element={<LifeCycle />} />
          <Route path="community" element={<Community />} />
          <Route path="dharmadhana" element={<DharmaDhana />} />
          <Route path="sasanaya" element={<Sasanaya />} />
          <Route path="notices" element={<Notices />} />
          <Route path="profile" element={<Profile />} />
          <Route path="other-chantings" element={<OtherChantings />} />
          <Route path="library/:id" element={<ResourceLanding />} />
          <Route path="login" element={<ComingSoon defaultTitle="පරිශීලක පිවිසුම (Login)" defaultSubtitle="පරිශීලක ගිණුම් සහ පිවිසුම් පද්ධතිය (Login & Signup) දැනට සංවර්ධනය වෙමින් පවතී." defaultCategory="පරිශීලක සේවා" />} />
          <Route path="register" element={<ComingSoon defaultTitle="නව ගිණුමක් ලියාපදිංචිය (Sign Up)" defaultSubtitle="පරිශීලක ලියාපදිංචි පද්ධතිය (Registration) දැනට සංවර්ධනය වෙමින් පවතී." defaultCategory="පරිශීලක සේවා" />} />
          <Route 
            path="onboarding" 
            element={
              <ProtectedRoute>
                <Onboarding />
              </ProtectedRoute>
            } 
          />
          <Route 
            path="dashboard" 
            element={
              <ProtectedRoute>
                <Dashboard />
              </ProtectedRoute>
            } 
          />

          {/* Under Development / Coming Soon Pages */}
          <Route path="layman" element={<ComingSoon />} />
          <Route path="wellness" element={<ComingSoon />} />
          <Route path="discussions" element={<ComingSoon />} />
          <Route path="deshana" element={<DharmaSakachchaHub />} />
          <Route path="deshana/:programId" element={<DharmaSakachchaHub />} />
          <Route path="pali" element={<ComingSoon />} />
          <Route path="sutta" element={<ComingSoon />} />
          <Route path="pdf-books" element={<ComingSoon />} />
          <Route path="magazines" element={<ComingSoon />} />
          <Route path="temple-dev" element={<ComingSoon />} />
          <Route path="kids" element={<ComingSoon />} />
          <Route path="social" element={<ComingSoon />} />
          <Route path="coming-soon" element={<ComingSoon />} />

          {/* Fallback */}
          <Route path="*" element={<Home />} />
        </Route>
        {/* Standalone Fullscreen Routes */}
        <Route path="/read/:bookId" element={<BookReader />} />
      </Routes>
      </React.Suspense>
    </BrowserRouter>
  );
}

export default App;
