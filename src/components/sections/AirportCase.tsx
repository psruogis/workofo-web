import { withSwedish } from '../../lib/swedish/react';
import { useEffect, useRef } from 'react';

/**
 * Anonymized airport ground-handling case.
 * Contained card that expands to full-bleed on scroll (Zendesk-style).
 * No identifiable customer imagery until approved.
 */
const VIDEO_SRC: string | null = null;

export default function AirportCase() {
  const rootRef = useRef<HTMLElement>(null);

  useEffect(() => {
    const el = rootRef.current;
    if (!el) return;

    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let ticking = false;

    const update = () => {
      ticking = false;
      const rect = el.getBoundingClientRect();
      const vh = window.innerHeight || 1;
      const desktop = window.matchMedia('(min-width: 961px)').matches;

      let progress: number;
      if (reduce) {
        progress = rect.top < vh * (desktop ? 0.42 : 0.55) ? 1 : 0;
      } else {
        const start = vh * (desktop ? 0.58 : 0.82);
        const end = vh * (desktop ? 0.16 : 0.28);
        progress = (start - rect.top) / (start - end);
        progress = Math.min(1, Math.max(0, progress));
      }

      el.style.setProperty('--expand', progress.toFixed(4));
      el.classList.toggle('is-expanded', progress > 0.92);
    };

    const onScroll = () => {
      if (ticking) return;
      ticking = true;
      window.requestAnimationFrame(update);
    };

    update();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
    };
  }, []);

  return (
    <section
      ref={rootRef}
      id="airport-case"
      className="airport-case"
      aria-labelledby="airport-case-heading"
      style={{ ['--expand' as string]: '0' }}
    >
      <div className="airport-case__shell">
        <div className="airport-case__inner">
          <div className="airport-case__media" data-reveal>
            {VIDEO_SRC ? (
              <video className="airport-case__video" controls playsInline preload="metadata">
                <source src={VIDEO_SRC} type="video/mp4" />
              </video>
            ) : (
              <div className="airport-case__still airport-case__still--blank">
                <span className="airport-case__brand" aria-hidden="true">
                  <img src="/workofo-logo.png?v=5" alt="" width="168" height="25" decoding="async" />
                </span>
                <p className="airport-case__soon">Case film coming soon</p>
              </div>
            )}
          </div>

          <div className="airport-case__copy" data-reveal>
            <p className="t-overline airport-case__eyebrow">Case study</p>
            <h2 id="airport-case-heading" data-split>
              A ground handling company at a Nordic airport
            </h2>
            <p className="lede airport-case__lede">
              Staffing matched to passenger demand across terminals.
            </p>

            <blockquote className="airport-case__quote">
              <p>
                “We plan shifts to the terminal’s actual traffic, not last week’s template.”
              </p>
            </blockquote>

            <ul className="airport-case__results">
              <li>
                <strong>~12%</strong>
                <span>effective capacity</span>
              </li>
              <li>
                <strong>15 min</strong>
                <span>demand intervals</span>
              </li>
              <li>
                <strong>Fewer</strong>
                <span>last-minute changes</span>
              </li>
            </ul>
          </div>
        </div>
      </div>
    </section>
  );
}

export const SwedishAirportCase = withSwedish(AirportCase, 'home');
