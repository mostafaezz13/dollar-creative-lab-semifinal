import React, { useEffect, useRef, useState } from 'react';
import BrandLogo from './BrandLogo.jsx';
import useReveal from '../hooks/useReveal.js';
import SplitText from './SplitText.jsx';
import useScrollScene from '../hooks/useScrollScene.js';

const EMAIL = 'contact@dollarcreativelab.com';

export default function ContactSection({ onBack, onScrollTop, scrollOffset = 0 }) {
  const containerRef = useRef(null);
  const inView = useReveal(containerRef, '.cult-eyebrow, .contact-chapter, .cult-contact-main-heading, .contact-intro, .cult-contact-big-email, .contact-project-link, .cult-contact-meta-group, .contact-marquee, .contact-brand-signature');
  useScrollScene(containerRef, scrollOffset);
  const [copyState, setCopyState] = useState('idle');
  useEffect(() => {
    if (copyState === 'idle') return undefined;
    const t = setTimeout(() => setCopyState('idle'), 2400);
    return () => clearTimeout(t);
  }, [copyState]);
  const copyEmail = async () => {
    try {
      await navigator.clipboard.writeText(EMAIL);
      setCopyState('copied');
    } catch {
      setCopyState('failed');
    }
  };
  return (
    <section id="contactSection" ref={containerRef} className="cult-section kinetic-contact" aria-label="Contact Dollar Creative Lab">
            <div id="contactInner" className="cult-section-inner">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '24px' }}>
          <div className="cult-eyebrow" style={{ margin: 0 }}> OPEN FOR THE NEXT GREAT STORY</div>
          {onBack && (
            <button
              type="button"
              className="archive-back-btn"
              onClick={onBack}
              aria-label="Back to Home"
            >
              <span className="bracket bracket-left">[</span>
              <span>← BACK</span>
              <span className="bracket bracket-right">]</span>
            </button>
          )}
        </div>
        <div className="cult-contact-wrap ed-contact">
          <span className="contact-chapter">Cairo / Worldwide — The end?</span>
          <h1 className="cult-contact-main-heading"><span className="visually-hidden">Let’s make the next cut.</span><SplitText tag="span" className="contact-main-line" inView={inView} stagger={.08}>Let’s make</SplitText><span className={`contact-secondary contact-splice${inView ? ' is-spliced' : ''}`} aria-hidden="true"><span className="splice-half splice-top" aria-hidden="true">the next cut.</span><span className="splice-half splice-bottom" aria-hidden="true">the next cut.</span><i className="splice-razor" aria-hidden="true" /></span></h1>
          <p className="contact-intro">For directors, creators and brands with a story worth telling. Bring the idea. We’ll shape what comes next.</p>
          <div className="contact-email-row">
            <a href={`mailto:${EMAIL}`} className="cult-contact-big-email">{EMAIL}</a>
            <button type="button" className={`contact-copy is-${copyState}`} onClick={copyEmail} aria-describedby="contactCopyStatus">
              {copyState === 'copied' ? 'Copied ✓' : 'Copy'}
            </button>
            <span id="contactCopyStatus" className="contact-copy-status" role="status">
              {copyState === 'copied' ? 'Email address copied.' : copyState === 'failed' ? 'Couldn’t copy — select the address above.' : ''}
            </span>
          </div>
          <a className="contact-project-link" href="mailto:contact@dollarcreativelab.com">START A PROJECT <span aria-hidden="true">↗</span></a>
        </div>
        <div className="contact-marquee" aria-hidden="true"><div>{[0,1,2,3].map(i=><span key={i}>GOOD STORIES DESERVE A GREAT FINISH. <em>LET’S TALK ↗</em> </span>)}</div></div>
        <footer className="ed-endcard">
          <div className="cult-contact-meta-group"><small>Direct inquiries &amp; bookings</small><a href="mailto:contact@dollarcreativelab.com">contact@dollarcreativelab.com</a></div>
          <div className="cult-contact-meta-group"><small>Studio address</small><span>Old‑Cairo Al‑Manial, Egypt, Cairo</span></div>
          <div className="cult-contact-meta-group"><small>Follow</small><span className="cult-social-links"><a href="https://instagram.com/dollarcreativelab/" target="_blank" rel="noreferrer" className="cult-social-link">Instagram ↗</a><a href="https://vimeo.com/dollarcreativelab" target="_blank" rel="noreferrer" className="cult-social-link">Vimeo ↗</a></span></div>
          <div className="contact-brand-signature"><BrandLogo/><span>© {new Date().getFullYear()} Dollar Creative Lab</span></div>
        </footer>
      </div>
    </section>
  );
}
