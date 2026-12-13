import React, { useEffect, useRef, useState } from 'react';
import useReveal from '../hooks/useReveal.js';
import useReducedMotion from '../hooks/useReducedMotion.js';
import CraftStudio from './CraftStudio.jsx';

// Highlight words for the scroll-driven color reveal
const ABOUT_HERO_TOKENS = [
  { text: 'We', bold: false },
  { text: 'do', bold: false },
  { text: 'revolutionary', bold: false },
  { text: 'Post-Production', bold: true, italic: true },
  { text: '&', bold: false },
  { text: 'create', bold: false },
  { text: 'projects', bold: false },
  { text: 'that', bold: false },
  { text: 'we', bold: false },
  { text: 'believe', bold: false },
  { text: 'in.', bold: false },
  { text: 'From', bold: false },
  { text: 'our', bold: false },
  { text: 'Cairo', bold: false },
  { text: 'studio', bold: false },
  { text: 'and', bold: false },
  { text: 'beyond,', bold: false },
  { text: 'we', bold: false },
  { text: 'bring', bold: false },
  { text: 'a', bold: false },
  { text: 'BOLD', bold: true, italic: true },
  { text: 'vision,', bold: true, italic: true },
  { text: 'considered', bold: false },
  { text: 'innovation,', bold: false },
  { text: 'and', bold: false },
  { text: 'exceptional', bold: false },
  { text: 'craft.', bold: false }
];

// Opening line of the spread; the rest of the sentence becomes the figure caption.
const HEADLINE = ABOUT_HERO_TOKENS.slice(0, 11);
const STANDFIRST = ABOUT_HERO_TOKENS.slice(11).map(token => token.text).join(' ');

export default function AboutSection({ onNext, scrollOffset = 0 }) {
  const containerRef = useRef(null);
  const isInView = useReveal(containerRef, '.ed-mast, .grade-headline, .ed-about-meta, .ed-about-figure, .cult-about-subtext, .craft-topline, .craft-tabs button, .craft-stage, .craft-scrubber, .craft-description, .footage-attribution, .cult-quote-banner');
  const reduced = useReducedMotion();
  const [revealProgress, setRevealProgress] = useState(0);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const rect = el.getBoundingClientRect();
    const vh = window.innerHeight || 900;
    

    // Scroll-to-reveal scrub progress:
    // Starts when the lead heading itself enters comfortably into the center/lower half of screen
    const heroEl = el.querySelector('.cult-about-hero');
    const heroRect = heroEl ? heroEl.getBoundingClientRect() : rect;
    
    // We calibrate reveal to start when heading reaches around 65% of viewport height.
    // If the scroll moved past the heading (heroRect.bottom <= startY or user scrolled under it),
    // progress stays locked at 1 so all words stay 100% visible and revealed!
    const startY = vh * 0.65;
    const scrollDistance = 500;
    
    let currentProgress;
    if (heroRect.top < startY - scrollDistance || heroRect.bottom < vh * 0.5) {
      currentProgress = 1; // Passed the text / scrolled under it -> fully visible!
    } else {
      currentProgress = Math.max(0, Math.min(1, (startY - heroRect.top) / scrollDistance));
    }
    setRevealProgress(currentProgress);

  }, [scrollOffset]);

  return (
    <section
      id="aboutSection"
      ref={containerRef}
      className="cult-section"
      aria-label="About Dollar Creative Lab"
      style={{ perspective: '1200px', transformStyle: 'preserve-3d' }}
    >
      <div id="aboutInner" className="cult-section-inner" tabIndex={-1}>
        <header className="ed-mast">
          <span className="cult-eyebrow"><b>Dollar</b> Creative Lab</span>
          <span>Issue 01 — The Studio</span>
          <span>Cairo / Worldwide</span>
          <span>p. 02</span>
        </header>

        <div className="cult-about-hero ed-about">
          {/* The headline is graded as the visitor scrolls: a before/after wipe
              moves from the flat log look to the final grade. */}
          <div className={`grade-headline${reduced ? ' is-graded' : ''}`} style={{ '--grade': reduced ? 1 : revealProgress }}>
            <h2 className="cult-about-lead grade-log">
              {HEADLINE.map((token, index) => (
                <span key={index} className="grade-word">{token.italic ? <em>{token.text}</em> : token.text}</span>
              ))}
            </h2>
            <div className="cult-about-lead grade-final" aria-hidden="true">
              {HEADLINE.map((token, index) => (
                <span key={index} className="grade-word">{token.italic ? <em>{token.text}</em> : token.text}</span>
              ))}
            </div>
            <span className="grade-playhead" aria-hidden="true">
              <span className="grade-chip"><i>LOG</i><b>GRADE</b></span>
            </span>
          </div>

          <aside className="ed-about-meta">
            <div><small>Founded</small><span>Cairo, Egypt</span></div>
            <div><small>Disciplines</small><span>Editing, Color, Sound</span></div>
            <div><small>Studio</small><span>Old‑Cairo Al‑Manial</span></div>
          </aside>

          <figure className="ed-about-figure">
            <img src="/craft-frame-2.jpg" alt="A still from a Dollar Creative Lab edit: a woman in a corner shop" loading="lazy" />
            <figcaption><span>Fig. 01 — {STANDFIRST}</span><span>00:01:12:08</span></figcaption>
          </figure>

          <p className="cult-about-subtext ed-dropcap">
            Dollar Creative Lab was founded to shape culture through striking visual storytelling. We believe that the future of filmmaking lies in the unbreakable bond between pre-production, on-set vision, and post-production mastery.
          </p>
        </div>

        <CraftStudio scrollOffset={scrollOffset} />

        <blockquote className="cult-quote-banner ed-quote">
          <span className="ed-kicker">Manifesto</span>
          <p className="cult-quote-text">We are fascinated with projects that are post-production driven &amp; carry a high artistic appeal — transforming raw footage into enduring cinematic moments.</p>
          <button
            id="aboutToShowreelBtn"
            className="cult-next-btn group"
            type="button"
            onClick={onNext}
          >
            <span>WATCH SHOWREEL</span> →
          </button>
        </blockquote>
      </div>
    </section>
  );
}
