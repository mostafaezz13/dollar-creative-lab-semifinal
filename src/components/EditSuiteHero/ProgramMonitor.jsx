import React, { useEffect, useRef, useState } from 'react';
import { clamp } from './sequence.js';
import { useMediaStatus, useScrubBlur } from './hooks.js';

// A point inside the stem of the D, so the push-through fills with footage.
const ZOOM_ORIGIN = '6.9% 50%';
const TITLE_FOOTAGE = '/color-study.mp4';

function MediaOffline({ name }) {
  return (
    <div className="es-offline" role="img" aria-label={`${name}: media offline`}>
      <div className="es-bars" aria-hidden="true">{Array.from({ length: 7 }, (_, i) => <i key={i} />)}</div>
      <span>Media offline</span>
    </div>
  );
}

function TitleCard({ seq, fallbackPoster, playing, reducedMotion }) {
  const videoRef = useRef(null);
  const [videoFailed, setVideoFailed] = useState(false);

  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    if (playing) v.play?.().catch(() => {});
    else v.pause?.();
  }, [playing, videoFailed]);

  const scale = reducedMotion ? 1 : 1 + 46 * Math.pow(seq.zoomT, 3);
  const opacity = reducedMotion ? 1 - seq.zoomT : (seq.zoomT > 0.92 ? clamp((1 - seq.zoomT) / 0.08) : 1);
  const matte = reducedMotion ? 1 : 1 - clamp((seq.zoomT - 0.18) / 0.4);

  return (
    <div className="es-title" style={{ opacity: seq.inTitle ? opacity : 0 }} aria-hidden="true">
      {videoFailed
        ? fallbackPoster && <img className="es-title-footage" src={fallbackPoster} alt="" />
        : <video ref={videoRef} className="es-title-footage" src={TITLE_FOOTAGE} poster={fallbackPoster} muted loop playsInline preload="auto" onError={() => setVideoFailed(true)} />}
      <div className="es-title-matte" style={{ opacity: matte }}>
        <img className="es-title-word" src="/brand/dollar-logo.png" alt="" style={{ transform: `scale(${scale})`, transformOrigin: ZOOM_ORIGIN }} />
      </div>
    </div>
  );
}

export default function ProgramMonitor({ seq, clips, fit, active, reducedMotion, scrubEffects, onOpen }) {
  const blurRef = useRef(null);
  const monitorRef = useRef(null);
  const [media, markMedia] = useMediaStatus();
  useScrubBlur(seq.p, blurRef, monitorRef, scrubEffects && !reducedMotion && active);

  const { clip, index, local, openT } = seq;
  const failed = clip && media[clip.id] === 'error';
  const transform = `translate3d(${fit.dx * openT}px, ${fit.dy * openT}px, 0) scale(${1 + (fit.s - 1) * openT})`;

  return (
    <div className="es-monitor" ref={monitorRef} style={{ transform }}>
      <svg className="es-defs" aria-hidden="true" focusable="false">
        <filter id="es-scrub" x="-10%" y="0" width="120%" height="100%"><feGaussianBlur ref={blurRef} stdDeviation="0 0" /></filter>
      </svg>

      {clips.map((c, i) => (
        <img
          key={c.id}
          className={`es-frame${i === index ? ' is-on' : ''}${media[c.id] === 'ok' ? ' is-loaded' : ''}`}
          src={c.project.poster}
          alt=""
          decoding="async"
          loading={i < 2 ? 'eager' : 'lazy'}
          onLoad={() => markMedia(c.id, 'ok')}
          onError={() => markMedia(c.id, 'error')}
          style={i === index && !reducedMotion ? { transform: `scale(${1.03 + local * 0.09})` } : undefined}
        />
      ))}
      {failed && <MediaOffline name={clip.name} />}

      <TitleCard seq={seq} fallbackPoster={clips[0]?.project.poster} playing={active && seq.inTitle} reducedMotion={reducedMotion} />

      {clip && !reducedMotion && <span key={clip.id} className="es-cut-flash" aria-hidden="true" />}

      <div className="es-safe" aria-hidden="true"><i /><i /><i /><i /></div>
      <div className="es-monitor-meta" aria-hidden="true">
        <span>{clip ? `${String(index + 1).padStart(2, '0')} — ${clip.name}` : 'Title'}</span>
        <span>{clip ? (clip.project.role || clip.project.category || '') : 'Dollar Creative Lab'}</span>
      </div>

      {clip && (
        <button type="button" className="es-open" aria-label={`Play ${clip.name}`} onClick={(e) => onOpen(clip.project, e.currentTarget)} tabIndex={active ? 0 : -1}>
          <span aria-hidden="true"><b>▶</b> Play film</span>
        </button>
      )}
    </div>
  );
}
