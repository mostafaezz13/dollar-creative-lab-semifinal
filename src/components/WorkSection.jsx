import React, { useState, useMemo, useRef } from 'react';
import useReveal from '../hooks/useReveal.js';
import useExitTransition from '../hooks/useExitTransition.js';
import SplitText from './SplitText.jsx';

// Catalogue titles repeat the client after a dash ("SHOFTAK FEN | Music Video — ARTIST");
// the index shows only the film's own name, in title case.
const cleanTitle = (title = '') => {
  const name = title.replace(/\.(mp4|mov)$/i, '').split(/\s[|—-]\s|\s{2,}\|/)[0].replace(/[\s.|]+$/, '').trim();
  return (name || '---').toLowerCase().replace(/(^|[\s-])(\p{L})/gu, (m, sep, ch) => sep + ch.toUpperCase());
};

export default function WorkSection({ projects, onProjectClick, onBack, onNext, onRowHover, scrollOffset = 0 }) {
  const [activeCategory, setActiveCategory] = useState('ALL');
  const [activeYear, setActiveYear] = useState('ALL');
  const sectionRef = useRef(null);
  const transition = useExitTransition(sectionRef, '.archive-row');
  const pendingFilters = useRef({category:'ALL',year:'ALL'});
  const changeFilters = patch => {
    onRowHover?.(null);
    const next={...pendingFilters.current,...patch};
    pendingFilters.current=next;
    transition(()=>{setActiveCategory(next.category);setActiveYear(next.year);});
  };

  // Legacy builds CAT/YEAR pills by splitting category on "/" only and
  // collecting years as strings (year list sorted descending numerically).
  const categories = useMemo(() => {
    const set = new Set();
    projects.forEach((p) => {
      if (p.category) {
        p.category.split('/').forEach((part) => {
          const t = part.trim().toUpperCase();
          if (t) set.add(t);
        });
      }
    });
    return ['ALL', ...Array.from(set).sort()];
  }, [projects]);

  const years = useMemo(() => {
    const set = new Set();
    projects.forEach((p) => {
      if (p.year) set.add(p.year.toString().trim());
    });
    return ['ALL', ...Array.from(set).sort((a, b) => Number(b) - Number(a))];
  }, [projects]);

  // Legacy match: category uses indexOf on the uppercase string, year exact.
  const filteredProjects = useMemo(() => {
    return projects.filter((p) => {
      const matchCat =
        activeCategory === 'ALL' ||
        (p.category && p.category.split('/').some(part => part.trim().toUpperCase() === activeCategory));
      const matchYear =
        activeYear === 'ALL' || (p.year && p.year.toString().trim() === activeYear);
      return matchCat && matchYear;
    });
  }, [projects, activeCategory, activeYear]);

  const inView = useReveal(sectionRef, '.archive-topbar, .archive-filter-col, .archive-row, .archive-footer', filteredProjects);

  return (
    <section
      id="archiveSection"
      ref={sectionRef}
      className="archive-section"
      aria-label="Project Archive"
      style={{ perspective: '1200px' }}
    >
      <div id="archiveInner" className="archive-inner">
        {/* Topbar */}
        <div className="archive-topbar">
          <div style={{ display: 'flex', alignItems: 'center', gap: '20px' }}>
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
            <div className="archive-topbar-title"><SplitText type="chars" inView={inView}>PROJECT ARCHIVE</SplitText></div>
          </div>
          <span className="archive-topbar-meta">Index — {years.length > 2 ? `${years.at(-1)} / ${years[1]}` : 'All years'} · {projects.length} films</span>
        </div>
        <h1 className="ed-work-title"><span className="visually-hidden">Selected Work</span><span aria-hidden="true">Selected <em>Work</em></span></h1>

        {/* Filter grid */}
        <div className="archive-filter-grid">
          <div className="archive-filter-col">
            <span className="filter-heading" id="catFilterLabel">CAT <span aria-hidden="true">↓</span><span className="visually-hidden">egory</span></span>
            <div className="filter-pills" id="catFilterList" role="group" aria-labelledby="catFilterLabel">
              {categories.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  className={`filter-btn${cat === activeCategory ? ' active' : ''}`}
                  aria-pressed={cat === activeCategory}
                  onClick={() => { changeFilters({category:cat}); }}
                >
                  {cat}
                </button>
              ))}
            </div>
          </div>

          <div className="archive-filter-spacer" />

          <div className="archive-filter-col archive-filter-col-right">
            <span className="filter-heading" id="yearFilterLabel">YEAR <span aria-hidden="true">↓</span></span>
            <div className="filter-pills filter-pills-right" id="yearFilterList" role="group" aria-labelledby="yearFilterLabel">
              {years.map((yr) => (
                <button
                  key={yr}
                  type="button"
                  className={`filter-btn${yr === activeYear ? ' active' : ''}`}
                  aria-pressed={yr === activeYear}
                  onClick={() => { changeFilters({year:yr}); }}
                >
                  {yr}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Rows */}
        <div className="archive-list-wrap" style={{ perspective: '1000px', transformStyle: 'preserve-3d' }}>
          <div id="archiveProjectList" className="archive-project-list">
            {filteredProjects.map((p, index) => {
              const num = filteredProjects.length - index;
              const idxStr = num < 10 ? `0${num}` : `${num}`;
              return (
                <div
                  key={p.id || index}
                  className="archive-row group transition-colors duration-200"
                  role="button"
                  tabIndex={0}
                  aria-label={`Play ${cleanTitle(p.title)}${p.client ? ` — ${p.client}` : ''}${p.year ? `, ${p.year}` : ''}`}
                  onKeyDown={event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); onProjectClick(p, event.currentTarget); } }}
                  onClick={event => { onRowHover?.(null); onProjectClick(p, event.currentTarget); }}
                  onPointerEnter={event => { if(event.pointerType!=='touch') onRowHover?.(p); }}
                  onPointerMove={event => { const r = event.currentTarget.getBoundingClientRect(); event.currentTarget.style.setProperty('--px', `${((event.clientX - r.left) / r.width * 100).toFixed(2)}%`); }}
                  onPointerLeave={() => onRowHover?.(null)}
                  onFocus={() => onRowHover?.(p)}
                  onBlur={() => onRowHover?.(null)}
                  style={{
                    transformStyle: 'preserve-3d'
                  }}
                >
                  <i className="row-scrub" aria-hidden="true" />
                  <div className="row-idx">{idxStr}</div>
                  <div className="row-thumb" aria-hidden="true">{p.poster && <img src={p.poster} alt="" loading="lazy" />}</div>
                  <div className="row-title">{cleanTitle(p.title)}</div>
                  <div className="row-client">{p.client || '---'}</div>
                  <div className="row-role">{p.role || p.category || '---'}</div>
                  <div className="row-year">{p.year || '----'}</div>
                </div>
              );
            })}
          </div>
          <p className="archive-count" role="status">
            {filteredProjects.length
              ? `${filteredProjects.length} ${filteredProjects.length === 1 ? 'film' : 'films'}${activeCategory !== 'ALL' || activeYear !== 'ALL' ? ` · ${[activeCategory, activeYear].filter((v) => v !== 'ALL').join(' · ').toLowerCase()}` : ''}`
              : ''}
          </p>
          {filteredProjects.length === 0 && (
            <div id="archiveEmptyState" className="archive-empty-state">
              <p>No films match {[activeCategory, activeYear].filter((v) => v !== 'ALL').join(' in ').toLowerCase() || 'these filters'}.</p>
              <button type="button" className="archive-reset" onClick={() => changeFilters({ category: 'ALL', year: 'ALL' })}>Show all films</button>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="archive-footer">
          <div className="archive-footer-copy">© DOLLAR CREATIVE LAB — POST PRODUCTION HOUSE</div>
        </div>
      </div>
    </section>
  );
}
