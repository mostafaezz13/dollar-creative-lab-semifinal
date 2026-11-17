import React, { useEffect, useRef, useState, useCallback } from 'react';
import BrandLogo from './BrandLogo.jsx';
import './Header.css';

const SECTIONS = [
  { id: 'home', label: 'Explore', title: 'HOME', baseAngle: -90, targetAngle: 90 },
  { id: 'about', label: 'About', title: 'ABOUT', baseAngle: -30, targetAngle: 30 },
  { id: 'services', label: 'Services', title: 'SERVICES', baseAngle: 30, targetAngle: -30 },
  { id: 'showreel', label: 'Showreel', title: 'SHOWREEL', baseAngle: 90, targetAngle: -90 },
  { id: 'work', label: 'Work', title: 'WORK', baseAngle: 150, targetAngle: -150 },
  { id: 'contact', label: 'Contact', title: 'CONTACT', baseAngle: 210, targetAngle: -210 }
];

// Helper to find the closest section and its shortest target angle relative to current rotation
function getClosestSection(rotation) {
  let closest = SECTIONS[0];
  let targetAngle = SECTIONS[0].targetAngle;
  let minDiff = Infinity;

  SECTIONS.forEach((sec) => {
    const turns = Math.round((rotation - sec.targetAngle) / 360);
    const candidateAngle = sec.targetAngle + 360 * turns;
    const diff = Math.abs(candidateAngle - rotation);
    if (diff < minDiff) {
      minDiff = diff;
      closest = sec;
      targetAngle = candidateAngle;
    }
  });

  return { section: closest, targetAngle };
}

// Helper to get shortest snap angle for a specific section ID
function getTargetAngleForSection(sectionId, currentRotation) {
  const sec = SECTIONS.find((s) => s.id === sectionId) || SECTIONS[0];
  const turns = Math.round((currentRotation - sec.targetAngle) / 360);
  return sec.targetAngle + 360 * turns;
}

