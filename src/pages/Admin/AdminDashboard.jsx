import React, { useState, useEffect } from 'react';
import { useOutletContext, Link } from 'react-router-dom';
import {
  BellRing, Users, Radio, ArrowUpRight,
  TrendingUp, Activity, Loader2, ShieldCheck,
  Clock, Zap, Award, MessageCircle, Sparkles, PhoneCall
} from 'lucide-react';
import { supabase } from '../../utils/supabase';

function StatCard({ icon, label, value, loading, color = '#c0392b' }) {
  return (
    <div style={{
      background: '#18181b', border: '1px solid rgba(255,255,255,0.06)',
      borderRadius: '14px', padding: '24px',
      display: 'flex', flexDirection: 'column', gap: '12px',
      transition: 'border-color 0.2s',
    }}
      onMouseEnter={e => e.currentTarget.style.borderColor = 'rgba(255,255,255,0.12)'}
      onMouseLeave={e => e.currentTarget.style.borderColor = 'rgba(255,255,255,0.06)'}
    >
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <div style={{ padding: '8px', background: `${color}18`, borderRadius: '8px', color }}>
          {icon}
        </div>
        <TrendingUp size={14} color="#444" />
      </div>
      <div>
        <div style={{ fontSize: '1.85rem', fontWeight: 800, color: '#fff', lineHeight: 1.1 }}>
          {loading ? <Loader2 size={20} style={{ animation: 'spin 1s linear infinite', opacity: 0.4 }} /> : value}
        </div>
        <div style={{ fontSize: '0.8rem', color: '#666', marginTop: '6px', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.5px' }}>{label}</div>
      </div>
    </div>
  );
}

function QuickLink({ to, icon, title, description, badge, color = '#c0392b', featured = false }) {
  const [hovered, setHovered] = useState(false);
  return (
    <Link
      to={to}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      style={{
        textDecoration: 'none',
        display: 'flex', flexDirection: 'column', gap: '16px',
        background: hovered 
          ? (featured ? 'rgba(212, 175, 55, 0.08)' : '#1e1e22') 
          : (featured ? 'rgba(212, 175, 55, 0.03)' : '#18181b'),
        border: `1px solid ${hovered 
          ? (featured ? 'rgba(212, 175, 55, 0.4)' : 'rgba(255,255,255,0.15)') 
          : (featured ? 'rgba(212, 175, 55, 0.2)' : 'rgba(255,255,255,0.06)')}`,
        borderRadius: '14px', padding: '24px',
        transition: 'all 0.2s', cursor: 'pointer',
        boxShadow: featured ? '0 8px 24px rgba(0,0,0,0.2)' : 'none',
        position: 'relative',
        overflow: 'hidden'
      }}
    >
      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <div style={{ padding: '10px', background: `${color}18`, borderRadius: '10px', color, flexShrink: 0 }}>
            {icon}
          </div>
          <div>
            <div style={{ color: '#fff', fontWeight: 700, fontSize: '0.98rem' }}>{title}</div>
            {badge && (
              <div style={{
                marginTop: '4px',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '5px',
                background: color === '#d4af37' ? 'rgba(212,175,55,0.15)' : 'rgba(220,38,38,0.12)',
                color: color === '#d4af37' ? '#facc15' : '#ef4444',
                fontSize: '0.7rem',
                fontWeight: 700,
                padding: '2px 8px',
                borderRadius: '20px',
                letterSpacing: '0.5px'
              }}>
                <div style={{ width: 5, height: 5, borderRadius: '50%', background: color === '#d4af37' ? '#facc15' : '#ef4444' }} />
                {badge}
              </div>
            )}
          </div>
        </div>
        <ArrowUpRight size={18} color={hovered ? '#fff' : '#555'} style={{ transition: 'color 0.2s', flexShrink: 0 }} />
      </div>
      <p style={{ color: '#777', fontSize: '0.86rem', lineHeight: 1.6, margin: 0 }}>{description}</p>
    </Link>
  );
}

export default function AdminDashboard() {
  const { userRole } = useOutletContext();
  const [stats, setStats] = useState({
    notices: 0,
    isLive: false,
    anumodana: 0,
    community: 0,
    loading: true
  });
  const [now, setNow] = useState(new Date());

  useEffect(() => {
    fetchStats();
    const tick = setInterval(() => setNow(new Date()), 60000);
    return () => clearInterval(tick);
  }, []);

  const fetchStats = async () => {
    try {
      const [
        noticeRes,
        liveRes,
        punyaRes,
        leadsRes
      ] = await Promise.allSettled([
        supabase.from('notices').select('*', { count: 'exact', head: true }),
        supabase.from('live_broadcast').select('is_live').eq('id', 1).single(),
        supabase.from('punyanumodana').select('*', { count: 'exact', head: true }),
        supabase.from('community_leads').select('*', { count: 'exact', head: true })
      ]);

      const noticeCount = noticeRes.status === 'fulfilled' && noticeRes.value.count ? noticeRes.value.count : 0;
      const isLive = liveRes.status === 'fulfilled' && liveRes.value.data?.is_live ? true : false;
      
      let punyaTotal = punyaRes.status === 'fulfilled' && punyaRes.value.count ? punyaRes.value.count : 0;
      if (!punyaTotal) {
        try {
          const localPunya = JSON.parse(localStorage.getItem('km_punyanumodana_records_list') || '[]');
          punyaTotal = localPunya.length || 1;
        } catch { punyaTotal = 1; }
      }

      let leadsTotal = leadsRes.status === 'fulfilled' && leadsRes.value.count ? leadsRes.value.count : 0;
      if (!leadsTotal) {
        try {
          const localLeads = JSON.parse(localStorage.getItem('km_community_leads') || '[]');
          leadsTotal = localLeads.length || 0;
        } catch { leadsTotal = 0; }
      }

      setStats({
        notices: noticeCount,
        isLive,
        anumodana: punyaTotal,
        community: leadsTotal,
        loading: false
      });
    } catch {
      let punyaTotal = 1;
      let leadsTotal = 0;
      try {
        const localPunya = JSON.parse(localStorage.getItem('km_punyanumodana_records_list') || '[]');
        if (localPunya.length > 0) punyaTotal = localPunya.length;
        const localLeads = JSON.parse(localStorage.getItem('km_community_leads') || '[]');
        if (localLeads.length > 0) leadsTotal = localLeads.length;
      } catch {}

      setStats(prev => ({
        ...prev,
        anumodana: punyaTotal,
        community: leadsTotal,
        loading: false
      }));
    }
  };

  const greeting = () => {
    const h = now.getHours();
    if (h < 12) return 'Good morning';
    if (h < 17) return 'Good afternoon';
    return 'Good evening';
  };

  return (
    <div style={{ maxWidth: '1080px' }}>

      {/* ── Header ── */}
      <div style={{ marginBottom: '36px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '10px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', background: 'rgba(22,163,74,0.08)', color: '#4ade80', border: '1px solid rgba(22,163,74,0.15)', padding: '4px 12px', borderRadius: '20px', fontSize: '0.75rem', fontWeight: 700, letterSpacing: '0.5px' }}>
            <ShieldCheck size={12} /> ACCESS GRANTED · {userRole?.toUpperCase()}
          </div>
        </div>
        <h1 style={{ fontSize: 'clamp(1.8rem, 4vw, 2.5rem)', fontWeight: 800, color: '#fff', margin: '0 0 8px 0', letterSpacing: '-0.5px' }}>
          {greeting()}, Admin
        </h1>
        <p style={{ color: '#666', fontSize: '0.95rem', margin: 0 }}>
          {now.toLocaleDateString('en-US', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}
        </p>
      </div>

      {/* ── Stats Row ── */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: '16px', marginBottom: '40px' }}>
        <StatCard
          icon={<Award size={18} />}
          label="පුණ්‍යානුමෝදනා Cards"
          value={stats.anumodana}
          loading={stats.loading}
          color="#d4af37"
        />
        <StatCard
          icon={<MessageCircle size={18} />}
          label="WhatsApp Community"
          value={stats.community}
          loading={stats.loading}
          color="#25d366"
        />
        <StatCard
          icon={<BellRing size={18} />}
          label="Active Notices"
          value={stats.notices}
          loading={stats.loading}
          color="#f59e0b"
        />
        <StatCard
          icon={<Radio size={18} />}
          label="Broadcast Status"
          loading={stats.loading}
          color={stats.isLive ? '#ef4444' : '#555'}
          value={
            <span style={{ fontSize: '0.95rem', fontWeight: 700, color: stats.isLive ? '#ef4444' : '#666' }}>
              {stats.isLive ? '🔴 LIVE NOW' : '⚫ Offline'}
            </span>
          }
        />
      </div>

      {/* ── Divider ── */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '24px' }}>
        <div style={{ fontSize: '0.75rem', fontWeight: 700, color: '#666', textTransform: 'uppercase', letterSpacing: '1px', whiteSpace: 'nowrap' }}>
          Quick Access Operations
        </div>
        <div style={{ flex: 1, height: '1px', background: 'rgba(255,255,255,0.06)' }} />
      </div>

      {/* ── Quick Access Cards ── */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '18px', marginBottom: '40px' }}>
        
        {/* Featured Card 0: Anonymous Dharma Sakachcha & Scheduled YouTube Deshana */}
        <QuickLink
          to="/portal-ops/sakachcha"
          icon={<PhoneCall size={22} />}
          title="නිර්නාමික දහම් සාකච්ඡා & YouTube Scheduler"
          description="දුරකථන අංක හෙළි නොවන නිර්නාමික හඬ ඇමතුම් (Anonymous Voice Calls), කාලසටහන්ගත YouTube ධර්ම දේශනා, Future Enrollment සහ ස්වයංක්‍රීය WhatsApp පණිවිඩ."
          badge="NEW · ANONYMOUS CALLS"
          color="#25d366"
          featured={true}
        />

        {/* Featured Card 1: Punyanumodana Cards */}
        <QuickLink
          to="/portal-ops/anumodana"
          icon={<Award size={22} />}
          title="පුණ්‍යානුමෝදනා Cards (Anumodana Cards)"
          description="දායකයන් සඳහා ඩිජිටල් පුණ්‍යානුමෝදනා පත්‍රිකා සැකසීම, Unique Webview සබැඳි (Links) ජනනය කිරීම, 9:16 HD WhatsApp Status Cards සහ ඍජු WhatsApp Share."
          badge="SASANAYA 2026"
          color="#d4af37"
          featured={true}
        />

        {/* Featured Card 2: WhatsApp Community */}
        <QuickLink
          to="/portal-ops/community"
          icon={<MessageCircle size={22} />}
          title="WhatsApp Community (TikTok Leads)"
          description="TikTok හා Web හරහා ලියාපදිංචි වූ සාමාජිකයින්ගේ දත්ත, සවිස්තර සංඛ්‍යාලේඛන සහ සම්පූර්ණ තොරතුරු Excel (.xlsx) මගින් බාගත කිරීම."
          badge="LIVE PORTAL"
          color="#25d366"
        />

        {/* Card 3: Live Broadcast */}
        <QuickLink
          to="/portal-ops/live"
          icon={<Radio size={20} />}
          title="Live Broadcast"
          description="Start or schedule a live session. Set the YouTube video, speaker name, and sync watch-party playback for all viewers."
          badge={stats.isLive ? 'LIVE' : null}
          color="#ef4444"
        />

        {/* Card 4: Manage Notices */}
        <QuickLink
          to="/portal-ops/notices"
          icon={<BellRing size={20} />}
          title="Manage Notices"
          description="Publish upcoming events, dhamma programs, and announcements visible to all site visitors."
          color="#f59e0b"
        />

        {/* Card 5: Team Management (superadmin only) */}
        {userRole === 'superadmin' && (
          <QuickLink
            to="/portal-ops/team"
            icon={<Users size={20} />}
            title="Team Management"
            description="Add or remove portal admins, assign editor and superadmin roles, and control access."
            color="#818cf8"
          />
        )}
      </div>

      {/* ── Getting Started tip ── */}
      <div style={{
        background: 'linear-gradient(135deg, rgba(212,175,55,0.06) 0%, rgba(140,21,21,0.04) 100%)',
        border: '1px solid rgba(212,175,55,0.18)',
        borderRadius: '14px', padding: '22px 26px',
        display: 'flex', alignItems: 'flex-start', gap: '14px',
      }}>
        <Zap size={20} color="#d4af37" style={{ flexShrink: 0, marginTop: '2px' }} />
        <div>
          <div style={{ color: '#fff', fontWeight: 600, fontSize: '0.9rem', marginBottom: '6px' }}>
            පුණ්‍යානුමෝදනා පත්‍රිකා (Cards) යැවීමේ පියවර:
          </div>
          <ol style={{ color: '#888', fontSize: '0.85rem', margin: 0, paddingLeft: '18px', lineHeight: 1.8 }}>
            <li><strong style={{ color: '#d4af37' }}>පුණ්‍යානුමෝදනා Cards</strong> තීරුවට පිවිසෙන්න.</li>
            <li>දායක මහතාගේ හෝ පවුලේ නම, දුරකථන අංකය, පූජාමය දායකත්වය සහ ආශිර්වාදාත්මක ප්‍රාර්ථනාව ඇතුළත් කර <strong>"නව පුණ්‍යානුමෝදනා පත්‍රිකාවක් ජනනය කරන්න"</strong> ක්ලික් කරන්න.</li>
            <li>එවිට ඔහු වෙනුවෙන්ම වෙන්වූ <strong>Unique Link</strong> එකක් හැදෙන අතර, <strong>WhatsApp Icon එක ක්ලික් කිරීමෙන්</strong> ඍජුවම එම දායකයාගේ WhatsApp ගිණුමට පින් අනුමෝදනා පණිවිඩය යැවිය හැක.</li>
            <li>දායකයා එම සබැඳිය විවෘත කළ විට, ඔහුටම වෙන්වූ Full Screen Webview පිටුවක් විවෘත වන අතර <strong>9:16 Full HD Status Card එක</strong> බාගත කරගත හැක.</li>
          </ol>
        </div>
      </div>

      <style>{`@keyframes spin { 100% { transform: rotate(360deg); } }`}</style>
    </div>
  );
}
