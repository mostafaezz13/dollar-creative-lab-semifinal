import React, { useEffect, useRef, useState } from 'react';
import CardTunnel from './CardTunnel.jsx';
import useReducedMotion from '../hooks/useReducedMotion.js';
import { webglAvailable } from '../three/webgl.js';

// `?tunnel=css` keeps the original CSS tunnel for comparison or debugging.
const forceCss = () => typeof location !== 'undefined' && new URLSearchParams(location.search).get('tunnel') === 'css';

export default function TunnelWorld(props) {
  const [webgl, setWebgl] = useState(() => !forceCss() && webglAvailable());
  if (!webgl) return <CardTunnel {...props} />;
  return <WebGLTunnel {...props} onFailure={() => setWebgl(false)} />;
}

function WebGLTunnel({ cards, cameraZ, maxZ, onCardClick, paused = false, covered = false, ready = true, mobileMode = false, onFailure }) {
  const reducedMotion = useReducedMotion();
  const canvasRef = useRef(null);
  const engineRef = useRef(null);
  const hitsRef = useRef([]);
  const boxesRef = useRef([]);
  const interactive = !paused && cameraZ < maxZ;

  const latest = useRef({});
  latest.current = { cards, cameraZ, maxZ, paused, covered, ready, onFailure };

  // Projected click targets: written straight to the buttons, only when they move.
  const applyLayout = geometry => {
    geometry.forEach((box, i) => {
      const button = hitsRef.current[i];
      if (!button) return;
      const previous = boxesRef.current[i];
      if (!box) {
        if (previous !== null) { button.style.visibility = 'hidden'; button.tabIndex = -1; boxesRef.current[i] = null; }
        return;
      }
      if (previous && Math.abs(previous.left - box.left) < .5 && Math.abs(previous.top - box.top) < .5
        && Math.abs(previous.width - box.width) < .5 && Math.abs(previous.height - box.height) < .5) return;
      boxesRef.current[i] = box;
      button.tabIndex = 0;
      Object.assign(button.style, {
        visibility: 'visible', left: `${box.left}px`, top: `${box.top}px`,
        width: `${box.width}px`, height: `${box.height}px`, clipPath: `polygon(${box.polygon})`
      });
    });
  };

  useEffect(() => {
    let cancelled = false;
    let cleanup = () => {};
    const fail = error => {
      console.warn('WebGL tunnel unavailable; using the CSS tunnel.', error);
      if (!cancelled) latest.current.onFailure();
    };
    // three.js loads in its own chunk while the opening sequence plays.
    import('../three/TunnelEngine.js').then(({ default: TunnelEngine }) => {
      if (cancelled || !canvasRef.current) return;
      let engine;
      try {
        engine = new TunnelEngine(canvasRef.current, {
          mobile: mobileMode,
          reducedMotion,
          onContextLost: () => latest.current.onFailure(),
          onLayout: applyLayout
        });
      } catch (error) {
        fail(error);
        return;
      }
      engineRef.current = engine;
      const { cards: currentCards, ...state } = latest.current;
      engine.setCards(currentCards);
      engine.setState(state);
      const resize = () => engine.resize();
      const move = event => {
        if (event.pointerType && event.pointerType !== 'mouse') return;
        engine.setPointer((event.clientX / innerWidth) * 2 - 1, -((event.clientY / innerHeight) * 2 - 1));
      };
      addEventListener('resize', resize);
      addEventListener('pointermove', move, { passive: true });
      cleanup = () => {
        removeEventListener('resize', resize);
        removeEventListener('pointermove', move);
        engine.dispose();
        engineRef.current = null;
        boxesRef.current = [];
      };
    }).catch(fail);
    return () => { cancelled = true; cleanup(); };
    // The engine is rebuilt only when the device class or motion preference changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mobileMode, reducedMotion]);

  useEffect(() => {
    engineRef.current?.setCards(cards);
    boxesRef.current = [];
  }, [cards, mobileMode, reducedMotion]);

  useEffect(() => {
    engineRef.current?.setState({ cameraZ, maxZ, paused, covered, ready });
  });

  // A "play" lens follows the pointer while it is over a frame (mouse only).
  const cursorRef = useRef(null);
  const cursorState = useRef({ x: 0, y: 0, tx: 0, ty: 0, raf: 0, on: false });
  const moveCursor = (active, event) => {
    const el = cursorRef.current;
    const st = cursorState.current;
    if (!el || mobileMode || (event && event.pointerType && event.pointerType !== 'mouse')) return;
    if (event?.clientX !== undefined) { st.tx = event.clientX; st.ty = event.clientY; }
    if (active && !st.on) { st.x = st.tx; st.y = st.ty; }
    st.on = active;
    el.classList.toggle('is-active', active);
    if (reducedMotion) { el.style.transform = `translate3d(${st.tx}px,${st.ty}px,0)`; return; }
    if (st.raf) return;
    const step = () => {
      st.x += (st.tx - st.x) * .22;
      st.y += (st.ty - st.y) * .22;
      el.style.transform = `translate3d(${st.x}px,${st.y}px,0)`;
      st.raf = st.on || Math.abs(st.tx - st.x) + Math.abs(st.ty - st.y) > .5 ? requestAnimationFrame(step) : 0;
    };
    st.raf = requestAnimationFrame(step);
  };
  useEffect(() => () => {
    const st = cursorState.current;
    cancelAnimationFrame(st.raf);
    st.raf = 0;
  }, []);
  useEffect(() => { if (!interactive) moveCursor(false); });

  const hover = (i, active, event) => {
    if (event?.type?.startsWith('pointer')) moveCursor(active, event);
    const target = event?.currentTarget;
    let u = .5, v = .5;
    if (target && event.clientX !== undefined) {
      const rect = target.getBoundingClientRect();
      u = (event.clientX - rect.left) / Math.max(1, rect.width);
      v = (event.clientY - rect.top) / Math.max(1, rect.height);
    }
    engineRef.current?.setHover(i, active, u, v);
  };

  return (
    <>
      <div id="viewport" className="webgl-viewport" aria-hidden="true" style={{ pointerEvents: 'none', visibility: cameraZ > maxZ + innerHeight ? 'hidden' : 'visible' }}>
        <canvas ref={canvasRef} className="tunnel-canvas" />
      </div>
      <div className="card-hit-layer" aria-label="Project frames" style={{ visibility: interactive ? 'visible' : 'hidden' }} inert={!interactive ? '' : undefined}>
        {cards.map((card, i) => (
          <button
            key={card.idx}
            ref={button => { hitsRef.current[i] = button; }}
            className="card-hit-target" data-card-index={i}
            aria-label={`Play ${card.sub} — ${card.title}`}
            disabled={!interactive} tabIndex={-1}
            style={{ zIndex: cards.length - i, visibility: 'hidden' }}
            onClick={event => onCardClick(card, event.currentTarget)}
            onPointerEnter={event => hover(i, true, event)}
            onPointerMove={event => hover(i, true, event)}
            onPointerLeave={event => hover(i, false, event)}
            onFocus={() => hover(i, true)}
            onBlur={() => hover(i, false)}
          />
        ))}
      </div>
      <div ref={cursorRef} className="tunnel-cursor" aria-hidden="true"><span>PLAY<br />FILM</span></div>
    </>
  );
}
