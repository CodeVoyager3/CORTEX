import type { InstallTarget } from '../blueprint/live-data';
import { Film } from './film';
import s from './signal.module.css';

export function Hero({ installTarget }: { installTarget: InstallTarget }) {
  return (
    <section className={s.hero} id="top" data-hero>
      <Film />
      <div className={s.heroPanel}>
        <h1 className={s.serif}>Know what a change can break before you merge it.</h1>
        <div data-hero-copy>
          <p className={s.heroCopy}>Cortex follows each pull request through your codebase, finds the code that depends on it and checks your own rules.</p>
          <div className={s.actions}>
            <a className={s.button} href={installTarget.href} {...(installTarget.external ? { target: '_blank', rel: 'noreferrer' } : {})}>Continue with GitHub</a>
            <a className={s.textLink} href="#trace">See a real example</a>
          </div>
        </div>
        <ul className={s.meta}>
          <li>For TypeScript and JavaScript</li>
          <li>Basic support for Python and C++</li>
        </ul>
      </div>
    </section>
  );
}
