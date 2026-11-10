import React, { useState, useEffect, useRef } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import {
  PhoneCall,
  Mic,
  MicOff,
  ShieldCheck,
  Calendar,
  Clock,
  Users,
  Share2,
  MessageCircle,
  Sparkles,
  CheckCircle2,
  Video,
  Hand,
  Send,
  RefreshCw,
  ArrowLeft,
  BellRing,
  FileText,
  ExternalLink,
  Volume2,
  VolumeX,
  Lock,
  Radio,
  HelpCircle,
  Copy,
  Check,
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import YouTube from 'react-youtube';
import { supabase } from '../utils/supabase';
import {
  fetchScheduledPrograms,
  enrollInProgram,
  isProgramUnlocked,
  generateAnonymousName,
  buildSessionWhatsAppMessage,
  fetchAnonymousQuestions,
  submitAnonymousQuestion,
} from '../utils/sakachchaService';

export default function DharmaSakachchaHub() {
  const { programId } = useParams();
  const navigate = useNavigate();

  const [programs, setPrograms] = useState([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('all'); // 'all' | 'sakachcha' | 'youtube_deshana'
  const [nowMs, setNowMs] = useState(Date.now());

  // Selected program for detail/room view
  const [selectedProgram, setSelectedProgram] = useState(null);

  // Enrollment Modal State
  const [enrollModalProgram, setEnrollModalProgram] = useState(null);
  const [enrollForm, setEnrollForm] = useState({
    nickname: generateAnonymousName(),
    whatsapp_number: '',
    question: '',
  });
  const [enrolling, setEnrolling] = useState(false);
  const [enrollSuccess, setEnrollSuccess] = useState(null);

  // Anonymous Call Room State
  const [callerNickname, setCallerNickname] = useState(() => {
    return localStorage.getItem('km_anon_nickname') || generateAnonymousName();
  });
  const [inCall, setInCall] = useState(false);
  const [startMuted, setStartMuted] = useState(false);
  const [handRaised, setHandRaised] = useState(false);
  const [onlineParticipants, setOnlineParticipants] = useState([]);
  const [questions, setQuestions] = useState([]);
  const [newQuestion, setNewQuestion] = useState('');
  const [sendingQuestion, setSendingQuestion] = useState(false);
  const [copiedId, setCopiedId] = useState(null);

  // Scheduled YouTube Deshana State
  const ytPlayerRef = useRef(null);
  const [ytMuted, setYtMuted] = useState(false);

  // Tick every second so countdowns and time-based unlocks happen automatically
  useEffect(() => {
    const timer = setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    loadPrograms();

    // Realtime listener for admin updates
    const channel = supabase
      .channel('public_scheduled_programs')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'scheduled_programs' },
        () => {
          loadPrograms();
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, []);

  const loadPrograms = async () => {
    setLoading(true);
    const list = await fetchScheduledPrograms();
    setPrograms(list);
    setLoading(false);
  };

  // Sync URL param `:programId` with `selectedProgram`
  useEffect(() => {
    if (!programId) {
      setSelectedProgram(null);
      setInCall(false);
      return;
    }
    if (programs.length > 0) {
      const found = programs.find((p) => p.id === programId);
      if (found) {
        setSelectedProgram(found);
        loadSessionQuestions(found.id);
      }
    }
  }, [programId, programs]);

  const loadSessionQuestions = async (id) => {
    const qList = await fetchAnonymousQuestions(id);
    setQuestions(qList);
  };

  // Realtime presence for anonymous participants inside a session
  useEffect(() => {
    if (!selectedProgram) return;

    const visitorKey = `${callerNickname}-${Math.random().toString(36).slice(2, 6)}`;
    const presenceChannel = supabase.channel(`sakachcha_room_${selectedProgram.id}`, {
      config: { presence: { key: visitorKey } },
    });

    presenceChannel
      .on('presence', { event: 'sync' }, () => {
        const state = presenceChannel.presenceState();
        const list = [];
        for (const key in state) {
          if (state[key]?.[0]) {
            list.push(state[key][0]);
          }
        }
        setOnlineParticipants(list);
      })
      .subscribe(async (status) => {
        if (status === 'SUBSCRIBED') {
          await presenceChannel.track({
            nickname: callerNickname,
            handRaised,
            inCall,
            joinedAt: new Date().toISOString(),
          });
        }
      });

    return () => {
      supabase.removeChannel(presenceChannel);
    };
  }, [selectedProgram?.id, callerNickname, handRaised, inCall]);

  // Format countdown string
  const formatCountdown = (scheduledTimeIso) => {
    if (!scheduledTimeIso) return 'ළඟදීම';
    const diff = new Date(scheduledTimeIso).getTime() - nowMs;
    if (diff <= 0) return 'දැන් විවෘතයි (LIVE)';
    const d = Math.floor(diff / 86400000);
    const h = Math.floor((diff % 86400000) / 3600000);
    const m = Math.floor((diff % 3600000) / 60000);
    const s = Math.floor((diff % 60000) / 1000);
    return `${d > 0 ? `${d}d ` : ''}${String(h).padStart(2, '0')}h : ${String(m).padStart(2, '0')}m : ${String(s).padStart(2, '0')}s`;
  };

  const handleShareOnWhatsApp = (program) => {
    const msg = buildSessionWhatsAppMessage(program, null, 'group_share');
    const waUrl = `https://api.whatsapp.com/send?text=${encodeURIComponent(msg)}`;
    window.open(waUrl, '_blank');
  };

  const handleCopySessionLink = (program) => {
    const url = `${window.location.origin}/sakachcha/${program.id}`;
    navigator.clipboard.writeText(url);
    setCopiedId(program.id);
    setTimeout(() => setCopiedId(null), 2500);
  };

  const handleOpenEnrollModal = (program) => {
    setEnrollModalProgram(program);
    setEnrollSuccess(null);
    setEnrollForm({
      nickname: callerNickname || generateAnonymousName(),
      whatsapp_number: '',
      question: '',
    });
  };

  const handleEnrollSubmit = async (e) => {
    e.preventDefault();
    if (!enrollForm.whatsapp_number.trim()) {
      alert('කරුණාකර WhatsApp සිහිකැඳවීම ලබාගැනීම සඳහා ඔබගේ WhatsApp අංකය ඇතුළත් කරන්න.');
      return;
    }
    setEnrolling(true);
    try {
      const result = await enrollInProgram({
        program: enrollModalProgram,
        nickname: enrollForm.nickname,
        whatsapp_number: enrollForm.whatsapp_number,
        question: enrollForm.question,
      });
      setEnrollSuccess({
        enrollment: result.enrollment,
        program: enrollModalProgram,
        autoSent: result.autoSent,
      });
      if (selectedProgram && selectedProgram.id === enrollModalProgram.id) {
        loadSessionQuestions(selectedProgram.id);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setEnrolling(false);
    }
  };

  const handleSendSelfConfirmationWhatsApp = () => {
    if (!enrollSuccess) return;
    const msg = buildSessionWhatsAppMessage(
      enrollSuccess.program,
      enrollSuccess.enrollment,
      'enrollment_confirm'
    );
    const digits = enrollSuccess.enrollment.whatsapp_number.replace(/[^0-9]/g, '');
    const phone = digits.startsWith('0') ? `94${digits.slice(1)}` : digits;
    const url = `https://api.whatsapp.com/send?phone=${phone}&text=${encodeURIComponent(msg)}`;
    window.open(url, '_blank');
  };

  const handleJoinAnonymousCall = () => {
    const cleanName = callerNickname.trim() || generateAnonymousName();
    setCallerNickname(cleanName);
    localStorage.setItem('km_anon_nickname', cleanName);
    setInCall(true);
  };

  const handleAskQuestion = async (e) => {
    e.preventDefault();
    if (!newQuestion.trim() || !selectedProgram) return;
    setSendingQuestion(true);
    await submitAnonymousQuestion({
      program_id: selectedProgram.id,
      nickname: callerNickname,
      question: newQuestion,
    });
    setNewQuestion('');
    await loadSessionQuestions(selectedProgram.id);
    setSendingQuestion(false);
  };

  const filteredPrograms = programs.filter((p) => {
    if (activeTab === 'all') return true;
    return p.type === activeTab;
  });

  // Compute time-synced offset for scheduled YouTube Deshana
  const getScheduledYouTubeStartSeconds = (prog) => {
    if (!prog?.scheduled_time) return 0;
    const diffSec = Math.floor((Date.now() - new Date(prog.scheduled_time).getTime()) / 1000);
    if (diffSec <= 0) return 0;
    const maxSec = (prog.duration_minutes || 90) * 60;
    return diffSec < maxSec ? diffSec : 0;
  };

  return (
    <div
      style={{
        minHeight: 'calc(100vh - 85px)',
        background: 'var(--bg-main)',
        color: 'var(--text-main)',
        padding: '36px 5% 80px',
        fontFamily: 'var(--font-sinhala)',
      }}
    >
      <div style={{ maxWidth: '1240px', margin: '0 auto' }}>
        {/* ─── IF VIEWING A SPECIFIC SESSION (/sakachcha/:programId) ─── */}
        {selectedProgram ? (
          <div>
            {/* Back Navigation + Share Bar */}
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                flexWrap: 'wrap',
                gap: '12px',
                marginBottom: '24px',
              }}
            >
              <button
                onClick={() => {
                  setInCall(false);
                  navigate('/discussions');
                }}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '8px',
                  background: 'var(--bg-secondary)',
                  color: 'var(--text-main)',
                  border: '1px solid var(--glass-border)',
                  padding: '10px 18px',
                  borderRadius: '12px',
                  fontWeight: 600,
                  cursor: 'pointer',
                  fontFamily: 'var(--font-sinhala)',
                }}
              >
                <ArrowLeft size={18} /> සියලු සාකච්ඡා සහ දේශනා වෙත
              </button>

              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                <button
                  onClick={() => handleCopySessionLink(selectedProgram)}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '8px',
                    background: 'var(--bg-secondary)',
                    color: 'var(--text-main)',
                    border: '1px solid var(--glass-border)',
                    padding: '10px 16px',
                    borderRadius: '12px',
                    fontWeight: 600,
                    cursor: 'pointer',
                  }}
                >
                  {copiedId === selectedProgram.id ? <Check size={16} color="#16a34a" /> : <Copy size={16} />}
                  <span>{copiedId === selectedProgram.id ? 'Link Copied!' : 'Copy Link'}</span>
                </button>

                <button
                  onClick={() => handleShareOnWhatsApp(selectedProgram)}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '8px',
                    background: '#25d366',
                    color: '#fff',
                    border: 'none',
                    padding: '10px 18px',
                    borderRadius: '12px',
                    fontWeight: 700,
                    cursor: 'pointer',
                    boxShadow: '0 4px 14px rgba(37, 211, 102, 0.3)',
                  }}
                >
                  <MessageCircle size={18} /> WhatsApp මගින් බෙදාගන්න
                </button>
              </div>
            </div>

            {/* Session Header Banner */}
            <div
              style={{
                background: 'var(--bg-secondary)',
                border: '1px solid var(--glass-border)',
                borderRadius: '20px',
                padding: 'clamp(20px, 3vw, 32px)',
                marginBottom: '28px',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap', marginBottom: '12px' }}>
                <span
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                    background:
                      selectedProgram.type === 'sakachcha'
                        ? 'rgba(37, 211, 102, 0.12)'
                        : 'rgba(220, 38, 38, 0.12)',
                    color: selectedProgram.type === 'sakachcha' ? '#16a34a' : '#dc2626',
                    border: `1px solid ${
                      selectedProgram.type === 'sakachcha'
                        ? 'rgba(37, 211, 102, 0.3)'
                        : 'rgba(220, 38, 38, 0.3)'
                    }`,
                    padding: '4px 12px',
                    borderRadius: '20px',
                    fontSize: '0.8rem',
                    fontWeight: 700,
                  }}
                >
                  {selectedProgram.type === 'sakachcha' ? (
                    <>
                      <PhoneCall size={14} /> නිර්නාමික දහම් සාකච්ඡාව (100% Anonymous Voice Call)
                    </>
                  ) : (
                    <>
                      <Video size={14} /> කාලසටහන්ගත ධර්ම දේශනාව (Scheduled YouTube Deshana)
                    </>
                  )}
                </span>

                {selectedProgram.type === 'sakachcha' && (
                  <span
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '5px',
                      background: 'rgba(212, 175, 55, 0.12)',
                      color: '#d4af37',
                      padding: '4px 12px',
                      borderRadius: '20px',
                      fontSize: '0.78rem',
                      fontWeight: 700,
                    }}
                  >
                    <ShieldCheck size={14} /> දුරකථන අංක සම්පූර්ණයෙන්ම සඟවා ඇත
                  </span>
                )}

                {isProgramUnlocked(selectedProgram) ? (
                  <span
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '6px',
                      background: '#dc2626',
                      color: '#fff',
                      padding: '4px 12px',
                      borderRadius: '20px',
                      fontSize: '0.78rem',
                      fontWeight: 800,
                    }}
                  >
                    <Radio size={13} /> LIVE NOW
                  </span>
                ) : (
                  <span
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '6px',
                      background: 'rgba(245, 158, 11, 0.15)',
                      color: '#f59e0b',
                      padding: '4px 12px',
                      borderRadius: '20px',
                      fontSize: '0.78rem',
                      fontWeight: 700,
                    }}
                  >
                    <Clock size={13} /> ආරම්භ වීමට: {formatCountdown(selectedProgram.scheduled_time)}
                  </span>
                )}
              </div>

              <h1
                style={{
                  fontSize: 'clamp(1.5rem, 3vw, 2.2rem)',
                  fontWeight: 800,
                  margin: '0 0 8px 0',
                  lineHeight: 1.35,
                }}
              >
                {selectedProgram.title}
              </h1>
              <p style={{ color: 'var(--text-muted)', margin: '0 0 12px 0', fontSize: '1.02rem' }}>
                🧘 මෙහෙයවීම: <strong style={{ color: 'var(--text-main)' }}>{selectedProgram.speaker_name}</strong>
              </p>
              {selectedProgram.description && (
                <p style={{ color: 'var(--text-muted)', margin: 0, lineHeight: 1.65, fontSize: '0.95rem' }}>
                  {selectedProgram.description}
                </p>
              )}
            </div>

            {/* ─── LOCKED / UPCOMING STATE (COUNTDOWN + FUTURE ENROLLMENT) ─── */}
            {!isProgramUnlocked(selectedProgram) ? (
              <div
                style={{
                  background: 'var(--bg-secondary)',
                  border: '1px solid var(--glass-border)',
                  borderRadius: '24px',
                  padding: 'clamp(28px, 5vw, 56px)',
                  textAlign: 'center',
                  maxWidth: '760px',
                  margin: '0 auto 32px',
                }}
              >
                <div
                  style={{
                    width: '72px',
                    height: '72px',
                    borderRadius: '50%',
                    background: 'rgba(140, 21, 21, 0.1)',
                    color: 'var(--primary)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    margin: '0 auto 20px',
                  }}
                >
                  <Clock size={36} />
                </div>

                <h2 style={{ fontSize: '1.6rem', margin: '0 0 10px 0' }}>
                  මෙම වැඩසටහන නියමිත වේලාවට ස්වයංක්‍රීයව විවෘත වේ
                </h2>
                <p style={{ color: 'var(--text-muted)', maxWidth: '540px', margin: '0 auto 24px', lineHeight: 1.6 }}>
                  {selectedProgram.type === 'sakachcha'
                    ? 'නියමිත වේලාව උදාවූ සැණින් මෙම පිටුවෙහි නිර්නාමික හඬ ඇමතුම් මණ්ඩපය (Anonymous Voice Call) ස්වයංක්‍රීයව විවෘත වේ.'
                    : 'නියමිත වේලාව උදාවූ සැණින් මෙම පිටුවෙහි ධර්ම දේශනා වීඩියෝව ස්වයංක්‍රීයව විකාශය වීම ආරම්භ වේ.'}
                </p>

                {/* Countdown Box */}
                <div
                  style={{
                    background: 'var(--bg-main)',
                    border: '1px solid var(--glass-border)',
                    borderRadius: '18px',
                    padding: '24px',
                    maxWidth: '420px',
                    margin: '0 auto 28px',
                  }}
                >
                  <div
                    style={{
                      fontSize: '0.8rem',
                      textTransform: 'uppercase',
                      letterSpacing: '1.5px',
                      color: 'var(--text-muted)',
                      marginBottom: '8px',
                    }}
                  >
                    ආරම්භ වීමට ඉතිරි කාලය
                  </div>
                  <div
                    style={{
                      fontSize: 'clamp(1.6rem, 4vw, 2.4rem)',
                      fontFamily: 'monospace',
                      fontWeight: 800,
                      color: 'var(--primary)',
                    }}
                  >
                    {formatCountdown(selectedProgram.scheduled_time)}
                  </div>
                  <div style={{ fontSize: '0.88rem', color: 'var(--text-muted)', marginTop: '8px' }}>
                    📅{' '}
                    {new Date(selectedProgram.scheduled_time).toLocaleDateString('si-LK', {
                      year: 'numeric',
                      month: 'long',
                      day: 'numeric',
                    })}{' '}
                    | ⏰{' '}
                    {new Date(selectedProgram.scheduled_time).toLocaleTimeString('en-US', {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </div>
                </div>

                {/* Future Enrollment CTA */}
                <button
                  onClick={() => handleOpenEnrollModal(selectedProgram)}
                  style={{
                    background: '#25d366',
                    color: '#fff',
                    border: 'none',
                    padding: '16px 32px',
                    borderRadius: '30px',
                    fontSize: '1.08rem',
                    fontWeight: 800,
                    fontFamily: 'var(--font-sinhala)',
                    cursor: 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '10px',
                    boxShadow: '0 10px 25px rgba(37, 211, 102, 0.35)',
                  }}
                >
                  <BellRing size={20} /> කලින් ලියාපදිංචි වන්න (WhatsApp සිහිකැඳවීම ලබාගන්න)
                </button>
              </div>
            ) : (
              /* ─── UNLOCKED / LIVE STATE ─── */
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))',
                  gap: '24px',
                  alignItems: 'start',
                }}
              >
                {/* Left / Main Stage (2/3 width on desktop) */}
                <div style={{ gridColumn: 'span 2', minWidth: 0 }}>
                  {selectedProgram.type === 'sakachcha' ? (
                    /* ─── ANONYMOUS DHARMA SAKACHCHA VOICE CALL ROOM ─── */
                    <div
                      style={{
                        background: '#0f171e',
                        color: '#fff',
                        borderRadius: '22px',
                        border: '1px solid rgba(37, 211, 102, 0.25)',
                        overflow: 'hidden',
                        boxShadow: '0 20px 50px rgba(0,0,0,0.25)',
                      }}
                    >
                      {/* WhatsApp-Style Top Call Bar */}
                      <div
                        style={{
                          background: 'linear-gradient(90deg, #075e54 0%, #128c7e 100%)',
                          padding: '16px 24px',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          flexWrap: 'wrap',
                          gap: '12px',
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                          <div
                            style={{
                              width: '42px',
                              height: '42px',
                              borderRadius: '50%',
                              background: 'rgba(255,255,255,0.18)',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                            }}
                          >
                            <PhoneCall size={22} color="#fff" />
                          </div>
                          <div>
                            <div style={{ fontWeight: 800, fontSize: '1.02rem' }}>
                              කල්‍යාණමිත්ත නිර්නාමික හඬ මණ්ඩපය
                            </div>
                            <div style={{ fontSize: '0.78rem', color: 'rgba(255,255,255,0.85)', display: 'flex', alignItems: 'center', gap: '6px' }}>
                              <Lock size={12} /> End-to-End Anonymous Audio · දුරකථන අංක හෙළි නොවේ
                            </div>
                          </div>
                        </div>

                        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                          <span
                            style={{
                              background: 'rgba(0,0,0,0.25)',
                              padding: '6px 12px',
                              borderRadius: '20px',
                              fontSize: '0.8rem',
                              fontWeight: 700,
                              display: 'flex',
                              alignItems: 'center',
                              gap: '6px',
                            }}
                          >
                            <Users size={14} /> {Math.max(1, onlineParticipants.length)} සම්බන්ධ වී ඇත
                          </span>
                        </div>
                      </div>

                      {!inCall ? (
                        /* Pre-Call Anonymous Nickname Setup Card */
                        <div style={{ padding: 'clamp(28px, 5vw, 48px)', textAlign: 'center' }}>
                          <div
                            style={{
                              width: '80px',
                              height: '80px',
                              borderRadius: '50%',
                              background: 'rgba(37, 211, 102, 0.12)',
                              border: '2px solid rgba(37, 211, 102, 0.4)',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              margin: '0 auto 20px',
                              color: '#25d366',
                            }}
                          >
                            <ShieldCheck size={40} />
                          </div>

                          <h3 style={{ fontSize: '1.5rem', margin: '0 0 8px 0', color: '#fff' }}>
                            නිර්නාමිකව හඬ ඇමතුමට සම්බන්ධ වන්න
                          </h3>
                          <p
                            style={{
                              color: '#9ca3af',
                              maxWidth: '500px',
                              margin: '0 auto 28px',
                              fontSize: '0.94rem',
                              lineHeight: 1.6,
                            }}
                          >
                            ඔබගේ WhatsApp දුරකථන අංකය, ඡායාරූපය හෝ සැබෑ නම කිසිවෙකුටත් නොපෙනේ. පහත නිර්නාමික නාමයෙන් (Anonymous Nickname) ඇමතුමට එක්වන්න.
                          </p>

                          {/* Nickname Picker */}
                          <div style={{ maxWidth: '420px', margin: '0 auto 20px', textAlign: 'left' }}>
                            <label
                              style={{
                                display: 'block',
                                fontSize: '0.82rem',
                                color: '#9ca3af',
                                marginBottom: '6px',
                                fontWeight: 600,
                              }}
                            >
                              ඔබගේ නිර්නාමික නාමය (Anonymous Display Name):
                            </label>
                            <div style={{ display: 'flex', gap: '8px' }}>
                              <input
                                type="text"
                                value={callerNickname}
                                onChange={(e) => setCallerNickname(e.target.value)}
                                placeholder="උදා: සදහම් මිතුරා #108"
                                style={{
                                  flex: 1,
                                  background: '#1e293b',
                                  border: '1px solid rgba(255,255,255,0.15)',
                                  borderRadius: '12px',
                                  padding: '12px 16px',
                                  color: '#fff',
                                  fontSize: '1rem',
                                  outline: 'none',
                                }}
                              />
                              <button
                                type="button"
                                onClick={() => setCallerNickname(generateAnonymousName())}
                                title="වෙනත් නිර්නාමික නමක් තෝරන්න"
                                style={{
                                  background: '#1e293b',
                                  border: '1px solid rgba(255,255,255,0.15)',
                                  color: '#25d366',
                                  borderRadius: '12px',
                                  padding: '0 14px',
                                  cursor: 'pointer',
                                  display: 'flex',
                                  alignItems: 'center',
                                  gap: '6px',
                                  fontWeight: 600,
                                }}
                              >
                                <RefreshCw size={16} /> වෙනස් කරන්න
                              </button>
                            </div>
                          </div>

                          {/* Join Muted Option */}
                          <div
                            style={{
                              display: 'flex',
                              justifyContent: 'center',
                              gap: '12px',
                              marginBottom: '28px',
                              flexWrap: 'wrap',
                            }}
                          >
                            <button
                              type="button"
                              onClick={() => setStartMuted(false)}
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '8px',
                                padding: '10px 18px',
                                borderRadius: '12px',
                                border: `1px solid ${!startMuted ? '#25d366' : 'rgba(255,255,255,0.12)'}`,
                                background: !startMuted ? 'rgba(37, 211, 102, 0.15)' : 'transparent',
                                color: '#fff',
                                cursor: 'pointer',
                                fontWeight: 600,
                              }}
                            >
                              <Mic size={16} color="#25d366" /> කතා කිරීමට (Mic On)
                            </button>
                            <button
                              type="button"
                              onClick={() => setStartMuted(true)}
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '8px',
                                padding: '10px 18px',
                                borderRadius: '12px',
                                border: `1px solid ${startMuted ? '#25d366' : 'rgba(255,255,255,0.12)'}`,
                                background: startMuted ? 'rgba(37, 211, 102, 0.15)' : 'transparent',
                                color: '#fff',
                                cursor: 'pointer',
                                fontWeight: 600,
                              }}
                            >
                              <MicOff size={16} color="#f59e0b" /> ශ්‍රවණයට පමණක් (Listener Mode)
                            </button>
                          </div>

                          {/* Start Call Button */}
                          <button
                            onClick={handleJoinAnonymousCall}
                            style={{
                              background: '#25d366',
                              color: '#fff',
                              border: 'none',
                              padding: '16px 38px',
                              borderRadius: '30px',
                              fontSize: '1.15rem',
                              fontWeight: 800,
                              fontFamily: 'var(--font-sinhala)',
                              cursor: 'pointer',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '12px',
                              boxShadow: '0 10px 30px rgba(37, 211, 102, 0.4)',
                            }}
                          >
                            <PhoneCall size={22} /> නිර්නාමික හඬ ඇමතුමට එක්වන්න
                          </button>
                        </div>
                      ) : (
                        /* Live Embedded Anonymous Audio Call Room (Jitsi WebRTC Audio-Only Mode) */
                        <div>
                          <div
                            style={{
                              padding: '12px 20px',
                              background: '#111b21',
                              borderBottom: '1px solid rgba(255,255,255,0.08)',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'space-between',
                              flexWrap: 'wrap',
                              gap: '10px',
                            }}
                          >
                            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', fontSize: '0.88rem' }}>
                              <span
                                style={{
                                  width: '10px',
                                  height: '10px',
                                  borderRadius: '50%',
                                  background: '#25d366',
                                  display: 'inline-block',
                                }}
                              />
                              <span>
                                ඔබ සම්බන්ධ වී සිටින්නේ: <strong style={{ color: '#25d366' }}>{callerNickname}</strong> (නිර්නාමික)
                              </span>
                            </div>

                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                              <button
                                onClick={() => setHandRaised((h) => !h)}
                                style={{
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: '6px',
                                  background: handRaised ? '#f59e0b' : 'rgba(255,255,255,0.08)',
                                  color: handRaised ? '#000' : '#fff',
                                  border: 'none',
                                  padding: '7px 14px',
                                  borderRadius: '10px',
                                  fontWeight: 700,
                                  fontSize: '0.82rem',
                                  cursor: 'pointer',
                                }}
                              >
                                <Hand size={15} /> {handRaised ? 'අත ඔසවා ඇත' : 'ප්‍රශ්නයක් ඇසීමට අත ඔසවන්න'}
                              </button>

                              <a
                                href={`https://meet.jit.si/${encodeURIComponent(
                                  selectedProgram.room_code || `Kalyanamitta_Sakachcha_${selectedProgram.id}`
                                )}#config.startWithVideoMuted=true&config.startWithAudioMuted=${startMuted}&userInfo.displayName="${encodeURIComponent(
                                  callerNickname
                                )}"`}
                                target="_blank"
                                rel="noopener noreferrer"
                                style={{
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: '5px',
                                  background: 'rgba(255,255,255,0.08)',
                                  color: '#cbd5e1',
                                  textDecoration: 'none',
                                  padding: '7px 12px',
                                  borderRadius: '10px',
                                  fontSize: '0.8rem',
                                  fontWeight: 600,
                                }}
                              >
                                <ExternalLink size={14} /> Full Screen
                              </a>

                              <button
                                onClick={() => setInCall(false)}
                                style={{
                                  background: '#ef4444',
                                  color: '#fff',
                                  border: 'none',
                                  padding: '7px 14px',
                                  borderRadius: '10px',
                                  fontWeight: 700,
                                  fontSize: '0.82rem',
                                  cursor: 'pointer',
                                }}
                              >
                                ඇමතුමෙන් ඉවත් වන්න
                              </button>
                            </div>
                          </div>

                          {/* Embedded WebRTC Audio Room */}
                          <div style={{ width: '100%', height: '500px', background: '#0b141a' }}>
                            <iframe
                              title="Kalyanamitta Anonymous Dharma Sakachcha Audio Call"
                              src={`https://meet.jit.si/${encodeURIComponent(
                                selectedProgram.room_code || `Kalyanamitta_Sakachcha_${selectedProgram.id}`
                              )}#config.startWithVideoMuted=true&config.startWithAudioMuted=${startMuted}&config.prejoinPageEnabled=false&config.disableDeepLinking=true&userInfo.displayName="${encodeURIComponent(
                                callerNickname
                              )}"`}
                              allow="microphone; camera; fullscreen; display-capture; autoplay"
                              style={{ width: '100%', height: '100%', border: 'none' }}
                            />
                          </div>
                        </div>
                      )}
                    </div>
                  ) : (
                    /* ─── SCHEDULED TIME-BASED YOUTUBE DHAMMA DESHANA PLAYER ─── */
                    <div
                      style={{
                        background: '#000',
                        borderRadius: '22px',
                        overflow: 'hidden',
                        border: '1px solid var(--glass-border)',
                        boxShadow: '0 20px 50px rgba(0,0,0,0.25)',
                      }}
                    >
                      <div style={{ position: 'relative', paddingBottom: '56.25%', height: 0 }}>
                        {selectedProgram.youtube_video_id ? (
                          <YouTube
                            videoId={selectedProgram.youtube_video_id}
                            opts={{
                              width: '100%',
                              height: '100%',
                              playerVars: {
                                autoplay: 1,
                                controls: 1,
                                modestbranding: 1,
                                rel: 0,
                                start: getScheduledYouTubeStartSeconds(selectedProgram),
                              },
                            }}
                            onReady={(e) => {
                              ytPlayerRef.current = e.target;
                            }}
                            style={{
                              position: 'absolute',
                              top: 0,
                              left: 0,
                              width: '100%',
                              height: '100%',
                            }}
                          />
                        ) : (
                          <div
                            style={{
                              position: 'absolute',
                              inset: 0,
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              color: '#999',
                            }}
                          >
                            වීඩියෝ සබැඳිය සකසා නොමැත.
                          </div>
                        )}
                      </div>

                      <div
                        style={{
                          padding: '16px 24px',
                          background: '#111',
                          color: '#fff',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          flexWrap: 'wrap',
                          gap: '12px',
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', fontSize: '0.9rem' }}>
                          <Radio size={18} color="#ef4444" />
                          <span>නියමිත කාලසටහනට අනුව ධර්ම දේශනාව විකාශය වේ</span>
                        </div>

                        {selectedProgram.pdf_url && (
                          <a
                            href={selectedProgram.pdf_url}
                            target="_blank"
                            rel="noopener noreferrer"
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '6px',
                              background: 'var(--primary)',
                              color: '#fff',
                              textDecoration: 'none',
                              padding: '8px 16px',
                              borderRadius: '10px',
                              fontSize: '0.85rem',
                              fontWeight: 700,
                            }}
                          >
                            <FileText size={16} /> සූත්‍ර පත්‍රිකාව (PDF)
                          </a>
                        )}
                      </div>
                    </div>
                  )}
                </div>

                {/* Right Column: Anonymous Live Dhamma Questions & Participants */}
                <div
                  style={{
                    background: 'var(--bg-secondary)',
                    border: '1px solid var(--glass-border)',
                    borderRadius: '20px',
                    padding: '22px',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '18px',
                  }}
                >
                  <div>
                    <h3 style={{ margin: '0 0 4px 0', fontSize: '1.1rem', display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <HelpCircle size={18} color="var(--primary)" /> නිර්නාමික දහම් ප්‍රශ්න (Anonymous Q&A)
                    </h3>
                    <p style={{ margin: 0, fontSize: '0.82rem', color: 'var(--text-muted)' }}>
                      ඔබගේ නම හෝ දුරකථන අංකය හෙළි නොකර ස්වාමීන් වහන්සේ වෙත දහම් ගැටලු යොමු කරන්න.
                    </p>
                  </div>

                  {/* Ask Question Form */}
                  <form onSubmit={handleAskQuestion} style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                    <textarea
                      rows={3}
                      value={newQuestion}
                      onChange={(e) => setNewQuestion(e.target.value)}
                      placeholder="ඔබගේ දහම් ගැටලුව මෙහි සටහන් කරන්න..."
                      style={{
                        width: '100%',
                        padding: '10px 14px',
                        borderRadius: '12px',
                        border: '1px solid var(--glass-border)',
                        background: 'var(--bg-main)',
                        color: 'var(--text-main)',
                        fontFamily: 'var(--font-sinhala)',
                        fontSize: '0.9rem',
                        resize: 'vertical',
                        boxSizing: 'border-box',
                      }}
                    />
                    <button
                      type="submit"
                      disabled={sendingQuestion}
                      style={{
                        background: 'var(--primary)',
                        color: '#fff',
                        border: 'none',
                        padding: '10px 16px',
                        borderRadius: '10px',
                        fontWeight: 700,
                        fontFamily: 'var(--font-sinhala)',
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: '8px',
                      }}
                    >
                      <Send size={15} /> නිර්නාමිකව යොමු කරන්න ({callerNickname})
                    </button>
                  </form>

                  {/* Questions List */}
                  <div
                    style={{
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '10px',
                      maxHeight: '340px',
                      overflowY: 'auto',
                    }}
                  >
                    {questions.length === 0 ? (
                      <div style={{ textAlign: 'center', color: 'var(--text-muted)', padding: '20px 0', fontSize: '0.88rem' }}>
                        තවම ප්‍රශ්න යොමු කර නොමැත. පළමු දහම් ගැටලුව යොමු කරන්න.
                      </div>
                    ) : (
                      questions.map((q) => (
                        <div
                          key={q.id}
                          style={{
                            background: 'var(--bg-main)',
                            border: '1px solid var(--glass-border)',
                            borderRadius: '12px',
                            padding: '12px 14px',
                          }}
                        >
                          <div
                            style={{
                              display: 'flex',
                              justifyContent: 'space-between',
                              fontSize: '0.75rem',
                              color: 'var(--primary)',
                              fontWeight: 700,
                              marginBottom: '4px',
                            }}
                          >
                            <span>🛡️ {q.nickname}</span>
                            <span style={{ color: 'var(--text-muted)', fontWeight: 400 }}>
                              {new Date(q.created_at).toLocaleTimeString('en-US', {
                                hour: '2-digit',
                                minute: '2-digit',
                              })}
                            </span>
                          </div>
                          <div style={{ fontSize: '0.9rem', lineHeight: 1.5 }}>{q.question}</div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>
        ) : (
          /* ─── MAIN HUB VIEW (/discussions or /sakachcha) ─── */
          <div>
            {/* Hero Header */}
            <div
              style={{
                background: 'linear-gradient(135deg, rgba(140, 21, 21, 0.08) 0%, rgba(37, 211, 102, 0.06) 100%)',
                border: '1px solid var(--glass-border)',
                borderRadius: '24px',
                padding: 'clamp(28px, 4vw, 48px)',
                marginBottom: '36px',
                textAlign: 'center',
              }}
            >
              <div
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '8px',
                  background: 'rgba(37, 211, 102, 0.12)',
                  color: '#16a34a',
                  border: '1px solid rgba(37, 211, 102, 0.3)',
                  padding: '6px 16px',
                  borderRadius: '30px',
                  fontSize: '0.85rem',
                  fontWeight: 800,
                  marginBottom: '16px',
                }}
              >
                <ShieldCheck size={18} /> 100% නිර්නාමික දහම් සාකච්ඡා සහ කාලසටහන්ගත ධර්ම දේශනා
              </div>

              <h1
                style={{
                  fontSize: 'clamp(2rem, 4vw, 3rem)',
                  fontWeight: 800,
                  margin: '0 0 14px 0',
                  lineHeight: 1.25,
                }}
              >
                කල්‍යාණමිත්ත දහම් සාකච්ඡා හඬ මණ්ඩපය
              </h1>

              <p
                style={{
                  color: 'var(--text-muted)',
                  maxWidth: '720px',
                  margin: '0 auto 24px',
                  fontSize: '1.08rem',
                  lineHeight: 1.7,
                }}
              >
                ඔබගේ <strong>WhatsApp දුරකථන අංකය කිසිවෙකුටත් හෙළි නොකර (100% Anonymous Voice Call)</strong> වෙබ් අඩවිය හරහා සජීවී හඬ සාකච්ඡාවන්ට සම්බන්ධ වන්න. ඉදිරි දේශනා සහ සාකච්ඡා සඳහා කලින් ලියාපදිංචි වී (Future Enrollment) WhatsApp මගින් ස්වයංක්‍රීයව සබැඳිය ලබාගන්න.
              </p>

              {/* Filter Tabs */}
              <div
                style={{
                  display: 'inline-flex',
                  gap: '8px',
                  background: 'var(--bg-secondary)',
                  padding: '6px',
                  borderRadius: '16px',
                  border: '1px solid var(--glass-border)',
                  flexWrap: 'wrap',
                  justifyContent: 'center',
                }}
              >
                {[
                  { id: 'all', label: 'සියලු වැඩසටහන් (All)' },
                  { id: 'sakachcha', label: '🎙️ නිර්නාමික හඬ සාකච්ඡා (Anonymous Calls)' },
                  { id: 'youtube_deshana', label: '📺 කාලසටහන්ගත ධර්ම දේශනා (YouTube)' },
                ].map((t) => (
                  <button
                    key={t.id}
                    onClick={() => setActiveTab(t.id)}
                    style={{
                      background: activeTab === t.id ? 'var(--primary)' : 'transparent',
                      color: activeTab === t.id ? '#fff' : 'var(--text-main)',
                      border: 'none',
                      padding: '10px 18px',
                      borderRadius: '12px',
                      fontWeight: 700,
                      fontFamily: 'var(--font-sinhala)',
                      fontSize: '0.92rem',
                      cursor: 'pointer',
                      transition: 'all 0.2s',
                    }}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Programs Grid */}
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fill, minmax(340px, 1fr))',
                gap: '24px',
              }}
            >
              {filteredPrograms.map((prog) => {
                const unlocked = isProgramUnlocked(prog);
                const isSakachcha = prog.type === 'sakachcha';

                return (
                  <div
                    key={prog.id}
                    style={{
                      background: 'var(--bg-secondary)',
                      border: `1px solid ${
                        unlocked ? 'rgba(37, 211, 102, 0.45)' : 'var(--glass-border)'
                      }`,
                      borderRadius: '20px',
                      padding: '24px',
                      display: 'flex',
                      flexDirection: 'column',
                      justifyContent: 'space-between',
                      gap: '18px',
                      boxShadow: unlocked ? '0 12px 30px rgba(37, 211, 102, 0.1)' : 'none',
                    }}
                  >
                    <div>
                      {/* Badges */}
                      <div
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: '8px',
                          marginBottom: '14px',
                          flexWrap: 'wrap',
                        }}
                      >
                        <span
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '6px',
                            background: isSakachcha
                              ? 'rgba(37, 211, 102, 0.12)'
                              : 'rgba(220, 38, 38, 0.12)',
                            color: isSakachcha ? '#16a34a' : '#dc2626',
                            padding: '4px 12px',
                            borderRadius: '20px',
                            fontSize: '0.76rem',
                            fontWeight: 800,
                          }}
                        >
                          {isSakachcha ? (
                            <>
                              <PhoneCall size={13} />{' '}
                              {prog.call_mode === 'one_on_one'
                                ? '1-on-1 නිර්නාමික ඇමතුම'
                                : 'නිර්නාමික සමූහ හඬ සාකච්ඡාව'}
                            </>
                          ) : (
                            <>
                              <Video size={13} /> කාලසටහන්ගත YouTube දේශනාව
                            </>
                          )}
                        </span>

                        {unlocked ? (
                          <span
                            style={{
                              background: '#dc2626',
                              color: '#fff',
                              padding: '3px 10px',
                              borderRadius: '14px',
                              fontSize: '0.72rem',
                              fontWeight: 800,
                            }}
                          >
                            🔴 LIVE NOW
                          </span>
                        ) : (
                          <span
                            style={{
                              background: 'rgba(245, 158, 11, 0.14)',
                              color: '#d97706',
                              padding: '3px 10px',
                              borderRadius: '14px',
                              fontSize: '0.75rem',
                              fontWeight: 700,
                              fontFamily: 'monospace',
                            }}
                          >
                            ⏳ {formatCountdown(prog.scheduled_time)}
                          </span>
                        )}
                      </div>

                      <h3
                        style={{
                          fontSize: '1.25rem',
                          fontWeight: 800,
                          margin: '0 0 8px 0',
                          lineHeight: 1.4,
                        }}
                      >
                        {prog.title}
                      </h3>

                      <div
                        style={{
                          fontSize: '0.88rem',
                          color: 'var(--text-muted)',
                          marginBottom: '10px',
                          fontWeight: 600,
                        }}
                      >
                        🧘 {prog.speaker_name}
                      </div>

                      <p
                        style={{
                          fontSize: '0.9rem',
                          color: 'var(--text-muted)',
                          lineHeight: 1.6,
                          margin: '0 0 14px 0',
                        }}
                      >
                        {prog.description}
                      </p>

                      {/* Date & Time Row */}
                      <div
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: '12px',
                          fontSize: '0.82rem',
                          color: 'var(--text-muted)',
                          background: 'var(--bg-main)',
                          padding: '10px 14px',
                          borderRadius: '12px',
                          border: '1px solid var(--glass-border)',
                        }}
                      >
                        <Calendar size={15} color="var(--primary)" />
                        <span>
                          {new Date(prog.scheduled_time).toLocaleDateString('si-LK', {
                            month: 'short',
                            day: 'numeric',
                          })}{' '}
                          ·{' '}
                          {new Date(prog.scheduled_time).toLocaleTimeString('en-US', {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </span>
                      </div>
                    </div>

                    {/* Action Buttons */}
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                      {unlocked ? (
                        <button
                          onClick={() => navigate(`/sakachcha/${prog.id}`)}
                          style={{
                            width: '100%',
                            background: isSakachcha ? '#25d366' : 'var(--primary)',
                            color: '#fff',
                            border: 'none',
                            padding: '13px 18px',
                            borderRadius: '12px',
                            fontWeight: 800,
                            fontFamily: 'var(--font-sinhala)',
                            fontSize: '0.98rem',
                            cursor: 'pointer',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            gap: '8px',
                          }}
                        >
                          {isSakachcha ? (
                            <>
                              <PhoneCall size={18} /> නිර්නාමිකව ඇමතුමට එක්වන්න
                            </>
                          ) : (
                            <>
                              <Video size={18} /> දේශනාවට සම්බන්ධ වන්න
                            </>
                          )}
                        </button>
                      ) : (
                        <div style={{ display: 'grid', gridTemplateColumns: '1fr auto', gap: '8px' }}>
                          <button
                            onClick={() => handleOpenEnrollModal(prog)}
                            style={{
                              background: 'var(--primary)',
                              color: '#fff',
                              border: 'none',
                              padding: '12px 16px',
                              borderRadius: '12px',
                              fontWeight: 700,
                              fontFamily: 'var(--font-sinhala)',
                              fontSize: '0.92rem',
                              cursor: 'pointer',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              gap: '8px',
                            }}
                          >
                            <BellRing size={16} /> ලියාපදිංචි වන්න (Enroll)
                          </button>
                          <button
                            onClick={() => navigate(`/sakachcha/${prog.id}`)}
                            style={{
                              background: 'var(--bg-main)',
                              color: 'var(--text-main)',
                              border: '1px solid var(--glass-border)',
                              padding: '12px 14px',
                              borderRadius: '12px',
                              fontWeight: 600,
                              cursor: 'pointer',
                              fontSize: '0.85rem',
                            }}
                          >
                            විස්තර
                          </button>
                        </div>
                      )}

                      <div style={{ display: 'flex', gap: '8px' }}>
                        <button
                          onClick={() => handleShareOnWhatsApp(prog)}
                          style={{
                            flex: 1,
                            background: 'rgba(37, 211, 102, 0.1)',
                            color: '#16a34a',
                            border: '1px solid rgba(37, 211, 102, 0.25)',
                            padding: '9px 12px',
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
                          onClick={() => handleCopySessionLink(prog)}
                          style={{
                            background: 'var(--bg-main)',
                            color: 'var(--text-muted)',
                            border: '1px solid var(--glass-border)',
                            padding: '9px 12px',
                            borderRadius: '10px',
                            fontWeight: 600,
                            fontSize: '0.82rem',
                            cursor: 'pointer',
                            display: 'flex',
                            alignItems: 'center',
                            gap: '5px',
                          }}
                        >
                          {copiedId === prog.id ? <Check size={14} color="#16a34a" /> : <Copy size={14} />}
                          {copiedId === prog.id ? 'Copied' : 'Link'}
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* ─── FUTURE ENROLLMENT MODAL (WITH AUTO WHATSAPP CONFIRMATION) ─── */}
      <AnimatePresence>
        {enrollModalProgram && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            style={{
              position: 'fixed',
              inset: 0,
              background: 'rgba(0,0,0,0.75)',
              backdropFilter: 'blur(6px)',
              zIndex: 9999,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              padding: '20px',
            }}
          >
            <motion.div
              initial={{ scale: 0.95, y: 15 }}
              animate={{ scale: 1, y: 0 }}
              exit={{ scale: 0.95, y: 15 }}
              style={{
                background: 'var(--bg-secondary)',
                color: 'var(--text-main)',
                border: '1px solid var(--glass-border)',
                borderRadius: '22px',
                padding: '28px',
                width: '100%',
                maxWidth: '500px',
                fontFamily: 'var(--font-sinhala)',
              }}
            >
              {!enrollSuccess ? (
                <form onSubmit={handleEnrollSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                  <div>
                    <div
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '6px',
                        background: 'rgba(37, 211, 102, 0.12)',
                        color: '#16a34a',
                        padding: '4px 10px',
                        borderRadius: '14px',
                        fontSize: '0.75rem',
                        fontWeight: 800,
                        marginBottom: '8px',
                      }}
                    >
                      <MessageCircle size={13} /> WhatsApp ස්වයංක්‍රීය සිහිකැඳවීම
                    </div>
                    <h3 style={{ margin: '0 0 6px 0', fontSize: '1.35rem' }}>
                      වැඩසටහන සඳහා කලින් ලියාපදිංචි වන්න
                    </h3>
                    <p style={{ margin: 0, fontSize: '0.88rem', color: 'var(--text-muted)' }}>
                      {enrollModalProgram.title}
                    </p>
                  </div>

                  <div>
                    <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 700, marginBottom: '6px' }}>
                      නිර්නාමික නාමය (Anonymous Nickname)
                    </label>
                    <input
                      type="text"
                      value={enrollForm.nickname}
                      onChange={(e) => setEnrollForm({ ...enrollForm, nickname: e.target.value })}
                      style={{
                        width: '100%',
                        padding: '11px 14px',
                        borderRadius: '10px',
                        border: '1px solid var(--glass-border)',
                        background: 'var(--bg-main)',
                        color: 'var(--text-main)',
                        boxSizing: 'border-box',
                      }}
                    />
                  </div>

                  <div>
                    <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 700, marginBottom: '6px' }}>
                      WhatsApp දුරකථන අංකය (සබැඳිය එවීමට පමණි — සාකච්ඡාවේදී කිසිවෙකුට නොපෙනේ) *
                    </label>
                    <input
                      type="tel"
                      required
                      value={enrollForm.whatsapp_number}
                      onChange={(e) => setEnrollForm({ ...enrollForm, whatsapp_number: e.target.value })}
                      placeholder="077XXXXXXX"
                      style={{
                        width: '100%',
                        padding: '11px 14px',
                        borderRadius: '10px',
                        border: '1px solid var(--glass-border)',
                        background: 'var(--bg-main)',
                        color: 'var(--text-main)',
                        boxSizing: 'border-box',
                      }}
                    />
                  </div>

                  <div>
                    <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 700, marginBottom: '6px' }}>
                      සාකච්ඡාවේදී ඇසීමට කැමති දහම් ගැටලුවක් වේ නම් (අත්‍යවශ්‍ය නොවේ)
                    </label>
                    <textarea
                      rows={3}
                      value={enrollForm.question}
                      onChange={(e) => setEnrollForm({ ...enrollForm, question: e.target.value })}
                      placeholder="ඔබගේ දහම් ගැටලුව නිර්නාමිකව මෙහි සටහන් කරන්න..."
                      style={{
                        width: '100%',
                        padding: '11px 14px',
                        borderRadius: '10px',
                        border: '1px solid var(--glass-border)',
                        background: 'var(--bg-main)',
                        color: 'var(--text-main)',
                        boxSizing: 'border-box',
                      }}
                    />
                  </div>

                  <div style={{ display: 'flex', gap: '10px', marginTop: '8px' }}>
                    <button
                      type="button"
                      onClick={() => setEnrollModalProgram(null)}
                      style={{
                        flex: 1,
                        padding: '12px',
                        borderRadius: '12px',
                        border: '1px solid var(--glass-border)',
                        background: 'transparent',
                        color: 'var(--text-main)',
                        fontWeight: 600,
                        cursor: 'pointer',
                      }}
                    >
                      අවලංගු කරන්න
                    </button>
                    <button
                      type="submit"
                      disabled={enrolling}
                      style={{
                        flex: 2,
                        padding: '12px 18px',
                        borderRadius: '12px',
                        border: 'none',
                        background: '#25d366',
                        color: '#fff',
                        fontWeight: 800,
                        cursor: 'pointer',
                      }}
                    >
                      {enrolling ? 'ලියාපදිංචි වෙමින්...' : 'ලියාපදිංචිය තහවුරු කරන්න'}
                    </button>
                  </div>
                </form>
              ) : (
                <div style={{ textAlign: 'center', padding: '12px 0' }}>
                  <CheckCircle2 size={52} color="#25d366" style={{ margin: '0 auto 14px' }} />
                  <h3 style={{ margin: '0 0 8px 0', fontSize: '1.4rem' }}>
                    ඔබ සාර්ථකව ලියාපදිංචි විය!
                  </h3>
                  <p style={{ color: 'var(--text-muted)', fontSize: '0.92rem', lineHeight: 1.6, marginBottom: '20px' }}>
                    {enrollSuccess.autoSent
                      ? 'ඔබගේ WhatsApp අංකය වෙත ස්වයංක්‍රීයව තහවුරු කිරීමේ පණිවිඩය සහ සබැඳිය යොමු කරන ලදී.'
                      : 'වැඩසටහන ආරම්භ වන විට ඔබගේ WhatsApp අංකයට සබැඳිය ලැබෙනු ඇත. දැන්ම ඔබගේ WhatsApp වෙත සබැඳිය සුරැකීමට පහත බොත්තම ඔබන්න:'}
                  </p>

                  <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                    <button
                      onClick={handleSendSelfConfirmationWhatsApp}
                      style={{
                        background: '#25d366',
                        color: '#fff',
                        border: 'none',
                        padding: '13px 20px',
                        borderRadius: '12px',
                        fontWeight: 800,
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: '8px',
                      }}
                    >
                      <MessageCircle size={18} /> WhatsApp වෙත සබැඳිය දැන්ම ලබාගන්න
                    </button>
                    <button
                      onClick={() => setEnrollModalProgram(null)}
                      style={{
                        background: 'var(--bg-main)',
                        color: 'var(--text-main)',
                        border: '1px solid var(--glass-border)',
                        padding: '11px',
                        borderRadius: '12px',
                        fontWeight: 600,
                        cursor: 'pointer',
                      }}
                    >
                      හරි (Close)
                    </button>
                  </div>
                </div>
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
