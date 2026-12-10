import React, { useState, useEffect, useLayoutEffect, useRef, useCallback } from 'react';
import Header from './components/Header.jsx';
import Preloader from './components/Preloader.jsx';
import TunnelWorld from './components/TunnelWorld.jsx';
import AboutSection from './components/AboutSection.jsx';
import ShowreelSection from './components/ShowreelSection.jsx';
import WorkSection from './components/WorkSection.jsx';
import ContactSection from './components/ContactSection.jsx';
import VideoModal from './components/VideoModal.jsx';
import AdminModal from './components/AdminModal.jsx';
import useReducedMotion from './hooks/useReducedMotion.js';
import useMobilePerformance from './hooks/useMobilePerformance.js';
import WorkPreview from './components/WorkPreview.jsx';
import EditTimeline, { smpte } from './components/EditTimeline.jsx';
import CutTransition from './components/CutTransition.jsx';
import { DEFAULT_PROJECTS, INITIAL_CARDS, PROJECTS_STORAGE_KEY } from './data/projects.js';

const TUNNEL_PROJECT_LIMIT = 10;

export default function App() {
  const [booting, setBooting] = useState(true);
  const finishBoot = useCallback(() => setBooting(false), []);
  const [projects, setProjects] = useState(() => {
    try {
      const stored = localStorage.getItem(PROJECTS_STORAGE_KEY);
      if (stored) {
        const parsed = JSON.parse(stored);
        if (Array.isArray(parsed) && parsed.every(p => p && typeof p === 'object' && typeof p.title === 'string' && (typeof p.id === 'string' || typeof p.id === 'number'))) return parsed.map(p => ({ ...p, client: String(p.client || ''), category: String(p.category || '').replace(/\bEDIT\b/gi,'EDITING').replace(/\bVFX\b/gi,'FINISHING'), role: String(p.role || '').replace(/\bEDIT\b/gi,'EDITING').replace(/\bVFX\b/gi,'FINISHING'), year: String(p.year || '') }));
      }
    } catch (e) {
      console.warn('Could not read from localStorage', e);
    }
    return DEFAULT_PROJECTS;
  });

  // 3D & Scroll state
  const [isMobile, setIsMobile] = useState(() => window.innerWidth < 768);
  const reducedMotion = useReducedMotion();
  const mobilePerformance = useMobilePerformance();
  const [adminOpen, setAdminOpen] = useState(false);
  const [storageError, setStorageError] = useState('');
  const closeAdmin = useCallback(() => setAdminOpen(false), []);
  const closeProject = useCallback(() => setActiveModalProject(null), []);
  const cards = useMemoCards(INITIAL_CARDS, projects);
  const maxZ = Math.max(0,...cards.map(card => -card.z)) * (isMobile ? 1.4 : 1) + 200;
  const brandStart = maxZ - 200;
  const gestureRef = useRef({ wheel: 0, lastWheel: -Infinity, touch: 0, key: 0 });

  const [cameraZ, setCameraZ] = useState(0);
  const targetZRef = useRef(0);
  const cameraZRef = useRef(0);
  const rafRef = useRef(null);

  // Active theme (dark vs light) — mirrors legacy's isWhiteTheme
  const [theme, setTheme] = useState('dark');

  // Mobile navigation overlay (hamburger). When open it owns the screen,
  // so the custom wheel/touch scrolling must stand down.
  const [menuOpen, setMenuOpen] = useState(false);

  // Modal
  const [activeModalProject, setActiveModalProject] = useState(null);
  const [projectOrigin, setProjectOrigin] = useState(null);
  const openProject = (project, element) => {
    const rect = element?.getBoundingClientRect();
    setProjectOrigin(rect ? { left: rect.left, top: rect.top, width: rect.width, height: rect.height } : null);
    targetZRef.current = cameraZRef.current;
    setActiveModalProject(project);
  };

  // Cursor preview (rendered at body level, z-index 120, like legacy)
  const [hoveredProject, setHoveredProject] = useState(null);

  const [activePage, setActivePage] = useState('home');

  // DOM Refs for dynamic offsets
  const trackRef = useRef(null);
  const aboutRef = useRef(null);
  const showreelRef = useRef(null);
  const workRef = useRef(null);
  const contactRef = useRef(null);

  const [totalMaxZ, setTotalMaxZ] = useState(maxZ);
  const [viewportH, setViewportH] = useState(
    typeof window !== 'undefined' ? window.innerHeight : 900
  );

  // Update scroll metrics based on track height
  const updateMetrics = useCallback(() => {
    const vh = window.innerHeight;
    setViewportH(vh);
    setIsMobile(window.innerWidth < 768);
    if (trackRef.current) {
      const trackHeight = trackRef.current.offsetHeight;
      const flowMax = Math.max(0, trackHeight - vh);
      setTotalMaxZ(maxZ + vh + flowMax);
    }
  }, [maxZ]);

  useEffect(() => {
    updateMetrics();
    window.addEventListener('resize', updateMetrics);
    const observer = new ResizeObserver(updateMetrics);
    if (trackRef.current) observer.observe(trackRef.current);
    return () => { observer.disconnect(); window.removeEventListener('resize', updateMetrics); };
  }, [updateMetrics, projects]);

  useEffect(() => {
    targetZRef.current = Math.min(targetZRef.current, totalMaxZ);
  }, [totalMaxZ]);

  useEffect(() => { if (!isMobile) setMenuOpen(false); }, [isMobile]);

  // Core Animation Loop (smooth lerp for cameraZ & scroll flow)
  useEffect(() => {
    let previousTime = 0;

    const loop = (time) => {
      const elapsed = previousTime ? Math.min(64, time - previousTime) : 16.67;
      previousTime = time;
      const ease = reducedMotion ? 1 : 1 - Math.pow(isMobile ? 0.90 : 0.92, elapsed / 16.67);
      const diff = targetZRef.current - cameraZRef.current;
      cameraZRef.current += diff * ease;
      if (Math.abs(diff) < 0.25) cameraZRef.current = targetZRef.current;

      setCameraZ(cameraZRef.current);

      rafRef.current = requestAnimationFrame(loop);
    };

    rafRef.current = requestAnimationFrame(loop);
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, [isMobile, reducedMotion]);

  useLayoutEffect(() => {
    const section = workRef.current;
    if (!section) return;
    const rect = section.getBoundingClientRect();
    const clamp = value => Math.max(0, Math.min(1, value));
    const entering = clamp((viewportH * .95 - rect.top) / (viewportH * .8));
    const leaving = clamp((rect.bottom - viewportH * .05) / (viewportH * .8));
    const light = Math.min(entering, leaving);
    section.style.setProperty('--archive-light', String(light));
    setTheme(light > .5 ? 'light' : 'dark');
  }, [cameraZ, viewportH, totalMaxZ]);

  // Keep document.body in sync with the light theme (legacy toggles body.theme-light)
  useEffect(() => {
    if (theme === 'light') {
      document.body.classList.add('theme-light');
    } else {
      document.body.classList.remove('theme-light');
    }
  }, [theme]);

  // One continuous scroll loop with a hold on the About section when arriving from tunnel.
  const aboutHoldRef = useRef({ holding: false, released: false, enteredAt: 0, gestureId: 0 });

  useEffect(() => {
    const moveScroll = (delta, isNewGesture = false) => {
      if (activePage !== 'home') return;
      const current = cameraZRef.current;
      const target = targetZRef.current;
      const hold = aboutHoldRef.current;
      const now = performance.now();

      // If scrolling backwards into the tunnel
      if (delta < 0) {
        hold.holding = false;
        if (target + delta < maxZ) {
          hold.released = false;
        }
        targetZRef.current = Math.max(0, Math.min(totalMaxZ, target + delta));
        return;
      }

      // Arriving fully at About (full view is reached at contentStart = maxZ + viewportH)
      const aboutFullView = maxZ + viewportH;
      if (!hold.released && current < aboutFullView && (target + delta) >= aboutFullView) {
        hold.holding = true;
        hold.enteredAt = now;
        targetZRef.current = aboutFullView;
        return;
      }

      // If in hold state on the About section, release after pause or after brief delay so it never locks
      if (hold.holding) {
        if ((isNewGesture && (now - hold.enteredAt >= 250)) || (now - hold.enteredAt >= 500)) {
          hold.holding = false;
          hold.released = true;
          targetZRef.current = Math.max(0, Math.min(totalMaxZ, aboutFullView + delta));
        } else {
          targetZRef.current = aboutFullView;
        }
        return;
      }

      targetZRef.current = Math.max(0, Math.min(totalMaxZ, target + delta));
    };

    const handleWheel = (e) => {
      if (booting || activeModalProject || adminOpen || menuOpen || activePage !== 'home') return;
      if (e.ctrlKey || e.target.closest('input, textarea, select')) return;
      e.preventDefault();
      const delta = (e.deltaY || e.deltaX) * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? window.innerHeight : 1);
      const input = gestureRef.current;
      const now = performance.now();
      const isNew = (now - input.lastWheel > 240);
      if (isNew) input.wheel += 1;
      input.lastWheel = now;
      const mult = isMobile ? 1.6 : (cameraZRef.current > maxZ ? 1.15 : 1.5);
      moveScroll(delta * mult, isNew);
    };

    let touchLastY = 0;
    let touchVelocity = 0;
    let touchLastTime = 0;
    let touchActive = false;

    const handleTouchStart = (e) => {
      if (booting || activeModalProject || adminOpen || menuOpen || activePage !== 'home') return;
      if (e.touches.length !== 1 || e.target.closest('input, textarea, select, .color-wipe')) { touchActive = false; return; }
      const video = e.target.closest('video');
      if (video && e.touches[0].clientY > video.getBoundingClientRect().bottom - 48) { touchActive = false; return; }
      gestureRef.current.touch += 1;
      touchLastY = e.touches[0].clientY;
      touchVelocity = 0;
      touchLastTime = Date.now();
      touchActive = true;
    };

    const handleTouchMove = (e) => {
      if (activeModalProject || adminOpen || menuOpen || !touchActive || activePage !== 'home') return;
      if (e.touches.length !== 1) { touchActive = false; return; }
      e.preventDefault();
      const y = e.touches[0].clientY;
      const now = Date.now();
      const dt = now - touchLastTime;
      const dy = touchLastY - y;
      if (dt > 0) {
        const instantV = (dy / dt) * 1000;
        touchVelocity = touchVelocity * 0.3 + instantV * 0.7;
      }
      const touchMult = cameraZRef.current > maxZ ? 1.5 : 2.2;
      moveScroll(dy * touchMult, false);
      if (aboutHoldRef.current.holding) touchVelocity = 0;
      touchLastY = y;
      touchLastTime = now;
    };

    const handleTouchEnd = () => {
      if (!touchActive || activePage !== 'home') return;
      touchActive = false;
      const momentum = reducedMotion ? 0 : touchVelocity * 0.35;
      moveScroll(momentum, true);
    };

    window.addEventListener('wheel', handleWheel, { passive: false });
    window.addEventListener('touchstart', handleTouchStart, { passive: true });
    window.addEventListener('touchmove', handleTouchMove, { passive: false });
    const cancelTouch = () => { touchActive = false; touchVelocity = 0; };
    window.addEventListener('touchcancel', cancelTouch, { passive: true });
    window.addEventListener('touchend', handleTouchEnd, { passive: true });

    return () => {
      window.removeEventListener('wheel', handleWheel);
      window.removeEventListener('touchstart', handleTouchStart);
      window.removeEventListener('touchmove', handleTouchMove);
      window.removeEventListener('touchend', handleTouchEnd);
      window.removeEventListener('touchcancel', cancelTouch);
    };
  }, [totalMaxZ, maxZ, isMobile, activeModalProject, adminOpen, menuOpen, reducedMotion, booting, activePage]);

  // Keyboard navigation
  useEffect(() => {
    const onKey = (e) => {
      if (booting) return;
      if (e.defaultPrevented || e.target.closest('input, textarea, select, [contenteditable=true]') || adminOpen) return;
      if (activeModalProject && e.key === 'Escape') {
        setActiveModalProject(null);
        return;
      }
      if (menuOpen) {
        if (e.key === 'Escape') setMenuOpen(false);
        return;
      }
      if (activeModalProject || activePage !== 'home') return;
      if (e.key === 'Home' || e.key === 'End') {
        e.preventDefault(); targetZRef.current = e.key === 'Home' ? 0 : totalMaxZ;
      }
      if (e.key === 'ArrowDown' || e.key === 'ArrowRight' || e.key === 'PageDown') {
        e.preventDefault();
        targetZRef.current = Math.max(0, Math.min(totalMaxZ, targetZRef.current + 380));
      }
      if (e.key === 'ArrowUp' || e.key === 'ArrowLeft' || e.key === 'PageUp') {
        e.preventDefault();
        targetZRef.current = Math.max(0, Math.min(totalMaxZ, targetZRef.current - 380));
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [totalMaxZ, activeModalProject, adminOpen, menuOpen, maxZ, booting, activePage]);

  // Page changes are edited as cuts: the slate covers the screen, the page
  // swaps underneath, then the slate wipes away.
  const [cut, setCut] = useState(null);
  const cutTimers = useRef([]);
  useEffect(() => () => cutTimers.current.forEach(clearTimeout), []);
  const CUT_LABELS = { work: 'Selected Work', contact: 'Contact', home: 'Opening Titles', about: 'The Studio', services: 'Craft', showreel: 'Showreel' };
  const handleNavigate = (target) => {
    const pageOf = (t) => (t === 'work' || t === 'contact' ? t : 'home');
    if (typeof target === 'string' && pageOf(target) !== activePage && !reducedMotion && !cut) {
      setMenuOpen(false);
      const id = Date.now();
      setCut({ id, phase: 'in', label: CUT_LABELS[target] || target, timecode: smpte(totalMaxZ ? cameraZ / totalMaxZ : 0) });
      cutTimers.current.push(setTimeout(() => {
        navigateNow(target);
        setCut((c) => c && { ...c, phase: 'out' });
      }, 460));
      cutTimers.current.push(setTimeout(() => setCut(null), 1060));
      return;
    }
    navigateNow(target);
  };

  const navigateNow = (target) => {
    setMenuOpen(false);
    if (target === 'work') {
      setActivePage('work');
      window.scrollTo(0, 0);
      return;
    }
    if (target === 'contact') {
      setActivePage('contact');
      window.scrollTo(0, 0);
      return;
    }
    if (target === 'home' || target === 0) {
      setActivePage('home');
      targetZRef.current = 0;
      return;
    }

    // Navigating within home page sections
    if (activePage !== 'home') {
      setActivePage('home');
    }

    if (typeof target === 'number') {
      targetZRef.current = target;
      return;
    }

    let sectionEl = null;
    if (target === 'about') {
      aboutHoldRef.current.released = true;
      targetZRef.current = maxZ + viewportH;
      return;
    }
    if (target === 'services') sectionEl = document.getElementById('craftStudio');
    if (target === 'showreel') sectionEl = showreelRef.current;

    if (sectionEl && trackRef.current) {
      aboutHoldRef.current.released = true;
      const relativeTop = sectionEl.getBoundingClientRect().top - trackRef.current.getBoundingClientRect().top;
      const headerOffset = target === 'services' ? (isMobile ? 90 : 110) : 0;
      targetZRef.current = Math.min(totalMaxZ, maxZ + viewportH + Math.max(0, relativeTop - headerOffset));
    }
  };

  const saveProjects = (next) => {
    try {
      localStorage.setItem(PROJECTS_STORAGE_KEY, JSON.stringify(next));
      setProjects(next);
      setStorageError('');
      return true;
    } catch {
      setStorageError('Could not save. Browser storage may be full or unavailable.');
      return false;
    }
  };

  // Continuous scroll offset calculation:
  // 1) When cameraZ <= maxZ: CardTunnel is active. Content track is parked below the screen (100vh).
  // 2) When cameraZ > maxZ and < contentStart: Content track rolls up smoothly from bottom into full view.
  // 3) Beyond contentStart: Content track scrolls seamlessly through About -> Showreel.
  const contentStart = maxZ + viewportH;
  let trackY;
  if (cameraZ >= contentStart) {
    const flowOffset = cameraZ - contentStart;
    trackY = `${-flowOffset}px`;
  } else if (cameraZ > maxZ) {
    const rollProgress = (cameraZ - maxZ) / Math.max(1, viewportH);
    trackY = `calc(var(--app-vh) * ${(1 - rollProgress).toFixed(4)})`;
  } else {
    trackY = 'var(--app-vh)';
  }
  const trackTransform = `translate3d(0, ${trackY}, 0)`;

  // Keep the floating navigation available throughout the experience.
  const isHeaderVisible = !booting;

  const [chapterStarts, setChapterStarts] = useState(null);
  useEffect(() => {
    const measure = () => {
      const track = trackRef.current;
      const craft = document.getElementById('craftStudio');
      const reel = showreelRef.current;
      if (!track || !craft || !reel) return;
      const base = track.getBoundingClientRect().top;
      const rel = (el) => el.getBoundingClientRect().top - base;
      const next = { services: maxZ + viewportH + rel(craft) - 250, showreel: maxZ + viewportH + rel(reel) - 200 };
      setChapterStarts((prev) => (prev && Math.abs(prev.services - next.services) < 4 && Math.abs(prev.showreel - next.showreel) < 4 ? prev : next));
    };
    measure();
    const t = setTimeout(measure, 600);
    window.addEventListener('resize', measure);
    return () => { clearTimeout(t); window.removeEventListener('resize', measure); };
  }, [maxZ, viewportH, totalMaxZ, booting]);
  const chapters = React.useMemo(() => [
    { id: 'home', label: 'Titles', start: 0 },
    { id: 'about', label: 'Studio', start: maxZ },
    ...(chapterStarts ? [
      { id: 'services', label: 'Craft', start: Math.min(chapterStarts.services, totalMaxZ) },
      { id: 'showreel', label: 'Reel', start: Math.min(chapterStarts.showreel, totalMaxZ) },
    ] : []),
  ], [maxZ, chapterStarts, totalMaxZ]);

  const currentSection = React.useMemo(() => {
    if (activePage === 'work') return 'work';
    if (activePage === 'contact') return 'contact';
    if (cameraZ < maxZ) return 'home';
    const contentStart = maxZ + viewportH;
    if (cameraZ < contentStart + 1200) return 'about';
    const craftStudioEl = typeof document !== 'undefined' ? document.getElementById('craftStudio') : null;
    const showreelEl = showreelRef.current;
    if (trackRef.current && showreelEl) {
      const showreelRel = showreelEl.getBoundingClientRect().top - trackRef.current.getBoundingClientRect().top;
      if (cameraZ >= contentStart + showreelRel - 200) return 'showreel';
    }
    if (trackRef.current && craftStudioEl) {
      const craftRel = craftStudioEl.getBoundingClientRect().top - trackRef.current.getBoundingClientRect().top;
      if (cameraZ >= contentStart + craftRel - 250) return 'services';
    }
    return 'about';
  }, [activePage, cameraZ, maxZ, viewportH]);

  const isLight = activePage === 'work' ? true : (activePage === 'contact' ? false : theme === 'light');

  return (
    <>
      {booting && <Preloader mobileMode={mobilePerformance} posters={projects.map(project => project.poster)} onComplete={finishBoot}/>}
      <div id="studioApp" data-performance={mobilePerformance ? 'mobile' : 'desktop'} className={booting ? 'studio-loading' : 'studio-ready'} inert={booting ? '' : undefined} aria-hidden={booting ? true : undefined}>
      {/* Header */}
      <Header
        theme={theme}
        visible={isHeaderVisible}
        activePage={activePage}
        activeSection={currentSection}
        onNavigate={handleNavigate}
        menuOpen={menuOpen}
        onToggleMenu={() => setMenuOpen((open) => !open)}
        onAdmin={() => { setMenuOpen(false); setAdminOpen(true); }}
      />

      {/* Standalone Page: WORK */}
      {activePage === 'work' && (
        <div className="standalone-page theme-light" tabIndex={0}>
          <WorkSection
            projects={projects}
            onProjectClick={openProject}
            onBack={() => handleNavigate('home')}
            onNext={() => handleNavigate('contact')}
            onRowHover={(p) => setHoveredProject(p)}
            scrollOffset={0}
          />
        </div>
      )}

      {/* Standalone Page: CONTACT */}
      {activePage === 'contact' && (
        <div className="standalone-page" tabIndex={0}>
          <ContactSection
            onBack={() => handleNavigate('home')}
            onScrollTop={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
            scrollOffset={0}
          />
        </div>
      )}

      {/* Phase 1: 3D Card Tunnel */}
      <TunnelWorld
        cards={cards}
        cameraZ={cameraZ}
        maxZ={maxZ}
        ready={!booting}
        mobileMode={mobilePerformance}
        paused={booting || Boolean(activeModalProject) || menuOpen || cameraZ > maxZ || activePage !== 'home'}
        covered={Boolean(activeModalProject) || menuOpen || activePage !== 'home'}
        onCardClick={(card, element) => {
          if (card.project) openProject(card.project, element);
        }}
      />

      {/* Phase 2: Continuous Flow Track (About -> Showreel) */}
      <div
        id="pageContentWrapper"
        className={`page-content-wrapper${isLight ? ' theme-light' : ''}`}
        style={{ pointerEvents: cameraZ >= maxZ - 100 && activePage === 'home' ? 'auto' : 'none' }}
      >
        <div
          id="pageContentTrack"
          ref={trackRef}
          className={`page-content-track${isLight ? ' theme-light' : ''}`}
          style={{ transform: trackTransform }}
        >
          <div ref={aboutRef}>
            <AboutSection
              onNext={() => handleNavigate('showreel')}
              scrollOffset={cameraZ}
            />
          </div>

          <div ref={showreelRef}>
            <ShowreelSection
              mobileMode={mobilePerformance}
              onBack={() => handleNavigate('about')}
              onNext={() => handleNavigate('work')}
              onContact={() => handleNavigate('contact')}
              scrollOffset={cameraZ}
            />
          </div>
        </div>
      </div>

      <WorkPreview enabled={!mobilePerformance} project={activeModalProject || menuOpen ? null : hoveredProject} projects={projects}/>

      {/* Scroll hint — replicated verbatim (legacy ships it as "visible hidden" and
          only ever adds "hidden", so it stays at opacity 0) */}
      <button id="scrollHint" className={cameraZ < 250 ? 'visible' : 'hidden'} onClick={() => handleNavigate(900)}>SCROLL TO EXPLORE <span aria-hidden="true">↓</span></button>

      {/* Edit timeline (bottom): chapters as clips, playhead + SMPTE timecode */}
      {activePage === 'home' && !booting && (
        <EditTimeline cameraZ={cameraZ} totalMaxZ={totalMaxZ} chapters={chapters} current={currentSection === 'home' ? 'home' : currentSection} light={isLight} onJump={handleNavigate} />
      )}
      <CutTransition cut={cut} />

      {adminOpen && <AdminModal projects={projects} onSave={saveProjects} onClose={closeAdmin} error={storageError} />}
      {/* Video Modal */}
      {activeModalProject && (
        <VideoModal project={activeModalProject} origin={projectOrigin} onClose={closeProject} />
      )}
      </div>
    </>
  );
}

// Helper hook to map projects data to initial 3D card layout
function useMemoCards(initialCards, projects) {
  return React.useMemo(() => projects.slice(0, TUNNEL_PROJECT_LIMIT).map((project, index) => {
    const layout = initialCards[index] || {
      ...initialCards[index % initialCards.length],
      z: initialCards.at(-1).z - (index - initialCards.length + 1) * 550
    };
    return { ...layout, idx: String(index + 1).padStart(2,'0'), project,
      title: project.title, sub: project.client || 'Dollar Creative Lab', tag: project.category || 'POST PRODUCTION' };
  }), [initialCards, projects]);
}
