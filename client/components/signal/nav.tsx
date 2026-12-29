'use client';

import { useEffect, useRef, useState } from 'react';
import { FaGithub } from 'react-icons/fa';
import { CortexLogo } from '@/components/brand/cortex-logo';
import { GITHUB_REPO_URL } from '../blueprint/data';
import type { InstallTarget } from '../blueprint/live-data';
import s from './signal.module.css';

export const LINKS = [
  ['#trace', 'How it works'],
  ['#score', 'Risk score'],
  ['#accuracy', 'Accuracy'],
  ['#source', 'Source'],
  ['#faq', 'Questions'],
] as const;

export function Nav({ installTarget }: { installTarget: InstallTarget }) {
  const [solid, setSolid] = useState(false);
  const [open, setOpen] = useState(false);
  const toggle = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    const on = () => setSolid(window.scrollY > 24);
    on();
    window.addEventListener('scroll', on, { passive: true });
    return () => window.removeEventListener('scroll', on);
  }, []);

  useEffect(() => {
    if (!open) return;
    const key = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      setOpen(false);
      toggle.current?.focus();
    };
    const wide = window.matchMedia('(min-width: 901px)');
    const close = () => setOpen(false);
    window.addEventListener('keydown', key);
    wide.addEventListener('change', close);
    return () => {
      window.removeEventListener('keydown', key);
      wide.removeEventListener('change', close);
    };
  }, [open]);

  return (
    <header className={s.nav} data-solid={solid || open}>
      <a href="#top" className={s.brand} aria-label="Cortex, back to top"><CortexLogo /></a>
      <nav id="site-menu" aria-label="Main" data-open={open}>
        {LINKS.map(([href, label]) => <a key={href} href={href} onClick={() => setOpen(false)}>{label}</a>)}
        <a href="/dashboard" className={s.onlySmall}>Dashboard</a>
      </nav>
      <div className={s.navEnd}>
        <a href={GITHUB_REPO_URL} target="_blank" rel="noreferrer" className={s.navIcon} aria-label="Cortex on GitHub"><FaGithub size={21} aria-hidden /></a>
        <a href="/dashboard" className={s.onlyWide}>Dashboard</a>
        <a className={s.navButton} href={installTarget.href} {...(installTarget.external ? { target: '_blank', rel: 'noreferrer' } : {})}>Get started</a>
        <button ref={toggle} type="button" className={s.menu} aria-expanded={open} aria-controls="site-menu" onClick={() => setOpen((o) => !o)}>
          <span aria-hidden /><span className={s.srOnly}>{open ? 'Close menu' : 'Open menu'}</span>
        </button>
      </div>
    </header>
  );
}
