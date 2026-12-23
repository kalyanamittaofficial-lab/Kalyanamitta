import { useState, useEffect, useRef } from 'react';
import { Menu, X, Sun, Moon, Radio, LogOut, User } from 'lucide-react';
import { Link, useLocation } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { supabase } from '../utils/supabase';

// --- Premium Elite Nav Data ---
const allNavItems = [
  { name: 'මුල් පිටුව', path: '/' },
  { name: 'ඔබ කවුද?', path: '/lifecycle' },
  { name: 'ධර්ම මාර්ගය', path: '/path' },
  { name: 'කල්‍යාණ මිත්‍රත්වය', path: '/community' },
  { 
    name: 'දහම් පියස', 
    isMegaMenu: true,
    columns: [
      {
        title: 'දිවියට දහම',
        items: [
          { name: 'දහම සහ ජීවිතය', path: '/life' },
          { name: 'ගිහි දිවියේ විනය', path: '/layman', isPlaceholder: true },
          { name: 'සිතේ සුවය', path: '/wellness', isPlaceholder: true }
        ]
      },
      {
        title: 'දේශනා හා භාවනා',
        items: [
          { name: 'වැඩසටහන් හා දිනදසුන', path: '/notices' },
          { name: 'දහම් දේශනා', path: '/sermons' },
          { name: 'භාවනා මඟපෙන්වීම්', path: '/meditation' },
          { name: 'දහම් සාකච්ඡා', path: '/discussions', isPlaceholder: true }
        ]
      },
      {
        title: 'දහම් අධ්‍යයනය',
        items: [
          { name: 'බුදු සසුනේ ඉතිහාසය', path: '/history' },
          { name: 'පාලි භාෂාව', path: '/pali', isPlaceholder: true },
          { name: 'සූත්‍ර අධ්‍යයනය', path: '/sutta', isPlaceholder: true }
        ]
      }
    ]
  },
  { 
    name: 'සම්පත්', 
    isMegaMenu: true,
    columns: [
      {
        title: 'ඩිජිටල් පුස්තකාලය',
        items: [
          { name: 'කල්‍යාණමිත්ත පුස්තකාලය', path: '/words', disabled: true },
          { name: 'PDF ග්‍රන්ථ', path: '/pdf-books', isPlaceholder: true },
          { name: 'මාසික සඟරා', path: '/magazines', isPlaceholder: true }
        ]
      },
      {
        title: 'පුණ්‍යකර්ම',
        items: [
          { name: 'ධර්ම දාන', path: '/dharmadhana' },
          { name: 'විහාරස්ථාන සංවර්ධන', path: '/temple-dev', isPlaceholder: true }
        ]
      },
      {
        title: 'වෙනත් සේවා',
        items: [
          { name: 'ළමා වැඩසටහන්', path: '/kids', isPlaceholder: true },
          { name: 'සමාජ සත්කාර', path: '/social', isPlaceholder: true }
        ]
      }
    ]
  },
  { name: 'ශාසනය සුරකිමු', path: '/sasanaya' }
];