export default function Header({
  theme = 'dark',
  onNavigate,
  menuOpen = false,
  onToggleMenu,
  onAdmin,
  visible = true,
  activePage = 'home',
  activeSection = 'home'
}) {
  const rootRef = useRef(null);
  const wheelRef = useRef(null);
  const dragRef = useRef(null);
  const navigationTimerRef = useRef(null);
  const wheelScrollTimerRef = useRef(null);

  const [appearance, setAppearance] = useState(null);
  const [rotation, setRotation] = useState(() => {
    const initialSec = SECTIONS.find(s => s.id === (activeSection || activePage)) || SECTIONS[0];
    return initialSec.targetAngle;
  });
  const [selectedSection, setSelectedSection] = useState(() => activeSection || activePage || 'home');
  const [dragging, setDragging] = useState(false);

  const light = (appearance || theme) === 'light';

  // Cleanup timers on unmount
  useEffect(() => {
    return () => {
      clearTimeout(navigationTimerRef.current);
      clearTimeout(wheelScrollTimerRef.current);
    };
  }, []);

  // When menu opens, snap wheel to current active section
  useEffect(() => {
    if (menuOpen) {
      const activeId = activeSection || activePage || 'home';
      setRotation(current => getTargetAngleForSection(activeId, current));
      setSelectedSection(activeId);
    } else {
      clearTimeout(navigationTimerRef.current);
      clearTimeout(wheelScrollTimerRef.current);
    }
  }, [menuOpen, activeSection, activePage]);

  // Trap focus and prevent body scroll when drawer is open
  useEffect(() => {
    if (!menuOpen) return;
    const previous = document.activeElement;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    rootRef.current?.querySelector('.earth-drawer button')?.focus();
    return () => {
      document.body.style.overflow = previousOverflow;
      if (previous?.isConnected) previous.focus();
    };
  }, [menuOpen]);

  const handleKey = (event) => {
    if (!menuOpen) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      onToggleMenu();
    }
  };

  const toggleAppearance = () => setAppearance(light ? 'dark' : 'light');

  // Calculate pointer angle relative to center of wheel
  const getPointerAngle = (event, element) => {
    const rect = element.getBoundingClientRect();
    const centerX = rect.left + rect.width / 2;
    const centerY = rect.top + rect.height / 2;
    return (Math.atan2(event.clientY - centerY, event.clientX - centerX) * 180) / Math.PI;
  };

  // Pointer drag start
  const handlePointerDown = (event) => {
    if (event.target.closest('button.earth-close, button.earth-square')) return;
    const wheelEl = wheelRef.current || event.currentTarget;
    const initialPointerAngle = getPointerAngle(event, wheelEl);

    clearTimeout(navigationTimerRef.current);
    clearTimeout(wheelScrollTimerRef.current);

    dragRef.current = {
      initialPointerAngle,
      startRotation: rotation,
      wheelEl,
      hasMoved: false,
      lastAngle: initialPointerAngle
    };

    setDragging(true);
    wheelEl.setPointerCapture?.(event.pointerId);
  };

  // Pointer drag move
  const handlePointerMove = (event) => {
    if (!dragRef.current) return;
    const { initialPointerAngle, startRotation, wheelEl } = dragRef.current;
    const currentPointerAngle = getPointerAngle(event, wheelEl);

    let delta = currentPointerAngle - initialPointerAngle;
    if (delta > 180) delta -= 360;
    if (delta < -180) delta += 360;

    if (Math.abs(delta) > 3) {
      dragRef.current.hasMoved = true;
    }

    const nextRotation = startRotation + delta;
    setRotation(nextRotation);

    // Live update active highlight to whichever section is currently pointing to the dot on the left
    const { section } = getClosestSection(nextRotation);
    setSelectedSection(section.id);
  };

  // Pointer drag release: snap to dot & navigate
  const handlePointerUp = (event) => {
    if (!dragRef.current) return;
    const hadMoved = dragRef.current.hasMoved;
    dragRef.current = null;
    setDragging(false);

    // Snap to the closest section that landed in front of the dot on the left
    const { section, targetAngle } = getClosestSection(rotation);
    setRotation(targetAngle);
    setSelectedSection(section.id);

    // If the user rotated the wheel, navigate to that section
    if (hadMoved) {
      clearTimeout(navigationTimerRef.current);
      navigationTimerRef.current = setTimeout(() => {
        onNavigate(section.id);
      }, 350);
    }
  };

  // Mouse wheel rotation over the wheel container
  const handleWheel = (event) => {
    event.preventDefault();
    event.stopPropagation();
    const delta = event.deltaY || event.deltaX;

    setDragging(true);
    clearTimeout(navigationTimerRef.current);
    clearTimeout(wheelScrollTimerRef.current);

    setRotation((prev) => {
      const next = prev - delta * 0.35;
      const { section } = getClosestSection(next);
      setSelectedSection(section.id);
      return next;
    });

    // Debounced snap and navigate after scroll ends
    wheelScrollTimerRef.current = setTimeout(() => {
      setDragging(false);
      setRotation((current) => {
        const { section, targetAngle } = getClosestSection(current);
        setSelectedSection(section.id);
        navigationTimerRef.current = setTimeout(() => {
          onNavigate(section.id);
        }, 350);
        return targetAngle;
      });
    }, 220);
  };

  // Direct label click: rotate to the dot and navigate
  const handleLabelClick = (sectionId) => (event) => {
    event.preventDefault();
    event.stopPropagation();
    clearTimeout(navigationTimerRef.current);
    clearTimeout(wheelScrollTimerRef.current);
    setDragging(false);
    dragRef.current = null;

    const targetAngle = getTargetAngleForSection(sectionId, rotation);
    setRotation(targetAngle);
    setSelectedSection(sectionId);

    navigationTimerRef.current = setTimeout(() => {
      onNavigate(sectionId);
    }, 380);
  };

  const activeObj = SECTIONS.find(s => s.id === (activeSection || activePage)) || SECTIONS[0];

  return (
    <header
      ref={rootRef}
      onKeyDown={handleKey}
      className={`earth-nav${visible ? ' is-visible' : ''}${light ? ' is-light' : ''}`}
      inert={!visible ? '' : undefined}
    >
      {/* Top Logo */}
      <a
        href="#top"
        className="earth-logo"
        onClick={(e) => {
          e.preventDefault();
          onNavigate('home');
        }}
        aria-label="Dollar Creative Lab home"
      >
        <BrandLogo decorative eager />
      </a>

      {/* Floating Bottom Toolbar */}
      <div
        className="earth-toolbar"
        inert={menuOpen ? '' : undefined}
        aria-hidden={menuOpen || undefined}
      >
        <button
          className="earth-square"
          onClick={toggleAppearance}
          aria-label="Toggle navigation color theme"
        >
          <span />
        </button>
        <button
          className="earth-explore"
          onClick={onToggleMenu}
          aria-controls="siteNav"
          aria-expanded={menuOpen}
        >
          <span className="earth-toolbar-label">{activeObj.title}</span>
          <span className="earth-dots" aria-hidden="true">
            <i />
            <i />
            <i />
          </span>
        </button>
      </div>

      {/* Scrim / Backdrop */}
      {menuOpen && (
        <button
          className="earth-scrim"
          onClick={onToggleMenu}
          aria-label="Close navigation"
          tabIndex={-1}
        />
      )}

      {/* The Modal Drawer with Circular Wheel */}
      <div
        id="siteNav"
        className={`earth-drawer${menuOpen ? ' is-open' : ''}`}
        role="dialog"
        aria-modal={menuOpen ? true : undefined}
        aria-label="Explore Dollar Creative Lab"
        inert={!menuOpen ? '' : undefined}
        aria-hidden={!menuOpen}
      >
        {/* Drawer Header */}
        <div className="earth-drawer-header">
          <button
            className="earth-square"
            onClick={toggleAppearance}
            aria-label="Toggle navigation color theme"
          >
            <span />
          </button>
          <span className="earth-drawer-title">DOLLAR CREATIVE LAB</span>
          <button
            className="earth-close"
            onClick={onToggleMenu}
            aria-label="Close menu"
          >
            ×
          </button>
        </div>

        {/* Wheel Container */}
        <div className="earth-wheel-wrapper">
          <nav
            ref={wheelRef}
            className={`earth-wheel${dragging ? ' is-dragging' : ''}`}
            aria-label="Interactive circular navigation"
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            onWheel={handleWheel}
          >
            {/* Outer Orbit Circle & Inner Hub */}
            <div className="earth-orbit" aria-hidden="true">
              <div className="earth-orbit-inner" />
              <div className="earth-orbit-core" />
              {/* THE DOT ON THE LEFT: Active target indicator */}
              <div className="earth-indicator" title="Selected Section Indicator" />
            </div>

            {/* Rotating Spokes Container */}
            <div
              className={`earth-spokes${dragging ? ' is-dragging' : ''}`}
              style={{ transform: `rotate(${rotation}deg)` }}
            >
              {SECTIONS.map((sec) => {
                const isActive = selectedSection === sec.id;
                return (
                  <button
                    key={sec.id}
                    type="button"
                    className={`earth-spoke${isActive ? ' is-active' : ''}`}
                    onClick={handleLabelClick(sec.id)}
                    style={{ transform: `rotate(${sec.baseAngle}deg)` }}
                    aria-current={isActive ? 'true' : undefined}
                  >
                    <span className="earth-spoke-text">{sec.label}</span>
                  </button>
                );
              })}
            </div>

            <span className="earth-wheel-hint">DRAG TO EXPLORE</span>
          </nav>
        </div>

        {/* Quick Links */}
        <div className="earth-drawer-links">
          <button
            type="button"
            className="earth-quick-link"
            onClick={(e) => {
              e.preventDefault();
              onNavigate('work');
            }}
          >
            SELECTED WORK ↗
          </button>
          <button
            type="button"
            className="earth-quick-link"
            onClick={(e) => {
              e.preventDefault();
              onNavigate('contact');
            }}
          >
            LET’S TALK ↗
          </button>
        </div>

        {/* Footer */}
        <div className="earth-drawer-footer">
          <span>INDEPENDENT POST STUDIO</span>
          <button type="button" onClick={onAdmin}>
            MANAGE
          </button>
        </div>
      </div>
    </header>
  );
}
