import React, { useEffect, useMemo, useRef } from 'react';
import ProgramMonitor from './ProgramMonitor.jsx';
import SequenceTimeline from './SequenceTimeline.jsx';
import { buildClips, sequenceAt, shuttle, timecode, waveform } from './sequence.js';
import { useMonitorFit } from './hooks.js';

// Opening of the home page as an edit suite: a program monitor over a
// multi-track timeline. Scrolling is the playhead. The sequence opens on the
// DOLLAR title (the wordmark is a window into footage), pushes through the
// letters, cuts through the studio's films, then the monitor opens to full
// frame and the next chapter rolls over it. J / L step between cuts.
export default function EditSuiteHero({ projects, progress, active, reducedMotion, scrubEffects = true, onJump, onOpen }) {
  const slotRef = useRef(null);
  const fit = useMonitorFit(slotRef);
  const clips = useMemo(() => buildClips(projects), [projects]);
  const waves = useMemo(() => [waveform(150, 3), waveform(150, 11)], []);
  const seq = sequenceAt(progress, clips);

  // J / L shuttle between cuts, as in an edit suite.
  const progressRef = useRef(seq.p);
  progressRef.current = seq.p;
  const jumpRef = useRef(onJump);
  jumpRef.current = onJump;
  useEffect(() => {
    if (!active) return undefined;
    const onKey = (e) => {
      if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.target.closest?.('input, textarea, select, [contenteditable="true"]')) return;
      const key = e.key.toLowerCase();
      if (key !== 'j' && key !== 'l') return;
      const target = shuttle(clips, progressRef.current, key === 'l' ? 1 : -1);
      if (target == null) return;
      e.preventDefault();
      jumpRef.current(target);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [active, clips]);

  return (
    <section
      className={`es-hero${active ? '' : ' is-covered'}`}
      style={{ '--open': seq.openT.toFixed(4) }}
      aria-labelledby="es-hero-title"
      aria-keyshortcuts="J L"
      inert={active ? undefined : ''}
    >
      <h1 id="es-hero-title" className="es-sr">Dollar Creative Lab</h1>

      <div className="es-top" aria-hidden="true">
        <span><i className="es-rec" /> Program — Seq. 01</span>
        <span className="es-keys"><kbd>J</kbd><kbd>L</kbd> Shuttle</span>
        <b>{timecode(seq.p)}</b>
      </div>

      <div className="es-monitor-slot" ref={slotRef}>
        <ProgramMonitor seq={seq} clips={clips} fit={fit} active={active} reducedMotion={reducedMotion} scrubEffects={scrubEffects} onOpen={onOpen} />
      </div>

      <SequenceTimeline seq={seq} clips={clips} waves={waves} onJump={onJump} />

      <p className="es-sr" aria-live="polite">{seq.clip ? `Now showing ${seq.clip.name}` : ''}</p>
    </section>
  );
}