export default function Header() {
  const location = useLocation();
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [isScrolled, setIsScrolled] = useState(false);
  const [session, setSession] = useState(null);
  const [theme, setTheme] = useState(() => localStorage.getItem('theme') || 'light');
  const [isLiveGlobal, setIsLiveGlobal] = useState(false);
  
  // Mega menu state
  const [activeMegaMenu, setActiveMegaMenu] = useState(null);
  const headerRef = useRef(null);
  const timeoutRef = useRef(null);

  // Initialize theme and Auth (Runs ONLY ONCE)
  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      setSession(session);
    });

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      setSession(session);
    });

    // Fetch Live status globally for the header button
    supabase.from('live_broadcast').select('is_live').eq('id', 1).single().then(({ data, error }) => {
      if (error) {
        console.error('Failed to load live broadcast status:', error);
        return;
      }
      if (data) setIsLiveGlobal(Boolean(data.is_live));
    });

    const liveSub = supabase
      .channel('header_live_status')
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'live_broadcast', filter: 'id=eq.1' }, payload => {
        if (payload.new?.id === 1) setIsLiveGlobal(Boolean(payload.new.is_live));
      })
      .subscribe(status => {
        if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
          console.error(`Header live status subscription failed: ${status}`);
        }
      });

    return () => {
      subscription.unsubscribe();
      supabase.removeChannel(liveSub);
      if (timeoutRef.current) clearTimeout(timeoutRef.current);
    };
  }, []);

  // Handle Scroll and Click Outside (Optimized to prevent heavy re-renders)
  useEffect(() => {
    let ticking = false;

    const handleScroll = () => {
      if (!ticking) {
        window.requestAnimationFrame(() => {
          setIsScrolled(window.scrollY > 20);
          setActiveMegaMenu(null); // Close menu on scroll
          ticking = false;
        });
        ticking = true;
      }
    };

    const handleClickOutside = (e) => {
      if (headerRef.current && !headerRef.current.contains(e.target)) {
        setActiveMegaMenu(null);
      }
    };

    window.addEventListener('scroll', handleScroll, { passive: true });
    document.addEventListener('mousedown', handleClickOutside);

    return () => {
      window.removeEventListener('scroll', handleScroll);
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, []); // Empty dependency array! We don't want to re-attach listeners on every hover.

  
  const toggleTheme = () => {
    const newTheme = theme === 'light' ? 'dark' : 'light';
    setTheme(newTheme);
    document.documentElement.setAttribute('data-theme', newTheme);
    localStorage.setItem('theme', newTheme);
  };

  const handleMouseEnter = (item) => {
    if (timeoutRef.current) clearTimeout(timeoutRef.current);
    if (item.isMegaMenu) {
      setActiveMegaMenu(item);
    } else {
      // Grace period: don't instantly close if the user accidentally swipes across a normal link 
      // while trying to move their mouse down into the Mega Menu.
      timeoutRef.current = setTimeout(() => {
        setActiveMegaMenu(null);
      }, 300);
    }
  };

  const handleMouseLeave = () => {
    if (timeoutRef.current) clearTimeout(timeoutRef.current);
    timeoutRef.current = setTimeout(() => {
      setActiveMegaMenu(null);
    }, 300); // 300ms delay for smooth UX when leaving the header
  };

  const isDark = theme === 'dark';
  const bgColor = isDark ? 'rgba(25, 25, 25, 0.98)' : 'rgba(255, 255, 255, 0.98)';
  const solidBg = isDark ? '#191919' : '#ffffff';
  const textColor = isDark ? '#ffffff' : '#0a0a0a';
  const textMuted = isDark ? '#8a8a8a' : '#666666';
  const borderColor = isDark ? 'rgba(255,255,255,0.1)' : 'rgba(0,0,0,0.06)';
  
  const isAnyMegaMenuOpen = activeMegaMenu !== null;

  return (
    <>
      <style>{`
        .premium-header-wrapper {
          position: fixed;
          top: 0;
          left: 0;
          width: 100%;
          z-index: 1000;
          background: ${isAnyMegaMenuOpen ? solidBg : (isScrolled ? bgColor : 'transparent')};
          /* Removed heavy backdrop-filter blur for immense performance boost while scrolling */
          border-bottom: 1px solid ${isScrolled || isAnyMegaMenuOpen ? borderColor : 'transparent'};
          transition: background-color 0.2s ease, border-color 0.2s ease;
        }

        .premium-header-container {
          display: flex;
          justify-content: space-between;
          align-items: center;
          padding: 0 clamp(16px, 3vw, 5%);
          height: 85px;
          max-width: 1920px;
          margin: 0 auto;
          gap: 20px;
        }

        .premium-desktop-nav {
          display: none;
          height: 100%;
          align-items: center;
          gap: clamp(12px, 1.5vw, 28px);
        }

        @media (min-width: 1200px) {
          .premium-desktop-nav {
            display: flex;
          }
          .premium-mobile-toggle {
            display: none !important;
          }
        }

        .premium-mobile-toggle {
          display: flex;
          background: transparent;
          border: none;
          color: ${textColor};
          cursor: pointer;
          padding: 10px;
        }

        .premium-nav-item {
          position: relative;
          height: 100%;
          display: flex;
          align-items: center;
          font-family: var(--font-sinhala);
          font-size: clamp(0.9rem, 1.1vw, 1.05rem);
          font-weight: 500;
          color: ${textColor};
          text-decoration: none;
          cursor: pointer;
          transition: color 0.2s ease;
          letter-spacing: -0.01em;
          white-space: nowrap;
        }

        .premium-nav-item:hover, .premium-nav-item.active {
          color: var(--primary);
        }

        .premium-nav-indicator {
          position: absolute;
          bottom: 0;
          left: 0;
          width: 100%;
          height: 3px;
          background-color: var(--primary);
          border-top-left-radius: 3px;
          border-top-right-radius: 3px;
        }

        .premium-mega-menu {
          position: absolute;
          top: 100%;
          left: 0;
          width: 100%;
          background: ${solidBg};
          border-bottom: 1px solid ${borderColor};
          box-shadow: 0 40px 80px rgba(0,0,0,0.06);
          padding: 60px 5% 80px 5%;
          overflow: hidden;
          z-index: 999;
        }

        .mega-menu-backdrop {
          position: fixed;
          top: 85px;
          left: 0;
          width: 100%;
          height: calc(100vh - 85px);
          background: rgba(0,0,0,0.4);
          /* Removed backdrop filter blur here as well for performance */
          z-index: 998;
        }
      `}</style>

      <div 
        className="premium-header-wrapper" 
        ref={headerRef}
        onMouseLeave={handleMouseLeave}
      >
        <div className="premium-header-container">
          
          {/* Elite Logo */}
          <Link to="/" style={{ display: 'flex', alignItems: 'center', gap: '14px', textDecoration: 'none' }} onClick={() => setActiveMegaMenu(null)}>
            <img src="/kalyanamitta-logo.png" alt="Logo" style={{ height: '48px', width: 'auto' }} />
            <div style={{ display: 'flex', flexDirection: 'column' }}>
              <div style={{ fontSize: '1.45rem', fontWeight: '800', color: textColor, letterSpacing: '-0.02em', fontFamily: 'var(--font-serif)', lineHeight: 1.1 }}>
                Kalyanamitta
              </div>
              <div style={{ fontSize: '0.9rem', color: textMuted, letterSpacing: '0.04em', fontFamily: 'var(--font-sinhala)', fontWeight: 500, opacity: 0.8 }}>
                කල්‍යාණමිත්ත
              </div>
            </div>
          </Link>

          {/* Premium Desktop Navigation */}
          <nav className="premium-desktop-nav">
            {allNavItems.map(item => {
              const isMegaOpen = activeMegaMenu?.name === item.name;
              const isActiveRoute = !item.isMegaMenu && location.pathname === item.path;
              const isActive = isMegaOpen || isActiveRoute;

              return (
                <div 
                  key={item.name} 
                  style={{ height: '100%' }}
                  onMouseEnter={() => handleMouseEnter(item)}
                >
                  {item.isMegaMenu ? (
                    <div className={`premium-nav-item ${isActive ? 'active' : ''}`}>
                      {item.name}
                      {isActive && (
                        <motion.div layoutId="premiumNavIndicator" className="premium-nav-indicator" />
                      )}
                    </div>
                  ) : (
                    <Link 
                      to={item.path} 
                      className={`premium-nav-item ${isActive ? 'active' : ''}`}
                      onClick={() => setActiveMegaMenu(null)}
                    >
                      {item.name}
                      {isActive && (
                        <motion.div layoutId="premiumNavIndicator" className="premium-nav-indicator" />
                      )}
                    </Link>
                  )}
                </div>
              );
            })}
          </nav>

          {/* Premium Actions */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 'clamp(10px, 2vw, 28px)' }}>
            
            {/* Live Broadcast Indicator */}
            <a href="/live" target="_blank" rel="noopener noreferrer" style={{ textDecoration: 'none' }}>
              <motion.div 
                animate={isLiveGlobal ? { opacity: [1, 0.6, 1] } : { opacity: 1 }}
                transition={isLiveGlobal ? { duration: 1.5, repeat: Infinity } : {}}
                style={{ 
                  display: 'flex', alignItems: 'center', gap: '6px', 
                  background: isLiveGlobal ? 'rgba(220, 38, 38, 0.1)' : 'rgba(128, 128, 128, 0.1)', 
                  color: isLiveGlobal ? '#dc2626' : textMuted, 
                  padding: '4px 12px', borderRadius: '16px', 
                  fontWeight: '700', fontSize: '0.85rem', 
                  border: `1px solid ${isLiveGlobal ? 'rgba(220, 38, 38, 0.3)' : borderColor}` 
                }}
              >
                <div style={{ width: '8px', height: '8px', background: isLiveGlobal ? '#dc2626' : textMuted, borderRadius: '50%' }}></div>
                LIVE
              </motion.div>
            </a>

            {/* Kalyanamitta Lab Pill - temporarily hidden
            <Link
              to="/lab"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                padding: '4px 12px',
                borderRadius: '16px',
                textDecoration: 'none',
                background: isDark ? 'rgba(140, 21, 21, 0.2)' : 'rgba(140, 21, 21, 0.08)',
                color: isDark ? '#ff8a8a' : 'var(--primary)',
                border: isDark ? '1px solid rgba(140, 21, 21, 0.4)' : '1px solid rgba(140, 21, 21, 0.2)',
                fontSize: '0.82rem',
                fontWeight: 700,
                letterSpacing: '0.02em',
                transition: 'all 0.2s ease'
              }}
              onMouseEnter={(e) => {
                e.currentTarget.style.transform = 'translateY(-1px)';
                e.currentTarget.style.background = isDark ? 'rgba(140, 21, 21, 0.35)' : 'rgba(140, 21, 21, 0.15)';
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.transform = 'translateY(0)';
                e.currentTarget.style.background = isDark ? 'rgba(140, 21, 21, 0.2)' : 'rgba(140, 21, 21, 0.08)';
              }}
              title="Kalyanamitta Academic Dhamma Research Lab"
            >
              <FlaskConical size={14} />
              <span>Lab</span>
            </Link>
            */}

            <button onClick={toggleTheme} style={{ background: 'none', border: 'none', color: textColor, cursor: 'pointer', opacity: 0.7, padding: 0, display: 'flex', transition: 'opacity 0.2s' }} onMouseEnter={e => e.currentTarget.style.opacity = 1} onMouseLeave={e => e.currentTarget.style.opacity = 0.7}>
              {isDark ? <Sun size={22} /> : <Moon size={22} />}
            </button>

            {/* Desktop Auth */}
            {session ? (
              <div className="premium-desktop-nav" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Link
                  to="/dashboard"
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '8px',
                    textDecoration: 'none',
                    color: textColor,
                    padding: '5px 12px',
                    borderRadius: '20px',
                    backgroundColor: isDark ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.04)',
                    border: `1px solid ${borderColor}`,
                    fontFamily: 'var(--font-sinhala)',
                    fontSize: '0.9rem',
                    fontWeight: 500,
                    transition: 'all 0.2s ease'
                  }}
                  onMouseEnter={(e) => {
                    e.currentTarget.style.backgroundColor = isDark ? 'rgba(255,255,255,0.1)' : 'rgba(0,0,0,0.08)';
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.backgroundColor = isDark ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.04)';
                  }}
                  title="ඔබගේ ගිණුම (Dashboard)"
                >
                  {session.user?.user_metadata?.avatar_url || session.user?.user_metadata?.picture ? (
                    <img
                      src={session.user.user_metadata.avatar_url || session.user.user_metadata.picture}
                      alt="Avatar"
                      referrerPolicy="no-referrer"
                      style={{ width: '24px', height: '24px', borderRadius: '50%', objectFit: 'cover' }}
                    />
                  ) : (
                    <div style={{
                      width: '24px', height: '24px', borderRadius: '50%',
                      background: 'var(--primary)', color: '#fff',
                      display: 'flex', alignItems: 'center', justifyContent: 'center',
                      fontSize: '0.75rem', fontWeight: 'bold'
                    }}>
                      {(session.user?.user_metadata?.full_name || session.user?.email || 'U')[0].toUpperCase()}
                    </div>
                  )}
                  <span style={{ maxWidth: '110px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {session.user?.user_metadata?.full_name?.split(' ')[0] || 'මගේ ගිණුම'}
                  </span>
                </Link>

                <button
                  onClick={async () => {
                    await supabase.auth.signOut();
                    setSession(null);
                  }}
                  title="ගිණුමෙන් ඉවත් වන්න (Sign Out)"
                  style={{
                    background: 'transparent',
                    border: 'none',
                    color: textMuted,
                    cursor: 'pointer',
                    padding: '6px',
                    display: 'flex',
                    alignItems: 'center',
                    borderRadius: '6px',
                    transition: 'color 0.2s ease'
                  }}
                  onMouseEnter={(e) => e.currentTarget.style.color = 'var(--primary)'}
                  onMouseLeave={(e) => e.currentTarget.style.color = textMuted}
                >
                  <LogOut size={18} />
                </button>
              </div>
            ) : (
              <div className="premium-desktop-nav" style={{ display: 'flex', alignItems: 'center' }}>
                <Link
                  to="/login"
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '6px',
                    textDecoration: 'none',
                    color: '#ffffff',
                    backgroundColor: 'var(--primary)',
                    padding: '7px 18px',
                    borderRadius: '20px',
                    fontFamily: 'var(--font-sinhala)',
                    fontSize: '0.9rem',
                    fontWeight: 600,
                    boxShadow: '0 2px 8px rgba(140, 21, 21, 0.2)',
                    transition: 'all 0.2s ease'
                  }}
                  onMouseEnter={(e) => {
                    e.currentTarget.style.backgroundColor = 'var(--primary-hover)';
                    e.currentTarget.style.transform = 'translateY(-1px)';
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.backgroundColor = 'var(--primary)';
                    e.currentTarget.style.transform = 'translateY(0)';
                  }}
                >
                  <span>පිවිසෙන්න</span>
                </Link>
              </div>
            )}

            <button 
              className="premium-mobile-toggle"
              onClick={() => setIsMenuOpen(!isMenuOpen)}
            >
              {isMenuOpen ? <X size={30} strokeWidth={1.5} /> : <Menu size={30} strokeWidth={1.5} />}
            </button>
          </div>
        </div>

        {/* --- Flawless Mega Menu --- */}
        <AnimatePresence>
          {activeMegaMenu && (
            <motion.div
              initial={{ opacity: 0, y: -15 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -15 }}
              transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
              className="premium-mega-menu"
              onMouseEnter={() => handleMouseEnter(activeMegaMenu)}
              onMouseLeave={handleMouseLeave}
            >
              <div style={{ maxWidth: '1400px', margin: '0 auto' }}>
                {/* Title Area */}
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: `1px solid ${borderColor}`, paddingBottom: '32px', marginBottom: '48px' }}>
                  <div style={{ fontSize: '2rem', fontFamily: 'var(--font-sinhala)', color: textColor, fontWeight: 700, letterSpacing: '-0.01em' }}>
                    {activeMegaMenu.name}
                  </div>
                  <button onClick={() => setActiveMegaMenu(null)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: textMuted, transition: 'color 0.2s' }} onMouseEnter={e => e.currentTarget.style.color = textColor} onMouseLeave={e => e.currentTarget.style.color = textMuted}>
                    <X size={32} strokeWidth={1} />
                  </button>
                </div>

                {/* Columns */}
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '80px' }}>
                  {activeMegaMenu.columns.map((col, idx) => (
                    <div key={idx}>
                      <h3 style={{ 
                        fontSize: '1.2rem', 
                        fontFamily: 'var(--font-sinhala)', 
                        color: textColor,
                        fontWeight: 700,
                        marginBottom: '28px',
                        letterSpacing: '-0.01em'
                      }}>
                        {col.title}
                      </h3>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
                        {col.items.map((item, i) => (
                          item.disabled ? (
                            <div key={i} style={{ color: textMuted, fontSize: '1.05rem', fontFamily: 'var(--font-sinhala)', display: 'flex', justifyContent: 'space-between', opacity: 0.5, fontWeight: 400 }}>
                              {item.name}
                            </div>
                          ) : item.isPlaceholder ? (
                            <div 
                              key={i}
                              style={{
                                color: textMuted,
                                fontSize: '1.05rem',
                                fontFamily: 'var(--font-sinhala)',
                                fontWeight: 500,
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'space-between',
                                gap: '12px',
                                cursor: 'default',
                                opacity: 0.8,
                                userSelect: 'none'
                              }}
                            >
                              <span>{item.name}</span>
                              <span 
                                style={{
                                  fontSize: '0.72rem',
                                  fontWeight: '700',
                                  padding: '2px 8px',
                                  borderRadius: '10px',
                                  background: isDark ? 'rgba(212, 175, 55, 0.15)' : 'rgba(140, 21, 21, 0.08)',
                                  color: isDark ? '#d4af37' : 'var(--primary)',
                                  border: isDark ? '1px solid rgba(212, 175, 55, 0.3)' : '1px solid rgba(140, 21, 21, 0.2)',
                                  letterSpacing: '0.04em',
                                  textTransform: 'uppercase',
                                  fontFamily: 'sans-serif',
                                  whiteSpace: 'nowrap'
                                }}
                              >
                                Coming Soon
                              </span>
                            </div>
                          ) : (
                            <Link 
                              key={i}
                              to={item.path}
                              onClick={() => setActiveMegaMenu(null)}
                              style={{
                                color: textColor,
                                textDecoration: 'none',
                                fontSize: '1.05rem',
                                fontFamily: 'var(--font-sinhala)',
                                fontWeight: 500,
                                transition: 'color 0.2s, transform 0.2s',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'space-between',
                                gap: '12px'
                              }}
                              onMouseEnter={(e) => { 
                                e.currentTarget.style.color = 'var(--primary)'; 
                                e.currentTarget.style.transform = 'translateX(4px)';
                              }}
                              onMouseLeave={(e) => { 
                                e.currentTarget.style.color = textColor; 
                                e.currentTarget.style.transform = 'translateX(0)';
                              }}
                            >
                              <span>{item.name}</span>
                            </Link>
                          )
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Backdrop overlay for mega menu */}
      <AnimatePresence>
        {isAnyMegaMenuOpen && (
          <motion.div 
            initial={{ opacity: 0 }} 
            animate={{ opacity: 1 }} 
            exit={{ opacity: 0 }} 
            transition={{ duration: 0.2 }}
            className="mega-menu-backdrop" 
          />
        )}
      </AnimatePresence>

      {/* Spacer */}
      <div style={{ height: '85px' }} />

      {/* Full-Screen Premium Mobile Overlay */}
      <AnimatePresence>
        {isMenuOpen && (
          <motion.div
            initial={{ opacity: 0, scale: 0.98 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.98 }}
            transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
            style={{
              position: 'fixed',
              top: '85px',
              left: 0,
              width: '100%',
              height: 'calc(100vh - 85px)',
              background: solidBg,
              zIndex: 999,
              padding: '40px 6%',
              overflowY: 'auto'
            }}
          >
            {/* Mobile Live Broadcast Item */}
            <div style={{ paddingBottom: '20px', borderBottom: `1px solid ${borderColor}` }}>
              <a
                href="/live"
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => setIsMenuOpen(false)}
                style={{
                  display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                  background: isLiveGlobal ? 'rgba(220, 38, 38, 0.12)' : 'rgba(255, 255, 255, 0.05)',
                  border: `1px solid ${isLiveGlobal ? 'rgba(220, 38, 38, 0.35)' : borderColor}`,
                  padding: '14px 20px', borderRadius: '14px', textDecoration: 'none',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                  <Radio size={20} color={isLiveGlobal ? '#dc2626' : textMuted} />
                  <span style={{ fontFamily: 'var(--font-sinhala)', fontSize: '1.15rem', fontWeight: 700, color: isLiveGlobal ? '#dc2626' : textColor }}>
                    {isLiveGlobal ? 'සජීවී විකාශය නරඹන්න' : 'සජීවී විකාශය'}
                  </span>
                </div>
                {isLiveGlobal && (
                  <span style={{ background: '#dc2626', color: '#fff', fontSize: '0.75rem', fontWeight: 800, padding: '4px 10px', borderRadius: '12px', letterSpacing: '0.05em' }}>
                    LIVE
                  </span>
                )}
              </a>
            </div>

            {allNavItems.map((item) => (
              <div key={item.name} style={{ borderBottom: `1px solid ${borderColor}`, padding: '24px 0' }}>
                {item.isMegaMenu ? (
                  <div>
                    <div style={{ fontSize: '1.4rem', fontWeight: 700, color: textColor, fontFamily: 'var(--font-sinhala)', marginBottom: '24px' }}>
                      {item.name}
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '32px' }}>
                      {item.columns.map((col, cIdx) => (
                        <div key={cIdx}>
                          <div style={{ fontSize: '1rem', color: textMuted, fontWeight: 700, marginBottom: '16px' }}>{col.title}</div>
                          <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                            {col.items.map((subItem, sIdx) => (
                              subItem.isPlaceholder ? (
                                <div 
                                  key={sIdx}
                                  style={{ 
                                    color: textMuted, 
                                    fontSize: '1.1rem', 
                                    fontFamily: 'var(--font-sinhala)', 
                                    fontWeight: 500,
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'space-between',
                                    gap: '12px',
                                    cursor: 'default',
                                    opacity: 0.8,
                                    userSelect: 'none'
                                  }}
                                >
                                  <span>{subItem.name}</span>
                                  <span 
                                    style={{
                                      fontSize: '0.68rem',
                                      fontWeight: '700',
                                      padding: '2px 8px',
                                      borderRadius: '10px',
                                      background: isDark ? 'rgba(212, 175, 55, 0.15)' : 'rgba(140, 21, 21, 0.08)',
                                      color: isDark ? '#d4af37' : 'var(--primary)',
                                      border: isDark ? '1px solid rgba(212, 175, 55, 0.3)' : '1px solid rgba(140, 21, 21, 0.2)',
                                      letterSpacing: '0.04em',
                                      textTransform: 'uppercase',
                                      fontFamily: 'sans-serif',
                                      whiteSpace: 'nowrap'
                                    }}
                                  >
                                    Coming Soon
                                  </span>
                                </div>
                              ) : (
                                <Link 
                                  key={sIdx} 
                                  to={subItem.path}
                                  onClick={() => setIsMenuOpen(false)}
                                  style={{ 
                                    color: textColor, 
                                    textDecoration: 'none', 
                                    fontSize: '1.1rem', 
                                    fontFamily: 'var(--font-sinhala)', 
                                    fontWeight: 500,
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'space-between',
                                    gap: '12px'
                                  }}
                                >
                                  <span>{subItem.name}</span>
                                </Link>
                              )
                            ))}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                ) : (
                  <Link 
                    to={item.path} 
                    onClick={() => setIsMenuOpen(false)} 
                    style={{ display: 'block', fontSize: '1.4rem', fontWeight: 700, color: textColor, textDecoration: 'none', fontFamily: 'var(--font-sinhala)' }}
                  >
                    {item.name}
                  </Link>
                )}
              </div>
            ))}
            
            {/* Mobile Lab Link - temporarily hidden
            <div style={{ padding: '16px 0 0 0' }}>
              <Link
                to="/lab"
                onClick={() => setIsMenuOpen(false)}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  padding: '12px 16px',
                  borderRadius: '12px',
                  textDecoration: 'none',
                  background: isDark ? 'rgba(140, 21, 21, 0.15)' : 'rgba(140, 21, 21, 0.06)',
                  border: isDark ? '1px solid rgba(140, 21, 21, 0.3)' : '1px solid rgba(140, 21, 21, 0.15)',
                  color: isDark ? '#ff8a8a' : 'var(--primary)'
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                  <FlaskConical size={18} />
                  <span style={{ fontWeight: 700, fontSize: '1rem', fontFamily: 'var(--font-sinhala)' }}>
                    Kalyanamitta Lab
                  </span>
                </div>
                <span
                  style={{
                    fontSize: '0.7rem',
                    fontWeight: 700,
                    textTransform: 'uppercase',
                    letterSpacing: '0.05em',
                    background: 'var(--primary)',
                    color: '#ffffff',
                    padding: '2px 8px',
                    borderRadius: '6px'
                  }}
                >
                  Research
                </span>
              </Link>
            </div>
            */}

            {/* Mobile Auth Link */}
            <div style={{ padding: '20px 0 24px 0', borderTop: `1px solid ${borderColor}`, marginTop: '16px' }}>
              {session ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                    {session.user?.user_metadata?.avatar_url || session.user?.user_metadata?.picture ? (
                      <img
                        src={session.user.user_metadata.avatar_url || session.user.user_metadata.picture}
                        alt="Avatar"
                        referrerPolicy="no-referrer"
                        style={{ width: '40px', height: '40px', borderRadius: '50%', objectFit: 'cover' }}
                      />
                    ) : (
                      <div style={{
                        width: '40px', height: '40px', borderRadius: '50%',
                        background: 'var(--primary)', color: '#fff',
                        display: 'flex', alignItems: 'center', justifyContent: 'center',
                        fontSize: '1.1rem', fontWeight: 'bold'
                      }}>
                        {(session.user?.user_metadata?.full_name || session.user?.email || 'U')[0].toUpperCase()}
                      </div>
                    )}
                    <div style={{ overflow: 'hidden' }}>
                      <div style={{ fontWeight: 600, color: textColor, fontFamily: 'var(--font-sinhala)', fontSize: '1rem', whiteSpace: 'nowrap', textOverflow: 'ellipsis', overflow: 'hidden' }}>
                        {session.user?.user_metadata?.full_name || session.user?.email}
                      </div>
                      <div style={{ fontSize: '0.8rem', color: textMuted, whiteSpace: 'nowrap', textOverflow: 'ellipsis', overflow: 'hidden' }}>
                        {session.user?.email}
                      </div>
                    </div>
                  </div>

                  <div style={{ display: 'flex', gap: '10px', marginTop: '6px' }}>
                    <Link
                      to="/dashboard"
                      onClick={() => setIsMenuOpen(false)}
                      style={{
                        flex: 1,
                        padding: '10px 16px',
                        background: 'var(--primary)',
                        color: '#fff',
                        borderRadius: '8px',
                        textAlign: 'center',
                        textDecoration: 'none',
                        fontFamily: 'var(--font-sinhala)',
                        fontWeight: 600,
                        fontSize: '0.95rem'
                      }}
                    >
                      මගේ ගිණුම (Dashboard)
                    </Link>
                    <button
                      onClick={async () => {
                        await supabase.auth.signOut();
                        setSession(null);
                        setIsMenuOpen(false);
                      }}
                      style={{
                        padding: '10px 16px',
                        background: 'transparent',
                        border: `1px solid ${borderColor}`,
                        color: textColor,
                        borderRadius: '8px',
                        cursor: 'pointer',
                        fontFamily: 'var(--font-sinhala)',
                        fontSize: '0.95rem'
                      }}
                    >
                      ඉවත් වන්න
                    </button>
                  </div>
                </div>
              ) : (
                <Link
                  to="/login"
                  onClick={() => setIsMenuOpen(false)}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    padding: '14px',
                    borderRadius: '10px',
                    background: 'var(--primary)',
                    color: '#ffffff',
                    textDecoration: 'none',
                    fontFamily: 'var(--font-sinhala)',
                    fontWeight: 700,
                    fontSize: '1.1rem',
                    textAlign: 'center'
                  }}
                >
                  Login / පිවිසෙන්න
                </Link>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
