import React from 'react';

// Full-screen "cut" between pages: a slate wipes across, names the destination,
// and wipes out the other side once the new page is mounted underneath it.
export default function CutTransition({ cut }) {
  if (!cut) return null;
  return (
    <div className={`cut-transition is-${cut.phase}`} aria-hidden="true" key={cut.id}>
      <div className="cut-slate">
        <span className="cut-meta">CUT TO</span>
        <strong className="cut-label">{cut.label}</strong>
        <span className="cut-meta cut-tc">{cut.timecode}</span>
      </div>
      <i className="cut-razor" />
    </div>
  );
}
