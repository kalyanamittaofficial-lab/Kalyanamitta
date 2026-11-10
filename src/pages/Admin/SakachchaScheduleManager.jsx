import React, { useState, useEffect, useMemo } from 'react';
import {
  PhoneCall,
  Video,
  Calendar,
  Clock,
  Plus,
  Trash2,
  Share2,
  Copy,
  Check,
  ExternalLink,
  MessageCircle,
  Users,
  Radio,
  Settings,
  Send,
  Sparkles,
  FileSpreadsheet,
  Play,
  Square,
  HelpCircle,
  ShieldCheck,
  BellRing,
  CheckCircle2,
  RefreshCw,
} from 'lucide-react';
import { supabase } from '../../utils/supabase';
import {
  fetchScheduledPrograms,
  saveScheduledProgram,
  deleteScheduledProgram,
  fetchProgramEnrollments,
  isProgramUnlocked,
  buildSessionWhatsAppMessage,
  triggerAutomatedWhatsAppMessage,
  markEnrollmentReminderSent,
  getWhatsAppAutomationConfig,
  saveWhatsAppAutomationConfig,
  extractYouTubeId,
} from '../../utils/sakachchaService';

export default function SakachchaScheduleManager() {
  const [programs, setPrograms] = useState([]);
  const [enrollments, setEnrollments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [activeView, setActiveView] = useState('programs'); // 'programs' | 'enrollments' | 'automation'
  const [selectedProgramFilter, setSelectedProgramFilter] = useState('all');
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [copiedId, setCopiedId] = useState(null);
  const [toast, setToast] = useState(null);
  const [dispatchingAll, setDispatchingAll] = useState(false);

  // WhatsApp Automation Config
  const [waConfig, setWaConfig] = useState(() => getWhatsAppAutomationConfig());

  // New / Edit Program Form
  const [formData, setFormData] = useState({
    id: '',
    type: 'sakachcha', // 'sakachcha' | 'youtube_deshana'
    call_mode: 'group', // 'group' | 'one_on_one'
    title: '',
    speaker_name: '',
    description: '',
    scheduled_time: '',
    duration_minutes: 60,
    youtube_url: '',
    pdf_url: '',
    status: 'upcoming', // 'upcoming' | 'live' | 'completed'
    auto_time_unlock: true,
  });

  const showToast = (msg, type = 'success') => {
    setToast({ msg, type });
    setTimeout(() => setToast(null), 4000);
  };

  useEffect(() => {
    loadAll();
  }, []);

  const loadAll = async () => {
    setLoading(true);
    const [progList, enrList] = await Promise.all([
      fetchScheduledPrograms(),
      fetchProgramEnrollments(),
    ]);
    setPrograms(progList);
    setEnrollments(enrList);
    setLoading(false);
  };

  // Automatic Time-Based Watcher: checks every 30s if any scheduled program has reached its start time
  // and automatically dispatches WhatsApp messages if auto_send_on_start is enabled
  useEffect(() => {
    const interval = setInterval(async () => {
      if (!waConfig.auto_send_on_start) return;
      const now = Date.now();

      for (const prog of programs) {
        if (!prog.scheduled_time) continue;
        const startMs = new Date(prog.scheduled_time).getTime();
        const diffMinutes = (startMs - now) / 60000;

        // If session is starting within 15 minutes or just started
        if (diffMinutes <= 15 && diffMinutes >= -60) {
          const pending = enrollments.filter(
            (e) => e.program_id === prog.id && !e.reminder_sent
          );
          for (const enr of pending) {
            const res = await triggerAutomatedWhatsAppMessage(enr, prog, 'reminder');
            if (res.sent) {
              setEnrollments((prev) =>
                prev.map((item) =>
                  item.id === enr.id ? { ...item, reminder_sent: true } : item
                )
              );
            }
          }
        }
      }
    }, 30000);

    return () => clearInterval(interval);
  }, [programs, enrollments, waConfig]);

  const handleOpenCreate = (type = 'sakachcha') => {
    const defaultDate = new Date(Date.now() + 1000 * 60 * 60 * 2);
    const localIso = new Date(defaultDate.getTime() - defaultDate.getTimezoneOffset() * 60000)
      .toISOString()
      .slice(0, 16);

    setFormData({
      id: '',
      type,
      call_mode: 'group',
      title:
        type === 'sakachcha'
          ? 'සතිපට්ඨාන භාවනා සහ දහම් ගැටලු නිර්නාමික හඬ සාකච්ඡාව'
          : 'විශේෂ කාලසටහන්ගත ධර්ම දේශනාව',
      speaker_name: 'පූජ්‍ය කල්‍යාණමිත්ත ස්වාමීන් වහන්සේ',
      description: '',
      scheduled_time: localIso,
      duration_minutes: 60,
      youtube_url: '',
      pdf_url: '',
      status: 'upcoming',
      auto_time_unlock: true,
    });
    setShowCreateModal(true);
  };

  const handleSaveProgram = async (e) => {
    e.preventDefault();
    if (!formData.title.trim()) {
      showToast('කරුණාකර වැඩසටහනේ නම ඇතුළත් කරන්න.', 'error');
      return;
    }

    if (formData.type === 'youtube_deshana' && !extractYouTubeId(formData.youtube_url)) {
      showToast('කරුණාකර නිවැරදි YouTube වීඩියෝ සබැඳියක් (Link හෝ ID) ඇතුළත් කරන්න.', 'error');
      return;
    }

    const scheduledIso = formData.scheduled_time
      ? new Date(formData.scheduled_time).toISOString()
      : new Date().toISOString();

    await saveScheduledProgram({
      ...formData,
      scheduled_time: scheduledIso,
    });

    setShowCreateModal(false);
    await loadAll();
    showToast('වැඩසටහන සාර්ථකව සුරකින ලදී!');
  };

  const handleToggleProgramLive = async (prog) => {
    const nextStatus = prog.status === 'live' ? 'upcoming' : 'live';
    await saveScheduledProgram({
      ...prog,
      status: nextStatus,
    });

    // If turning LIVE and it's a YouTube Deshana, also sync with main live_broadcast table if desired
    if (nextStatus === 'live' && prog.type === 'youtube_deshana' && prog.youtube_video_id) {
      try {
        await supabase
          .from('live_broadcast')
          .update({
            is_live: true,
            video_id: prog.youtube_video_id,
            sermon_title: prog.title,
            speaker_name: prog.speaker_name,
            pdf_url: prog.pdf_url || '',
            updated_at: new Date().toISOString(),
          })
          .eq('id', 1);
      } catch {}
    }

    await loadAll();
    showToast(
      nextStatus === 'live'
        ? '🔴 වැඩසටහන දැන් සජීවීව (LIVE) විවෘත කරන ලදී!'
        : 'වැඩසටහන නැවත කාලසටහන්ගත තත්ත්වයට පත් කරන ලදී.'
    );
  };

  const handleDeleteProgram = async (id) => {
    if (!window.confirm('මෙම වැඩසටහන ඉවත් කිරීමට අවශ්‍ය බව තහවුරු කරන්න?')) return;
    await deleteScheduledProgram(id);
    await loadAll();
    showToast('වැඩසටහන ඉවත් කරන ලදී.');
  };

  const handleCopyLink = (id) => {
    const url = `${window.location.origin}/sakachcha/${id}`;
    navigator.clipboard.writeText(url);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2500);
    showToast('සබැඳිය පිටපත් කරගන්නා ලදී (Link Copied)!');
  };

  const handleShareProgramToWhatsApp = (prog) => {
    const msg = buildSessionWhatsAppMessage(prog, null, 'group_share');
    window.open(`https://api.whatsapp.com/send?text=${encodeURIComponent(msg)}`, '_blank');
  };

  const handleSendWhatsAppToEnrollee = async (enr) => {
    const prog = programs.find((p) => p.id === enr.program_id) || programs[0];
    if (!prog) return;

    const res = await triggerAutomatedWhatsAppMessage(enr, prog, 'reminder');
    if (res.sent) {
      showToast(`${enr.nickname} වෙත ස්වයංක්‍රීයව WhatsApp පණිවිඩය යවන ලදී!`);
    } else if (res.waUrl) {
      window.open(res.waUrl, '_blank');
      await markEnrollmentReminderSent(enr.id);
    }
    await loadAll();
  };

  const handleBatchSendWhatsApp = async (programId) => {
    const targetEnrollments = enrollments.filter(
      (e) => (programId === 'all' || e.program_id === programId) && !e.reminder_sent
    );

    if (targetEnrollments.length === 0) {
      showToast('යැවීමට ඉතිරිව ඇති නව ලියාපදිංචි සාමාජිකයින් නොමැත.');
      return;
    }

    setDispatchingAll(true);
    let sentViaApi = 0;

    for (const enr of targetEnrollments) {
      const prog = programs.find((p) => p.id === enr.program_id) || programs[0];
      if (!prog) continue;
      const res = await triggerAutomatedWhatsAppMessage(enr, prog, 'reminder');
      if (res.sent) {
        sentViaApi++;
      } else if (res.waUrl && sentViaApi === 0) {
        // Open first unsent in WhatsApp Web/App if using browser_direct mode
        window.open(res.waUrl, '_blank');
        await markEnrollmentReminderSent(enr.id);
        break;
      }
    }

    setDispatchingAll(false);
    await loadAll();
    if (sentViaApi > 0) {
      showToast(`සාමාජිකයින් ${sentViaApi} දෙනෙකුට ස්වයංක්‍රීයව WhatsApp පණිවිඩ යවන ලදී!`);
    } else {
      showToast('WhatsApp පණිවිඩ කවුළුව විවෘත කරන ලදී!');
    }
  };

  const exportEnrollmentsCsv = () => {
    if (filteredEnrollments.length === 0) {
      showToast('බාගත කිරීමට දත්ත නොමැත.', 'error');
      return;
    }

    const headers = [
      'ID',
      'Program Title',
      'Anonymous Nickname',
      'WhatsApp Number',
      'Submitted Question',
      'Reminder Sent',
      'Enrolled Date',
    ];

    const rows = filteredEnrollments.map((e, idx) => {
      const prog = programs.find((p) => p.id === e.program_id);
      return [
        idx + 1,
        `"${(prog?.title || '').replace(/"/g, '""')}"`,
        `"${(e.nickname || '').replace(/"/g, '""')}"`,
        `"${(e.whatsapp_number || '').replace(/"/g, '""')}"`,
        `"${(e.question || '').replace(/"/g, '""')}"`,
        `"${e.reminder_sent ? 'Yes' : 'Pending'}"`,
        `"${new Date(e.created_at).toLocaleString()}"`,
      ].join(',');
    });

    const csv = '\uFEFF' + [headers.join(','), ...rows].join('\r\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Kalyanamitta_Sakachcha_Enrollments_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const filteredEnrollments = useMemo(() => {
    if (selectedProgramFilter === 'all') return enrollments;
    return enrollments.filter((e) => e.program_id === selectedProgramFilter);
  }, [enrollments, selectedProgramFilter]);

  return (
    <div style={{ maxWidth: '1240px', margin: '0 auto', color: '#fff', fontFamily: 'var(--font-sinhala)' }}>
      {/* Toast */}
      {toast && (
        <div
          style={{
            position: 'fixed',
            top: '24px',
            right: '24px',
            zIndex: 9999,
            background: toast.type === 'error' ? '#dc2626' : '#16a34a',
            color: '#fff',
            padding: '14px 20px',
            borderRadius: '12px',
            fontWeight: 700,
            boxShadow: '0 8px 30px rgba(0,0,0,0.4)',
          }}
        >
          {toast.msg}
        </div>
      )}

      {/* Header */}
      <div
        style={{
          display: 'flex',
          alignItems: 'flex-start',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '20px',
          marginBottom: '28px',
        }}
      >
        <div>
          <div
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '8px',
              background: 'rgba(37, 211, 102, 0.12)',
              color: '#25d366',
              border: '1px solid rgba(37, 211, 102, 0.3)',
              padding: '4px 12px',
              borderRadius: '20px',
              fontSize: '0.75rem',
              fontWeight: 800,
              textTransform: 'uppercase',
              marginBottom: '8px',
            }}
          >
            <PhoneCall size={14} /> Anonymous Dharma Sakachcha & Scheduled YouTube Hub
          </div>
          <h1 style={{ fontSize: 'clamp(1.6rem, 3vw, 2.2rem)', fontWeight: 800, margin: '0 0 6px 0' }}>
            නිර්නාමික දහම් සාකච්ඡා සහ කාලසටහන්ගත ධර්ම දේශනා කළමනාකරණය
          </h1>
          <p style={{ color: '#888', margin: 0, fontSize: '0.92rem' }}>
            දුරකථන අංක හෙළි නොවන නිර්නාමික හඬ ඇමතුම් (Option 1), කාලසටහන්ගත YouTube දේශනා සහ ස්වයංක්‍රීය WhatsApp පණිවිඩ මෙතැනින් පාලනය කරන්න.
          </p>
        </div>

        {/* Action Buttons */}
        <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
          <button
            onClick={() => handleOpenCreate('sakachcha')}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '8px',
              background: '#25d366',
              color: '#fff',
              border: 'none',
              padding: '12px 18px',
              borderRadius: '12px',
              fontWeight: 800,
              cursor: 'pointer',
              fontSize: '0.9rem',
            }}
          >
            <PhoneCall size={17} /> + නව නිර්නාමික දහම් සාකච්ඡාවක්
          </button>

          <button
            onClick={() => handleOpenCreate('youtube_deshana')}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '8px',
              background: '#c0392b',
              color: '#fff',
              border: 'none',
              padding: '12px 18px',
              borderRadius: '12px',
              fontWeight: 800,
              cursor: 'pointer',
              fontSize: '0.9rem',
            }}
          >
            <Video size={17} /> + YouTube ධර්ම දේශනාවක් කාලසටහන්ගත කරන්න
          </button>
        </div>
      </div>

      {/* Navigation Tabs */}
      <div
        style={{
          display: 'flex',
          gap: '10px',
          marginBottom: '28px',
          borderBottom: '1px solid rgba(255,255,255,0.08)',
          paddingBottom: '14px',
          flexWrap: 'wrap',
        }}
      >
        <button
          onClick={() => setActiveView('programs')}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '8px',
            background: activeView === 'programs' ? 'rgba(37, 211, 102, 0.18)' : '#18181b',
            color: activeView === 'programs' ? '#25d366' : '#999',
            border: `1px solid ${
              activeView === 'programs' ? 'rgba(37, 211, 102, 0.4)' : 'rgba(255,255,255,0.06)'
            }`,
            padding: '10px 18px',
            borderRadius: '10px',
            fontWeight: 700,
            cursor: 'pointer',
          }}
        >
          <Calendar size={17} /> කාලසටහන්ගත සාකච්ඡා සහ දේශනා ({programs.length})
        </button>

        <button
          onClick={() => setActiveView('enrollments')}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '8px',
            background: activeView === 'enrollments' ? 'rgba(37, 211, 102, 0.18)' : '#18181b',
            color: activeView === 'enrollments' ? '#25d366' : '#999',
            border: `1px solid ${
              activeView === 'enrollments' ? 'rgba(37, 211, 102, 0.4)' : 'rgba(255,255,255,0.06)'
            }`,
            padding: '10px 18px',
            borderRadius: '10px',
            fontWeight: 700,
            cursor: 'pointer',
          }}
        >
          <Users size={17} /> කලින් ලියාපදිංචි වූවන් සහ WhatsApp යැවීම් ({enrollments.length})
        </button>

        <button
          onClick={() => setActiveView('automation')}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '8px',
            background: activeView === 'automation' ? 'rgba(212, 175, 55, 0.18)' : '#18181b',
            color: activeView === 'automation' ? '#facc15' : '#999',
            border: `1px solid ${
              activeView === 'automation' ? 'rgba(212, 175, 55, 0.4)' : 'rgba(255,255,255,0.06)'
            }`,
            padding: '10px 18px',
            borderRadius: '10px',
            fontWeight: 700,
            cursor: 'pointer',
          }}
        >
          <Settings size={17} /> ස්වයංක්‍රීය WhatsApp සැකසුම් (Auto-WhatsApp Setup)
        </button>

        <a
          href="/discussions"
          target="_blank"
          rel="noopener noreferrer"
          style={{
            marginLeft: 'auto',
            display: 'inline-flex',
            alignItems: 'center',
            gap: '6px',
            background: 'rgba(255,255,255,0.06)',
            color: '#fff',
            textDecoration: 'none',
            padding: '10px 16px',
            borderRadius: '10px',
            fontSize: '0.85rem',
            fontWeight: 600,
          }}
        >
          <ExternalLink size={15} /> පරිශීලක පිටුව බලන්න (/discussions)
        </a>
      </div>

      {/* ─── TAB 1: SCHEDULED PROGRAMS ─── */}
      {activeView === 'programs' && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(360px, 1fr))', gap: '20px' }}>
          {programs.map((prog) => {
            const unlocked = isProgramUnlocked(prog);
            const isSakachcha = prog.type === 'sakachcha';
            const progEnrollments = enrollments.filter((e) => e.program_id === prog.id);

            return (
              <div
                key={prog.id}
                style={{
                  background: '#18181b',
                  border: `1px solid ${
                    unlocked ? 'rgba(37, 211, 102, 0.4)' : 'rgba(255,255,255,0.08)'
                  }`,
                  borderRadius: '18px',
                  padding: '22px',
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'space-between',
                  gap: '16px',
                }}
              >
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
                    <span
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '6px',
                        background: isSakachcha ? 'rgba(37, 211, 102, 0.12)' : 'rgba(239, 68, 68, 0.12)',
                        color: isSakachcha ? '#25d366' : '#ef4444',
                        padding: '4px 10px',
                        borderRadius: '14px',
                        fontSize: '0.75rem',
                        fontWeight: 800,
                      }}
                    >
                      {isSakachcha ? (
                        <>
                          <PhoneCall size={13} />{' '}
                          {prog.call_mode === 'one_on_one' ? '1-on-1 නිර්නාමික ඇමතුම' : 'සමූහ නිර්නාමික ඇමතුම'}
                        </>
                      ) : (
                        <>
                          <Video size={13} /> YouTube ධර්ම දේශනාව
                        </>
                      )}
                    </span>

                    <button
                      onClick={() => handleToggleProgramLive(prog)}
                      style={{
                        background: unlocked ? '#dc2626' : 'rgba(255,255,255,0.08)',
                        color: '#fff',
                        border: 'none',
                        padding: '5px 12px',
                        borderRadius: '14px',
                        fontSize: '0.74rem',
                        fontWeight: 800,
                        cursor: 'pointer',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '5px',
                      }}
                    >
                      {unlocked ? '🔴 LIVE (Click to Stop)' : '▶️ Go Live Now'}
                    </button>
                  </div>

                  <h3 style={{ fontSize: '1.15rem', margin: '0 0 6px 0', color: '#fff', lineHeight: 1.4 }}>
                    {prog.title}
                  </h3>
                  <div style={{ fontSize: '0.84rem', color: '#999', marginBottom: '12px' }}>
                    🧘 {prog.speaker_name}
                  </div>

                  <div
                    style={{
                      background: '#0d0d0f',
                      padding: '10px 14px',
                      borderRadius: '10px',
                      fontSize: '0.82rem',
                      color: '#bbb',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '6px',
                    }}
                  >
                    <div>
                      📅 <strong>දිනය/වේලාව:</strong>{' '}
                      {new Date(prog.scheduled_time).toLocaleString('si-LK')}
                    </div>
                    <div>
                      👥 <strong>ලියාපදිංචි පිරිස:</strong> සාමාජිකයින් {progEnrollments.length} දෙනෙක්
                    </div>
                    {prog.youtube_video_id && (
                      <div>
                        📺 <strong>YouTube ID:</strong> <code>{prog.youtube_video_id}</code>
                      </div>
                    )}
                  </div>
                </div>

                {/* Action Bar */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
                    <button
                      onClick={() => handleShareProgramToWhatsApp(prog)}
                      style={{
                        background: '#25d366',
                        color: '#fff',
                        border: 'none',
                        padding: '10px',
                        borderRadius: '10px',
                        fontWeight: 700,
                        fontSize: '0.82rem',
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: '6px',
                      }}
                    >
                      <MessageCircle size={15} /> WhatsApp Share
                    </button>

                    <button
                      onClick={() => handleCopyLink(prog.id)}
                      style={{
                        background: 'rgba(255,255,255,0.08)',
                        color: '#fff',
                        border: 'none',
                        padding: '10px',
                        borderRadius: '10px',
                        fontWeight: 700,
                        fontSize: '0.82rem',
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: '6px',
                      }}
                    >
                      {copiedId === prog.id ? <Check size={15} color="#25d366" /> : <Copy size={15} />}
                      {copiedId === prog.id ? 'Copied!' : 'Copy Link'}
                    </button>
                  </div>

                  <div style={{ display: 'flex', gap: '8px' }}>
                    <button
                      onClick={() => {
                        setSelectedProgramFilter(prog.id);
                        setActiveView('enrollments');
                      }}
                      style={{
                        flex: 1,
                        background: 'rgba(212, 175, 55, 0.14)',
                        color: '#facc15',
                        border: '1px solid rgba(212, 175, 55, 0.3)',
                        padding: '9px 12px',
                        borderRadius: '10px',
                        fontWeight: 700,
                        fontSize: '0.8rem',
                        cursor: 'pointer',
                      }}
                    >
                      ලියාපදිංචි වූවන්ට WhatsApp යවන්න ({progEnrollments.length})
                    </button>

                    <a
                      href={`/sakachcha/${prog.id}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      style={{
                        background: 'rgba(255,255,255,0.06)',
                        color: '#ccc',
                        padding: '9px 12px',
                        borderRadius: '10px',
                        display: 'flex',
                        alignItems: 'center',
                        textDecoration: 'none',
                      }}
                      title="මණ්ඩපය විවෘත කරන්න"
                    >
                      <ExternalLink size={15} />
                    </a>

                    <button
                      onClick={() => handleDeleteProgram(prog.id)}
                      style={{
                        background: 'rgba(239, 68, 68, 0.12)',
                        color: '#ef4444',
                        border: 'none',
                        padding: '9px 12px',
                        borderRadius: '10px',
                        cursor: 'pointer',
                      }}
                      title="ඉවත් කරන්න"
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* ─── TAB 2: FUTURE ENROLLMENTS & WHATSAPP DISPATCH ─── */}
      {activeView === 'enrollments' && (
        <div
          style={{
            background: '#18181b',
            border: '1px solid rgba(255,255,255,0.08)',
            borderRadius: '18px',
            padding: '24px',
          }}
        >
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: '14px',
              marginBottom: '20px',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
              <span style={{ fontSize: '0.88rem', color: '#aaa' }}>වැඩසටහන තෝරන්න:</span>
              <select
                value={selectedProgramFilter}
                onChange={(e) => setSelectedProgramFilter(e.target.value)}
                style={{
                  background: '#0d0d0f',
                  color: '#fff',
                  border: '1px solid rgba(255,255,255,0.15)',
                  borderRadius: '10px',
                  padding: '9px 14px',
                  fontSize: '0.88rem',
                }}
              >
                <option value="all">සියලුම වැඩසටහන් (All Programs)</option>
                {programs.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.title}
                  </option>
                ))}
              </select>
            </div>

            <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
              <button
                onClick={() => handleBatchSendWhatsApp(selectedProgramFilter)}
                disabled={dispatchingAll}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '8px',
                  background: '#25d366',
                  color: '#fff',
                  border: 'none',
                  padding: '10px 18px',
                  borderRadius: '10px',
                  fontWeight: 800,
                  cursor: 'pointer',
                }}
              >
                <Send size={16} /> සියලු දෙනාටම WhatsApp සිහිකැඳවීම් යවන්න
              </button>

              <button
                onClick={exportEnrollmentsCsv}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '8px',
                  background: 'rgba(255,255,255,0.08)',
                  color: '#fff',
                  border: 'none',
                  padding: '10px 16px',
                  borderRadius: '10px',
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                <FileSpreadsheet size={16} /> Excel (.csv)
              </button>
            </div>
          </div>

          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.88rem', textAlign: 'left' }}>
            <thead>
              <tr style={{ borderBottom: '1px solid rgba(255,255,255,0.08)', color: '#888' }}>
                <th style={{ padding: '12px' }}>නිර්නාමික නාමය</th>
                <th style={{ padding: '12px' }}>WhatsApp අංකය</th>
                <th style={{ padding: '12px' }}>වැඩසටහන</th>
                <th style={{ padding: '12px' }}>දහම් ගැටලුව</th>
                <th style={{ padding: '12px' }}>තත්ත්වය</th>
                <th style={{ padding: '12px', textAlign: 'right' }}>WhatsApp යවන්න</th>
              </tr>
            </thead>
            <tbody>
              {filteredEnrollments.map((enr) => {
                const prog = programs.find((p) => p.id === enr.program_id);
                return (
                  <tr key={enr.id} style={{ borderBottom: '1px solid rgba(255,255,255,0.04)' }}>
                    <td style={{ padding: '12px', fontWeight: 700, color: '#25d366' }}>
                      🛡️ {enr.nickname}
                    </td>
                    <td style={{ padding: '12px', fontFamily: 'monospace' }}>{enr.whatsapp_number}</td>
                    <td style={{ padding: '12px', color: '#ccc' }}>{prog?.title || enr.program_id}</td>
                    <td style={{ padding: '12px', color: '#aaa', maxWidth: '280px' }}>
                      {enr.question || '—'}
                    </td>
                    <td style={{ padding: '12px' }}>
                      {enr.reminder_sent ? (
                        <span style={{ color: '#25d366', fontSize: '0.78rem', fontWeight: 700 }}>
                          ✓ යවා ඇත
                        </span>
                      ) : (
                        <span style={{ color: '#f59e0b', fontSize: '0.78rem', fontWeight: 700 }}>
                          ⏳ යැවීමට ඇත
                        </span>
                      )}
                    </td>
                    <td style={{ padding: '12px', textAlign: 'right' }}>
                      <button
                        onClick={() => handleSendWhatsAppToEnrollee(enr)}
                        style={{
                          background: '#25d366',
                          color: '#fff',
                          border: 'none',
                          padding: '7px 14px',
                          borderRadius: '8px',
                          fontWeight: 700,
                          fontSize: '0.8rem',
                          cursor: 'pointer',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '6px',
                        }}
                      >
                        <MessageCircle size={14} /> Send Link
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* ─── TAB 3: AUTOMATED WHATSAPP GATEWAY SETTINGS ─── */}
      {activeView === 'automation' && (
        <div
          style={{
            background: '#18181b',
            border: '1px solid rgba(255,255,255,0.08)',
            borderRadius: '18px',
            padding: '28px',
            maxWidth: '720px',
          }}
        >
          <h3 style={{ margin: '0 0 8px 0', fontSize: '1.25rem' }}>
            ⚙️ ස්වයංක්‍රීය WhatsApp පණිවිඩ යැවීමේ සැකසුම්
          </h3>
          <p style={{ color: '#888', fontSize: '0.9rem', marginBottom: '20px', lineHeight: 1.6 }}>
            කිසිදු මුදලක් නොගෙවා ඍජුවම WhatsApp Web/App හරහා පණිවිඩ යැවීමට <strong>Browser Direct (Free)</strong> තෝරන්න. පසුබිමෙන් 100% ස්වයංක්‍රීයව පණිවිඩ යැවීමට නොමිලේ ලබාදෙන <strong>Green-API Developer Instance</strong> හෝ <strong>Webhook</strong> සම්බන්ධ කළ හැක.
          </p>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            <div>
              <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 700, marginBottom: '6px' }}>
                WhatsApp Automation Mode
              </label>
              <select
                value={waConfig.provider}
                onChange={(e) => setWaConfig({ ...waConfig, provider: e.target.value })}
                style={{
                  width: '100%',
                  background: '#0d0d0f',
                  color: '#fff',
                  border: '1px solid rgba(255,255,255,0.15)',
                  borderRadius: '10px',
                  padding: '12px',
                }}
              >
                <option value="browser_direct">
                  1. Direct WhatsApp Click-to-Send (100% Free · Zero Setup)
                </option>
                <option value="green_api">
                  2. Green-API Free Developer Instance (Background Auto-Send)
                </option>
                <option value="ultramsg">3. UltraMsg WhatsApp Gateway</option>
                <option value="webhook">
                  4. Custom Webhook (Make.com / n8n / Zapier / Custom Bot)
                </option>
              </select>
            </div>

            {(waConfig.provider === 'green_api' || waConfig.provider === 'ultramsg') && (
              <>
                <div>
                  <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 700, marginBottom: '6px' }}>
                    Instance ID
                  </label>
                  <input
                    type="text"
                    value={waConfig.api_instance_id}
                    onChange={(e) => setWaConfig({ ...waConfig, api_instance_id: e.target.value })}
                    placeholder="e.g., 7103XXXXXX"
                    style={{
                      width: '100%',
                      background: '#0d0d0f',
                      color: '#fff',
                      border: '1px solid rgba(255,255,255,0.15)',
                      borderRadius: '10px',
                      padding: '11px 14px',
                      boxSizing: 'border-box',
                    }}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 700, marginBottom: '6px' }}>
                    API Token
                  </label>
                  <input
                    type="password"
                    value={waConfig.api_token}
                    onChange={(e) => setWaConfig({ ...waConfig, api_token: e.target.value })}
                    placeholder="Enter API Token"
                    style={{
                      width: '100%',
                      background: '#0d0d0f',
                      color: '#fff',
                      border: '1px solid rgba(255,255,255,0.15)',
                      borderRadius: '10px',
                      padding: '11px 14px',
                      boxSizing: 'border-box',
                    }}
                  />
                </div>
              </>
            )}

            {waConfig.provider === 'webhook' && (
              <div>
                <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 700, marginBottom: '6px' }}>
                  Webhook POST URL
                </label>
                <input
                  type="url"
                  value={waConfig.webhook_url}
                  onChange={(e) => setWaConfig({ ...waConfig, webhook_url: e.target.value })}
                  placeholder="https://hook.eu1.make.com/..."
                  style={{
                    width: '100%',
                    background: '#0d0d0f',
                    color: '#fff',
                    border: '1px solid rgba(255,255,255,0.15)',
                    borderRadius: '10px',
                    padding: '11px 14px',
                    boxSizing: 'border-box',
                  }}
                />
              </div>
            )}

            <button
              onClick={() => {
                saveWhatsAppAutomationConfig(waConfig);
                showToast('WhatsApp ස්වයංක්‍රීය සැකසුම් සුරකින ලදී!');
              }}
              style={{
                background: '#25d366',
                color: '#fff',
                border: 'none',
                padding: '13px 20px',
                borderRadius: '12px',
                fontWeight: 800,
                cursor: 'pointer',
                marginTop: '8px',
              }}
            >
              සැකසුම් සුරකින්න (Save Automation Config)
            </button>
          </div>
        </div>
      )}

      {/* ─── CREATE / SCHEDULE MODAL ─── */}
      {showCreateModal && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(0,0,0,0.8)',
            zIndex: 9999,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '20px',
          }}
        >
          <div
            style={{
              background: '#18181b',
              border: '1px solid rgba(255,255,255,0.12)',
              borderRadius: '20px',
              padding: '28px',
              width: '100%',
              maxWidth: '580px',
              maxHeight: '90vh',
              overflowY: 'auto',
            }}
          >
            <h3 style={{ margin: '0 0 18px 0', fontSize: '1.35rem' }}>
              {formData.type === 'sakachcha'
                ? '🎙️ නව නිර්නාමික දහම් සාකච්ඡාවක් කාලසටහන්ගත කරන්න'
                : '📺 නව YouTube ධර්ම දේශනාවක් කාලසටහන්ගත කරන්න'}
            </h3>

            <form onSubmit={handleSaveProgram} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              <div>
                <label style={{ display: 'block', fontSize: '0.84rem', color: '#aaa', marginBottom: '6px' }}>
                  වැඩසටහන් වර්ගය (Program Type)
                </label>
                <select
                  value={formData.type}
                  onChange={(e) => setFormData({ ...formData, type: e.target.value })}
                  style={{
                    width: '100%',
                    background: '#0d0d0f',
                    color: '#fff',
                    border: '1px solid rgba(255,255,255,0.15)',
                    borderRadius: '10px',
                    padding: '11px',
                  }}
                >
                  <option value="sakachcha">
                    🎙️ නිර්නාමික දහම් සාකච්ඡාව (Anonymous Voice Call inside Website)
                  </option>
                  <option value="youtube_deshana">
                    📺 කාලසටහන්ගත YouTube ධර්ම දේශනාව (Time-Based YouTube Deshana)
                  </option>
                </select>
              </div>

              {formData.type === 'sakachcha' ? (
                <div>
                  <label style={{ display: 'block', fontSize: '0.84rem', color: '#aaa', marginBottom: '6px' }}>
                    ඇමතුම් ආකාරය (Call Mode)
                  </label>
                  <select
                    value={formData.call_mode}
                    onChange={(e) => setFormData({ ...formData, call_mode: e.target.value })}
                    style={{
                      width: '100%',
                      background: '#0d0d0f',
                      color: '#fff',
                      border: '1px solid rgba(255,255,255,0.15)',
                      borderRadius: '10px',
                      padding: '11px',
                    }}
                  >
                    <option value="group">සමූහ දහම් සාකච්ඡාව (Group Anonymous Audio Call)</option>
                    <option value="one_on_one">1-on-1 පෞද්ගලික උපදේශන ඇමතුම (1-on-1 Private Call)</option>
                  </select>
                </div>
              ) : (
                <div>
                  <label style={{ display: 'block', fontSize: '0.84rem', color: '#aaa', marginBottom: '6px' }}>
                    YouTube වීඩියෝ සබැඳිය හෝ Video ID *
                  </label>
                  <input
                    type="text"
                    value={formData.youtube_url}
                    onChange={(e) => setFormData({ ...formData, youtube_url: e.target.value })}
                    placeholder="https://www.youtube.com/watch?v=... හෝ jfKfPfyJRdk"
                    style={{
                      width: '100%',
                      background: '#0d0d0f',
                      color: '#fff',
                      border: '1px solid rgba(255,255,255,0.15)',
                      borderRadius: '10px',
                      padding: '11px 14px',
                      boxSizing: 'border-box',
                    }}
                  />
                </div>
              )}

              <div>
                <label style={{ display: 'block', fontSize: '0.84rem', color: '#aaa', marginBottom: '6px' }}>
                  වැඩසටහනේ තේමාව / මාතෘකාව *
                </label>
                <input
                  type="text"
                  required
                  value={formData.title}
                  onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                  style={{
                    width: '100%',
                    background: '#0d0d0f',
                    color: '#fff',
                    border: '1px solid rgba(255,255,255,0.15)',
                    borderRadius: '10px',
                    padding: '11px 14px',
                    boxSizing: 'border-box',
                  }}
                />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.84rem', color: '#aaa', marginBottom: '6px' }}>
                  දේශකයාණන් වහන්සේ / මෙහෙයවීම
                </label>
                <input
                  type="text"
                  value={formData.speaker_name}
                  onChange={(e) => setFormData({ ...formData, speaker_name: e.target.value })}
                  style={{
                    width: '100%',
                    background: '#0d0d0f',
                    color: '#fff',
                    border: '1px solid rgba(255,255,255,0.15)',
                    borderRadius: '10px',
                    padding: '11px 14px',
                    boxSizing: 'border-box',
                  }}
                />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.84rem', color: '#aaa', marginBottom: '6px' }}>
                    ආරම්භ වන දිනය සහ වේලාව *
                  </label>
                  <input
                    type="datetime-local"
                    required
                    value={formData.scheduled_time}
                    onChange={(e) => setFormData({ ...formData, scheduled_time: e.target.value })}
                    style={{
                      width: '100%',
                      background: '#0d0d0f',
                      color: '#fff',
                      border: '1px solid rgba(255,255,255,0.15)',
                      borderRadius: '10px',
                      padding: '11px 14px',
                      boxSizing: 'border-box',
                    }}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '0.84rem', color: '#aaa', marginBottom: '6px' }}>
                    කාලසීමාව (මිනිත්තු)
                  </label>
                  <input
                    type="number"
                    value={formData.duration_minutes}
                    onChange={(e) =>
                      setFormData({ ...formData, duration_minutes: Number(e.target.value) || 60 })
                    }
                    style={{
                      width: '100%',
                      background: '#0d0d0f',
                      color: '#fff',
                      border: '1px solid rgba(255,255,255,0.15)',
                      borderRadius: '10px',
                      padding: '11px 14px',
                      boxSizing: 'border-box',
                    }}
                  />
                </div>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.84rem', color: '#aaa', marginBottom: '6px' }}>
                  කෙටි හැඳින්වීමක් (Description)
                </label>
                <textarea
                  rows={3}
                  value={formData.description}
                  onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                  style={{
                    width: '100%',
                    background: '#0d0d0f',
                    color: '#fff',
                    border: '1px solid rgba(255,255,255,0.15)',
                    borderRadius: '10px',
                    padding: '11px 14px',
                    boxSizing: 'border-box',
                  }}
                />
              </div>

              <div style={{ display: 'flex', gap: '10px', marginTop: '10px' }}>
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  style={{
                    flex: 1,
                    background: 'transparent',
                    color: '#aaa',
                    border: '1px solid rgba(255,255,255,0.15)',
                    padding: '12px',
                    borderRadius: '10px',
                    fontWeight: 700,
                    cursor: 'pointer',
                  }}
                >
                  අවලංගු කරන්න
                </button>
                <button
                  type="submit"
                  style={{
                    flex: 2,
                    background: '#25d366',
                    color: '#fff',
                    border: 'none',
                    padding: '12px',
                    borderRadius: '10px',
                    fontWeight: 800,
                    cursor: 'pointer',
                  }}
                >
                  වැඩසටහන සුරකින්න (Schedule Now)
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
