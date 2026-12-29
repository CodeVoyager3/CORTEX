'use client';

import { useEffect, useRef, type PointerEvent } from 'react';
import { prefersReducedMotion, Scramble, useBooted } from './fx';
import s from './signal.module.css';
import type { InstallTarget } from '../blueprint/live-data';

export function Hero({ installTarget }: { installTarget: InstallTarget }) {
  const film = useRef<HTMLVideoElement | null>(null);
  const ready = useBooted();

  useEffect(() => {
    const v = film.current;
    if (!v || !ready || prefersReducedMotion()) return;
    v.currentTime = 0;
    v.play().catch(() => {});
  }, [ready]);

  // the cursor sets the pace of the film
  const pace = (e: PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    if (film.current) film.current.playbackRate = 0.5 + ((e.clientX - r.left) / r.width) * 1.1;
  };

  return (
    <section className={s.hero} id="top">
      <div className={s.scene} onPointerMove={pace} onPointerLeave={() => film.current && (film.current.playbackRate = 1)}>
        <video
          ref={film}
          data-hero-film
          src="/hero/cheetah.mp4"
          poster="/hero/cheetah.jpg"
          muted
          loop
          playsInline
          preload="auto"
          aria-label="A sprinting cheetah with a motion track and a trail of characters behind it"
        />
      </div>
      <div className={s.heroPanel}>
        <h1 className={s.serif}>Change Intelligence.</h1>
        <div>
          <p className={s.heroCopy}>
            <Scramble text="Following each pull request through your codebase, Cortex locks onto what depends on the change and checks your own rules before you merge." />
          </p>
          <div className={s.actions}>
            <a className={s.button} href={installTarget.href} {...(installTarget.external ? { target: '_blank', rel: 'noreferrer' } : {})}>
              Continue with GitHub
            </a>
            <a className={s.textLink} href="#trace">See an example</a>
          </div>
        </div>
        <ul className={s.meta}>
          <li>PULL REQUEST REVIEW</li>
          <li>TYPESCRIPT + JAVASCRIPT</li>
        </ul>
      </div>
    </section>
  );
}
