import { useState, useEffect, useRef } from 'react';
import { Radio, Eye, X, FileText, Clock, Download, Volume2, VolumeX, Maximize, Minimize, BellRing, CheckCircle2 } from 'lucide-react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { supabase } from '../utils/supabase';
import { enrollInProgram, generateAnonymousName } from '../utils/sakachchaService';
import YouTube from 'react-youtube';


export default function Live() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const isWebView = searchParams.get('webview') === 'true';
  const [showUI, setShowUI] = useState(!isWebView);


  // ─── Data from Supabase ───
  const [isLive, setIsLive] = useState(false);
  const [liveVideoId, setLiveVideoId] = useState('');
  const [nextScheduledTime, setNextScheduledTime] = useState('');
  const [nextTitle, setNextTitle] = useState('');
  const [sermonTitle, setSermonTitle] = useState('');
  const [speakerName, setSpeakerName] = useState('');
  const [pdfUrl, setPdfUrl] = useState('');
  const [timeRemaining, setTimeRemaining] = useState('');
  const [isScheduledTimeReached, setIsScheduledTimeReached] = useState(false);
  const [joined, setJoined] = useState(isWebView);
  const [isMuted, setIsMuted] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);

  // Future Enrollment state on countdown screen
  const [enrollPhone, setEnrollPhone] = useState('');
  const [enrollingLive, setEnrollingLive] = useState(false);
  const [enrolledSuccess, setEnrolledSuccess] = useState(false);

  // ─── Watch-Party sync state ───
  const playerRef = useRef(null);
  const [playbackState, setPlaybackState] = useState('paused');
  const [currentVideoTime, setCurrentVideoTime] = useState(0);
  const [lastSyncTime, setLastSyncTime] = useState(null);
  const [startSeconds, setStartSeconds] = useState(0);

  // Fullscreen state listener
  useEffect(() => {
    const handleFullscreenChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', handleFullscreenChange);
    return () => document.removeEventListener('fullscreenchange', handleFullscreenChange);
  }, []);

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen().catch(() => {});
    } else {
      if (document.exitFullscreen) {
        document.exitFullscreen().catch(() => {});
      }
    }
  };

  const toggleMute = () => {
    if (!playerRef.current) return;
    try {
      if (isMuted) {
        playerRef.current.unMute();
        setIsMuted(false);
      } else {
        playerRef.current.mute();
        setIsMuted(true);
      }
    } catch (err) {
      console.warn('Mute toggle error:', err);
    }
  };

  const handleJoin = () => {
    setJoined(true);
    if (playerRef.current) {
      try {
        playerRef.current.unMute();
        setIsMuted(false);
        const elapsed = (playbackState === 'playing' && lastSyncTime)
          ? Math.floor((Date.now() - new Date(lastSyncTime).getTime()) / 1000)
          : 0;
        const targetTime = currentVideoTime + elapsed;
        playerRef.current.seekTo(targetTime, true);
        if (playbackState === 'playing') {
          playerRef.current.playVideo();
        } else {
          playerRef.current.pauseVideo();
        }
      } catch (err) {
        console.warn('Join player trigger error:', err);
      }
    }
  };

  // ─── Real-time live viewer count via Supabase Presence ───
  const [viewerCount, setViewerCount] = useState(1);

  useEffect(() => {
    const visitorKey = Math.random().toString(36).substring(2, 10);
    const presenceChannel = supabase.channel('live_broadcast_presence', {
      config: {
        presence: { key: visitorKey },
      },
    });

    presenceChannel
      .on('presence', { event: 'sync' }, () => {
        const state = presenceChannel.presenceState();
        let total = 0;
        for (const key in state) {
          total += state[key]?.length || 1;
        }
        setViewerCount(Math.max(1, total));
      })
      .subscribe(async (status) => {
        if (status === 'SUBSCRIBED') {
          await presenceChannel.track({
            online_at: new Date().toISOString(),
          });
        }
      });

    return () => {
      supabase.removeChannel(presenceChannel);
    };
  }, []);

  // ─── Load initial data + realtime subscription ───
  useEffect(() => {
    const applyData = (d) => {
      if (!d) return;
      setIsLive(!!d.is_live);
      setLiveVideoId(d.video_id || '');
      setNextScheduledTime(d.next_scheduled_time || '');
      setNextTitle(d.next_title || '');
      setSermonTitle(d.sermon_title || '');
      setSpeakerName(d.speaker_name || '');
      setPdfUrl(d.pdf_url || '');
      setPlaybackState(d.playback_state || 'paused');
      setCurrentVideoTime(d.current_video_time || 0);
      setLastSyncTime(d.last_sync_time || null);
    };

    supabase
      .from('live_broadcast')
      .select('is_live, video_id, next_scheduled_time, next_title, sermon_title, speaker_name, pdf_url, playback_state, current_video_time, last_sync_time')
      .eq('id', 1)
      .single()
      .then(({ data, error }) => {
        if (error) { console.error('Failed to load live broadcast data:', error); return; }
        applyData(data);
      });

    // 1. Direct WebSocket Broadcast listener for instant sub-50ms playback sync
    const broadcastChannel = supabase.channel('live_stream_sync_room', {
      config: { broadcast: { self: false } },
    });

    broadcastChannel
      .on('broadcast', { event: 'player_sync' }, ({ payload }) => {
        if (!payload) return;
        setPlaybackState(payload.playback_state);
        setCurrentVideoTime(payload.current_video_time);
        setLastSyncTime(payload.last_sync_time);

        if (playerRef.current) {
          try {
            if (payload.playback_state === 'paused') {
              playerRef.current.pauseVideo();
              playerRef.current.seekTo(payload.current_video_time, true);
            } else if (payload.playback_state === 'playing') {
              const elapsed = payload.last_sync_time
                ? Math.floor((Date.now() - new Date(payload.last_sync_time).getTime()) / 1000)
                : 0;
              const targetTime = payload.current_video_time + elapsed;
              playerRef.current.seekTo(targetTime, true);
              playerRef.current.playVideo();
            }
          } catch (err) {
            console.warn('Realtime player_sync trigger error:', err);
          }
        }
      })
      .subscribe();

    // 2. Postgres database update listener as secondary fallback
    const subscription = supabase
      .channel('live_viewer_sync')
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'live_broadcast', filter: 'id=eq.1' }, (payload) => {
        applyData(payload.new);
      })
      .subscribe((status) => {
        if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
          console.error(`Live broadcast realtime subscription error: ${status}`);
        }
      });

    return () => {
      supabase.removeChannel(broadcastChannel);
      supabase.removeChannel(subscription);
    };
  }, []);

  // ─── Calculate sync start time when joining ───
  useEffect(() => {
    if (isLive && playbackState === 'playing' && lastSyncTime) {
      const elapsed = Math.floor((Date.now() - new Date(lastSyncTime).getTime()) / 1000);
      setStartSeconds(currentVideoTime + elapsed);
    } else {
      setStartSeconds(currentVideoTime);
    }
  }, [isLive, playbackState, currentVideoTime, lastSyncTime]);

  // ─── Realtime watch-party sync for running player ───
  useEffect(() => {
    if (!playerRef.current) return;

    if (playbackState === 'paused') {
      playerRef.current.pauseVideo();
      playerRef.current.seekTo(currentVideoTime, true);
    } else if (playbackState === 'playing') {
      const elapsed = lastSyncTime
        ? Math.floor((Date.now() - new Date(lastSyncTime).getTime()) / 1000)
        : 0;
      const targetTime = currentVideoTime + elapsed;
      const actualTime = playerRef.current.getCurrentTime();

      if (Math.abs(actualTime - targetTime) > 3) {
        playerRef.current.seekTo(targetTime, true);
      }
      playerRef.current.playVideo();
    }
  }, [playbackState, currentVideoTime, lastSyncTime]);

  // ─── Periodic drift catch-up for running stream ───
  useEffect(() => {
    if (!isLive || playbackState !== 'playing' || !playerRef.current) return;

    const interval = setInterval(() => {
      if (!playerRef.current || typeof playerRef.current.getCurrentTime !== 'function') return;
      try {
        const elapsed = lastSyncTime
          ? Math.floor((Date.now() - new Date(lastSyncTime).getTime()) / 1000)
          : 0;
        const targetTime = currentVideoTime + elapsed;
        const actualTime = playerRef.current.getCurrentTime();

        // If viewer drifts behind by more than 3.5 seconds, resync smoothly
        if (Math.abs(actualTime - targetTime) > 3.5) {
          playerRef.current.seekTo(targetTime, true);
          playerRef.current.playVideo();
        }
      } catch (err) {
        // Player state transition, safe to ignore
      }
    }, 6000);

    return () => clearInterval(interval);
  }, [isLive, playbackState, currentVideoTime, lastSyncTime]);

  // ─── Countdown timer & Auto Time-Based Live Trigger ───
  useEffect(() => {
    if (!nextScheduledTime) {
      setIsScheduledTimeReached(false);
      return;
    }

    const update = () => {
      const distance = new Date(nextScheduledTime).getTime() - Date.now();
      if (Number.isNaN(distance) || distance <= 0) {
        setIsScheduledTimeReached(true);
        setTimeRemaining('දැන් ආරම්භ වේ (LIVE)…');
        return;
      }
      setIsScheduledTimeReached(false);
      const d = Math.floor(distance / 86400000);
      const h = Math.floor((distance % 86400000) / 3600000);
      const m = Math.floor((distance % 3600000) / 60000);
      const s = Math.floor((distance % 60000) / 1000);
      setTimeRemaining(`${d > 0 ? `${d}d ` : ''}${h}h ${m}m ${s}s`);
    };

    update();
    const interval = setInterval(update, 1000);
    return () => clearInterval(interval);
  }, [isLive, nextScheduledTime]);

  const effectivelyLive = Boolean(liveVideoId) && (isLive || isScheduledTimeReached);

  const handleLiveEnroll = async (e) => {
    e.preventDefault();
    if (!enrollPhone.trim()) return;
    setEnrollingLive(true);
    await enrollInProgram({
      program: {
        id: 'km-main-live-broadcast',
        type: 'youtube_deshana',
        title: nextTitle || sermonTitle || 'විශේෂ සජීවී ධර්ම දේශනාව',
        speaker_name: speakerName || 'ගෞරවනීය ස්වාමීන් වහන්සේ',
        scheduled_time: nextScheduledTime || new Date().toISOString(),
        youtube_video_id: liveVideoId,
      },
      nickname: generateAnonymousName(),
      whatsapp_number: enrollPhone.trim(),
      question: '',
    });
    setEnrollingLive(false);
    setEnrolledSuccess(true);
  };

  // ─── Cinematic UI auto-hide ───
  useEffect(() => {
    if (isWebView) {
      setShowUI(false);
      return;
    }
    
    let timeout;
    const reveal = () => {
      setShowUI(true);
      clearTimeout(timeout);
      timeout = setTimeout(() => setShowUI(false), 3000);
    };
    window.addEventListener('pointermove', reveal);
    window.addEventListener('pointerdown', reveal);
    timeout = setTimeout(() => setShowUI(false), 4000);
    return () => {
      window.removeEventListener('pointermove', reveal);
      window.removeEventListener('pointerdown', reveal);
      clearTimeout(timeout);
    };
  }, [isWebView]);

  // ─── Derived display values ───
  const displayTitle = sermonTitle || nextTitle || 'සජීවී ධර්ම දේශනාව';
  const displaySpeaker = speakerName || '';

  return (
    <div style={{
      width: '100vw', height: '100vh', background: '#000',
      position: 'fixed', top: 0, left: 0, zIndex: 9999,
      overflow: 'hidden', display: 'flex', flexDirection: 'column',
    }}>

      {/* ─── Immersive Video Layer ─── */}
      <div style={{ position: 'absolute', top: 0, left: 0, width: '100%', height: '100%', pointerEvents: effectivelyLive ? 'none' : 'auto' }}>
        {effectivelyLive ? (
          <YouTube
            videoId={liveVideoId.trim()}
            opts={{
              width: '100%',
              height: '100%',
              playerVars: {
                autoplay: 1,
                controls: 0,
                disablekb: 1,
                rel: 0,
                modestbranding: 1,
                playsinline: 1,
                origin: typeof window !== 'undefined' ? window.location.origin : undefined,
                start: Math.floor(startSeconds),
              },
            }}
            onReady={(e) => {
              playerRef.current = e.target;
              if (joined || isWebView) {
                try {
                  e.target.unMute();
                  setIsMuted(false);
                  const elapsed = (playbackState === 'playing' && lastSyncTime)
                    ? Math.floor((Date.now() - new Date(lastSyncTime).getTime()) / 1000)
                    : (isScheduledTimeReached && nextScheduledTime)
                    ? Math.max(0, Math.floor((Date.now() - new Date(nextScheduledTime).getTime()) / 1000))
                    : 0;
                  const targetTime = currentVideoTime + elapsed;
                  e.target.seekTo(targetTime, true);
                  e.target.playVideo();
                } catch (err) {
                  console.warn('Player onReady trigger notice:', err);
                }
              }
            }}
            style={{ width: '100%', height: '100%', border: 'none' }}
          />
        ) : (
          /* ─── Offline / Waiting Screen ─── */
          <div style={{
            width: '100%', height: '100%', display: 'flex', flexDirection: 'column',
            alignItems: 'center', justifyContent: 'center', color: '#fff',
            background: 'radial-gradient(ellipse at center, #1a0505 0%, #000 100%)',
            position: 'relative', zIndex: 25,
          }}>
            <Radio size={64} style={{ opacity: 0.15, marginBottom: '24px', color: '#8c1515' }} />
            <h2 style={{
              fontFamily: 'var(--font-sinhala)', fontSize: 'clamp(1.2rem, 3vw, 2rem)',
              fontWeight: 300, letterSpacing: '0.04em', color: 'rgba(255,255,255,0.6)',
              margin: '0 0 8px 0', textAlign: 'center',
            }}>
              මේ මොහොතේ සජීවී විකාශයක් නොමැත
            </h2>

            {(nextTitle || sermonTitle) && nextScheduledTime && (
              <motion.div
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                style={{
                  marginTop: '32px', display: 'flex', flexDirection: 'column',
                  alignItems: 'center', gap: '16px',
                  background: 'rgba(140,21,21,0.08)', padding: '32px 40px',
                  borderRadius: '24px', border: '1px solid rgba(140,21,21,0.2)',
                  backdropFilter: 'blur(10px)', textAlign: 'center',
                  maxWidth: '540px', width: '90vw',
                }}
              >
                <span style={{
                  fontFamily: 'var(--font-sinhala)', color: '#c0392b',
                  fontWeight: 600, letterSpacing: '0.1em',
                  textTransform: 'uppercase', fontSize: '0.85rem',
                }}>
                  මීළඟ සජීවී විකාශය
                </span>
                <h3 style={{
                  fontFamily: 'var(--font-serif)', fontSize: 'clamp(1.2rem, 2.5vw, 1.8rem)',
                  fontWeight: 600, margin: 0, color: '#fff', textShadow: '0 2px 10px rgba(0,0,0,0.5)',
                }}>
                  {nextTitle || sermonTitle}
                </h3>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginTop: '6px' }}>
                  <Clock size={20} color="rgba(255,255,255,0.5)" />
                  <span style={{
                    fontSize: 'clamp(1.2rem, 3vw, 1.6rem)', fontFamily: 'monospace',
                    fontWeight: 700, color: 'rgba(255,255,255,0.9)', letterSpacing: '2px',
                  }}>
                    {timeRemaining}
                  </span>
                </div>

                {/* Future Enrollment Box for Automatic WhatsApp Reminder */}
                <div style={{ width: '100%', marginTop: '14px', paddingTop: '18px', borderTop: '1px solid rgba(255,255,255,0.1)' }}>
                  {!enrolledSuccess ? (
                    <form onSubmit={handleLiveEnroll} style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                      <div style={{ fontSize: '0.85rem', color: 'rgba(255,255,255,0.8)', fontFamily: 'var(--font-sinhala)' }}>
                        දේශනාව ආරම්භ වන විටම ස්වයංක්‍රීයව WhatsApp පණිවිඩයක් ලබාගැනීමට ලියාපදිංචි වන්න:
                      </div>
                      <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                        <input
                          type="tel"
                          required
                          value={enrollPhone}
                          onChange={(e) => setEnrollPhone(e.target.value)}
                          placeholder="ඔබගේ WhatsApp අංකය (077XXXXXXX)"
                          style={{
                            flex: 1,
                            minWidth: '200px',
                            padding: '12px 16px',
                            borderRadius: '12px',
                            border: '1px solid rgba(255,255,255,0.2)',
                            background: 'rgba(0,0,0,0.45)',
                            color: '#fff',
                            fontSize: '0.95rem',
                            outline: 'none',
                          }}
                        />
                        <button
                          type="submit"
                          disabled={enrollingLive}
                          style={{
                            background: '#25d366',
                            color: '#fff',
                            border: 'none',
                            padding: '12px 20px',
                            borderRadius: '12px',
                            fontWeight: 800,
                            fontFamily: 'var(--font-sinhala)',
                            cursor: 'pointer',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '8px',
                          }}
                        >
                          <BellRing size={16} /> {enrollingLive ? 'සුරකිමින්...' : 'ලියාපදිංචි වන්න'}
                        </button>
                      </div>
                    </form>
                  ) : (
                    <div style={{ color: '#4ade80', fontWeight: 700, fontSize: '0.92rem', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px', fontFamily: 'var(--font-sinhala)' }}>
                      <CheckCircle2 size={18} /> ඔබ සාර්ථකව ලියාපදිංචි විය! නියමිත දිනයේදී ඔබගේ WhatsApp වෙත ස්වයංක්‍රීයව පණිවිඩය ලැබෙනු ඇත.
                    </div>
                  )}
                </div>
              </motion.div>
            )}
          </div>
        )}
      </div>

      {/* ─── Click-blocker overlay (prevents user interacting with YouTube player when live) ─── */}
      {effectivelyLive && (
        <div style={{ position: 'absolute', top: 0, left: 0, width: '100%', height: '100%', zIndex: 10 }} />
      )}

      {/* ─── Cinematic UI Overlay (auto-hides) ─── */}
      <AnimatePresence>
        {showUI && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
            style={{
              position: 'absolute', top: 0, left: 0, width: '100%', height: '100%',
              zIndex: 100, pointerEvents: 'none',
              display: 'flex', flexDirection: 'column', justifyContent: 'space-between',
            }}
          >
            {/* Top Bar */}
            <div style={{
              width: '100%', padding: 'clamp(16px, 4vh, 32px) 5%',
              background: 'linear-gradient(to bottom, rgba(10,0,0,0.92) 0%, rgba(5,0,0,0.5) 50%, transparent 100%)',
              display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start',
            }}>
              {/* Left: Exit + Title */}
              <div style={{ display: 'flex', gap: '24px', alignItems: 'center' }}>
                <button
                  onClick={() => navigate('/')}
                  title="Back to Home"
                  style={{
                    pointerEvents: 'auto',
                    background: 'rgba(140,21,21,0.15)',
                    border: '1px solid rgba(140,21,21,0.3)',
                    color: '#fff', width: '48px', height: '48px',
                    borderRadius: '50%', display: 'flex', justifyContent: 'center',
                    alignItems: 'center', cursor: 'pointer',
                    backdropFilter: 'blur(12px)', transition: 'all 0.3s',
                    flexShrink: 0,
                  }}
                  onMouseEnter={e => { e.currentTarget.style.background = '#8c1515'; e.currentTarget.style.transform = 'scale(1.08)'; }}
                  onMouseLeave={e => { e.currentTarget.style.background = 'rgba(140,21,21,0.15)'; e.currentTarget.style.transform = 'scale(1)'; }}
                >
                  <X size={22} />
                </button>

                <div>
                  <h1 style={{
                    color: '#fff', fontFamily: 'var(--font-serif)',
                    fontSize: 'clamp(1rem, 2.5vw, 1.6rem)', fontWeight: 700,
                    margin: '0 0 4px 0', textShadow: '0 4px 16px rgba(0,0,0,0.8)',
                  }}>
                    {displayTitle}
                  </h1>
                  {displaySpeaker && (
                    <p style={{
                      color: 'rgba(255,255,255,0.65)', fontFamily: 'var(--font-sinhala)',
                      fontSize: 'clamp(0.8rem, 1.5vw, 1rem)', margin: 0,
                      textShadow: '0 2px 8px rgba(0,0,0,0.8)', fontWeight: 300,
                    }}>
                      {displaySpeaker}
                    </p>
                  )}
                </div>
              </div>

              {/* Right: Actions, Live Badge & Viewer Count */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexShrink: 0 }}>
                {/* Audio Mute/Unmute Toggle Button */}
                <button
                  onClick={toggleMute}
                  title={isMuted ? "Unmute Audio" : "Mute Audio"}
                  style={{
                    pointerEvents: 'auto',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    width: '38px',
                    height: '38px',
                    borderRadius: '50%',
                    background: isMuted ? 'rgba(220, 38, 38, 0.25)' : 'rgba(255, 255, 255, 0.1)',
                    border: `1px solid ${isMuted ? 'rgba(220, 38, 38, 0.4)' : 'rgba(255, 255, 255, 0.15)'}`,
                    color: '#fff',
                    cursor: 'pointer',
                    backdropFilter: 'blur(10px)',
                    transition: 'all 0.2s',
                  }}
                  onMouseEnter={(e) => { e.currentTarget.style.background = isMuted ? 'rgba(220, 38, 38, 0.4)' : 'rgba(255, 255, 255, 0.2)'; }}
                  onMouseLeave={(e) => { e.currentTarget.style.background = isMuted ? 'rgba(220, 38, 38, 0.25)' : 'rgba(255, 255, 255, 0.1)'; }}
                >
                  {isMuted ? <VolumeX size={17} color="#ef4444" /> : <Volume2 size={17} />}
                </button>

                {/* Fullscreen Toggle Button */}
                <button
                  onClick={toggleFullscreen}
                  title={isFullscreen ? "Exit Fullscreen" : "Enter Fullscreen"}
                  style={{
                    pointerEvents: 'auto',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    width: '38px',
                    height: '38px',
                    borderRadius: '50%',
                    background: 'rgba(255, 255, 255, 0.1)',
                    border: '1px solid rgba(255, 255, 255, 0.15)',
                    color: '#fff',
                    cursor: 'pointer',
                    backdropFilter: 'blur(10px)',
                    transition: 'all 0.2s',
                  }}
                  onMouseEnter={(e) => { e.currentTarget.style.background = 'rgba(255, 255, 255, 0.2)'; }}
                  onMouseLeave={(e) => { e.currentTarget.style.background = 'rgba(255, 255, 255, 0.1)'; }}
                >
                  {isFullscreen ? <Minimize size={17} /> : <Maximize size={17} />}
                </button>

                {isLive && (
                  <>
                    <div style={{
                      display: 'flex', alignItems: 'center', gap: '6px',
                      color: 'rgba(255,255,255,0.75)', fontSize: '0.9rem',
                      textShadow: '0 2px 8px rgba(0,0,0,0.8)',
                    }}>
                      <Eye size={16} color="rgba(255,255,255,0.5)" />
                      <span>{viewerCount.toLocaleString()}</span>
                    </div>
                    <motion.div
                      animate={{ opacity: [1, 0.55, 1] }}
                      transition={{ duration: 2, ease: 'easeInOut', repeat: Infinity }}
                      style={{
                        display: 'flex', alignItems: 'center', gap: '6px',
                        background: '#8c1515', color: '#fff',
                        padding: '5px 14px', borderRadius: '20px',
                        fontWeight: 700, fontSize: '0.82rem', letterSpacing: '0.1em',
                        boxShadow: '0 4px 18px rgba(140,21,21,0.5)',
                      }}
                    >
                      <div style={{ width: '6px', height: '6px', background: '#fff', borderRadius: '50%' }} />
                      LIVE
                    </motion.div>
                  </>
                )}
              </div>
            </div>

            {/* Bottom Bar: PDF / Resource download — only shown if pdfUrl is configured */}
            {pdfUrl && (
              <div style={{
                width: '100%', padding: 'clamp(20px, 4vh, 40px) 5%',
                background: 'linear-gradient(to top, rgba(10,0,0,0.92) 0%, rgba(5,0,0,0.5) 50%, transparent 100%)',
                display: 'flex', justifyContent: 'center',
              }}>
                <div style={{
                  pointerEvents: 'auto',
                  background: 'rgba(15,3,3,0.6)',
                  border: '1px solid rgba(140,21,21,0.25)',
                  padding: '14px 22px', borderRadius: '14px',
                  display: 'flex', alignItems: 'center', gap: '24px',
                  backdropFilter: 'blur(20px)',
                  boxShadow: '0 8px 32px rgba(0,0,0,0.4)',
                }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px', color: 'rgba(255,255,255,0.9)' }}>
                    <FileText size={20} color="#c0392b" />
                    <span style={{ fontFamily: 'var(--font-sinhala)', fontSize: '0.95rem', fontWeight: 500 }}>
                      අද දින දේශනාවට අදාළ සූත්‍රය
                    </span>
                  </div>
                  <a
                    href={pdfUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    style={{
                      background: '#8c1515', color: '#fff', textDecoration: 'none',
                      padding: '9px 20px', borderRadius: '9px',
                      fontFamily: 'var(--font-sinhala)', fontSize: '0.9rem', fontWeight: 600,
                      display: 'flex', alignItems: 'center', gap: '8px',
                      transition: 'all 0.25s',
                    }}
                    onMouseEnter={e => { e.currentTarget.style.background = '#a01818'; e.currentTarget.style.transform = 'translateY(-2px)'; }}
                    onMouseLeave={e => { e.currentTarget.style.background = '#8c1515'; e.currentTarget.style.transform = 'translateY(0)'; }}
                  >
                    <Download size={16} />
                    බාගත කරන්න (PDF)
                  </a>
                </div>
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      {/* ─── Join Gate Overlay (shown when live, before user confirms) ─── */}
      <AnimatePresence>
        {effectivelyLive && !joined && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            style={{
              position: 'fixed', top: 0, left: 0, width: '100%', height: '100%',
              display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
              background: 'radial-gradient(ellipse at center, #1a0505 0%, #000 100%)',
              zIndex: 99999, pointerEvents: 'auto', padding: '24px', boxSizing: 'border-box',
            }}
          >
            {/* Pulse ring */}
            <motion.div
              animate={{ scale: [1, 1.3, 1], opacity: [0.4, 0, 0.4] }}
              transition={{ duration: 2.5, repeat: Infinity }}
              style={{
                position: 'absolute', width: '180px', height: '180px', borderRadius: '50%',
                border: '2px solid rgba(140,21,21,0.5)',
              }}
            />

            <Radio size={52} color="#8c1515" style={{ marginBottom: '24px', position: 'relative' }} />
            <h3 style={{
              color: '#fff', fontFamily: 'var(--font-sinhala)',
              fontSize: 'clamp(1.2rem, 4vw, 2rem)',
              marginBottom: '8px', textAlign: 'center', position: 'relative',
            }}>
              සජීවී විකාශය ආරම්භ වී ඇත
            </h3>
            {displayTitle && (
              <p style={{
                color: 'rgba(255,255,255,0.5)', fontFamily: 'var(--font-sinhala)',
                fontSize: 'clamp(0.85rem, 2vw, 1.1rem)', marginBottom: '40px',
                textAlign: 'center', maxWidth: '500px', position: 'relative',
              }}>
                {displayTitle}
              </p>
            )}
            <button
              onClick={handleJoin}
              style={{
                background: '#8c1515', color: '#fff', border: 'none',
                padding: 'clamp(14px, 3vw, 20px) clamp(28px, 5vw, 48px)',
                borderRadius: '40px', fontSize: 'clamp(1rem, 3vw, 1.4rem)',
                fontWeight: 700, fontFamily: 'var(--font-sinhala)', cursor: 'pointer',
                display: 'flex', alignItems: 'center', gap: '12px',
                boxShadow: '0 8px 30px rgba(140,21,21,0.45)',
                transition: 'all 0.3s', position: 'relative',
              }}
              onMouseEnter={e => { e.currentTarget.style.transform = 'scale(1.05)'; e.currentTarget.style.background = '#a01818'; }}
              onMouseLeave={e => { e.currentTarget.style.transform = 'scale(1)'; e.currentTarget.style.background = '#8c1515'; }}
            >
              <Eye size={26} /> නැරඹීම සඳහා පිවිසෙන්න
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
