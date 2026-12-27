'use client';

import { useEffect, useState, type CSSProperties } from 'react';
import Link from 'next/link';
import { ArrowUpRight, Menu, Plus, X } from 'lucide-react';
import { CortexMark } from '@/components/brand/cortex-logo';
import { RollText } from './primitives';
import { GITHUB_REPO_URL } from './data';

const DOCK_ITEMS = [
  { id: 'features', label: 'FEATURES', href: '#features' },
  { id: 'the-repo', label: 'THE REPO', href: '#the-repo' },
  { id: 'showcase', label: 'SHOWCASE', href: '#showcase' },
  { id: 'engine', label: 'ENGINE', href: '#engine', dot: true },
  { id: 'faq', label: 'FAQ', href: '#faq' },
];

export function BlueprintNav() {
  const [activeId, setActiveId] = useState<string>('');
  const [mobileOpen, setMobileOpen] = useState(false);
  const [quickOpen, setQuickOpen] = useState(false);
  const [ideFullscreen, setIdeFullscreen] = useState(false);

  useEffect(() => {
    const onIdeFullscreen = (e: Event) => {
      setIdeFullscreen(Boolean((e as CustomEvent<boolean>).detail));
    };
    window.addEventListener('cortex:ide-fullscreen', onIdeFullscreen);

    const sectionIds = DOCK_ITEMS.map((i) => i.id);
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((e) => e.isIntersecting)
          .sort((a, b) => b.intersectionRatio - a.intersectionRatio);
        if (visible[0]?.target?.id) {
          setActiveId(visible[0].target.id);
        } else if (window.scrollY < window.innerHeight * 0.6) {
          setActiveId('');
        }
      },
      { rootMargin: '-25% 0px -45% 0px', threshold: [0.05, 0.25, 0.5] },
    );

    for (const id of sectionIds) {
      const el = document.getElementById(id);
      if (el) observer.observe(el);
    }

    return () => {
      window.removeEventListener('cortex:ide-fullscreen', onIdeFullscreen);
      observer.disconnect();
    };
  }, []);

  return (
    <>
      {/* ─── Centered Floating Checkerboard Dock (Matches Reference Header) ─── */}
      <header
        className={`pointer-events-none fixed inset-x-0 top-0 z-50 flex justify-start p-3 sm:p-4 lg:justify-center transition-[transform,opacity] duration-300 ease-[cubic-bezier(0.23,1,0.32,1)] ${
          ideFullscreen ? 'lg:-translate-y-24 lg:opacity-0 lg:pointer-events-none' : ''
        }`}
      >
        <nav aria-label="Primary" className="pointer-events-auto">
          <div className="ca-checker-dock ca-boot-dock-shell rounded-[8px] p-[6px] sm:p-[7px] shadow-[0_14px_34px_-12px_rgba(0,0,0,0.55)] ring-1 ring-black">
            {/* Desktop bar */}
            <div className="hidden lg:flex items-center rounded-[4px] bg-[#232323] px-1.5 py-1 ring-1 ring-white/10">
              <ul className="flex items-center gap-0.5 font-mono text-[11.5px] uppercase tracking-[0.04em]">
                <li
                  className="ca-boot-dock-item mr-1.5"
                  style={{ '--boot-i': 0 } as CSSProperties}
                >
                  <Link
                    href="/"
                    aria-label="CORTEX Home"
                    className="ca-focus flex items-center justify-center size-8 rounded-[3px] bg-white/[0.06] text-white hover:bg-white/[0.12] transition-colors"
                  >
                    <CortexMark className="size-4 text-white" strokeWidth={3.6} />
                  </Link>
                </li>

                {DOCK_ITEMS.map((item, idx) => {
                  const active = activeId === item.id;
                  return (
                    <li
                      key={item.id}
                      className="ca-boot-dock-item relative shrink-0"
                      style={{ '--boot-i': idx + 1 } as CSSProperties}
                    >
                      <a
                        href={item.href}
                        className={`ca-roll-trigger ca-focus relative inline-flex items-center px-3 h-8 rounded-[3px] transition-colors ${
                          active
                            ? 'bg-white/[0.14] text-white'
                            : 'text-[#DEDEDE] hover:text-white hover:bg-white/[0.07]'
                        }`}
                      >
                        <RollText text={item.label} />
                        {item.dot && (
                          <span
                            aria-hidden="true"
                            className="relative ml-1.5 size-[5px] inline-flex items-center justify-center"
                          >
                            <span className="ca-status-ping absolute inset-0 rounded-full bg-[#FF9100]" />
                            <span className="relative size-[5px] rounded-full bg-[#FF9100]" />
                          </span>
                        )}
                      </a>
                    </li>
                  );
                })}

                <li
                  className="ca-boot-dock-item ml-1 shrink-0 border-l border-white/10 pl-1.5"
                  style={{ '--boot-i': DOCK_ITEMS.length + 1 } as CSSProperties}
                >
                  <Link
                    href="/dashboard"
                    className="ca-roll-trigger ca-focus inline-flex items-center px-3 h-8 rounded-[3px] bg-[#F1EEE7] text-[#232323] font-medium hover:bg-white transition-colors"
                  >
                    <RollText text="DASHBOARD" />
                  </Link>
                </li>
              </ul>
            </div>

            {/* Mobile capsule */}
            <div className="lg:hidden font-mono text-[11.5px] uppercase tracking-[0.05em]">
              <div className="flex flex-col rounded-[4px] bg-[#232323] ring-1 ring-white/10 min-w-[168px] overflow-hidden">
                <div className="flex items-center justify-between gap-3 px-2 py-1.5">
                  <Link
                    href="/"
                    aria-label="CORTEX Home"
                    className="flex items-center gap-2 text-white"
                  >
                    <CortexMark className="size-4 text-white" strokeWidth={3.6} />
                    <span className="text-[11px] font-medium tracking-[0.06em]">CORTEX</span>
                  </Link>
                  <button
                    type="button"
                    onClick={() => setMobileOpen((v) => !v)}
                    aria-expanded={mobileOpen}
                    aria-label="Toggle menu"
                    className="ca-focus inline-flex items-center gap-1.5 px-2 py-1 rounded-[3px] bg-white/[0.08] text-white cursor-pointer"
                  >
                    <span>{mobileOpen ? 'CLOSE' : 'MENU'}</span>
                    {mobileOpen ? <X className="w-3 h-3" /> : <Menu className="w-3 h-3" />}
                  </button>
                </div>

                {mobileOpen && (
                  <div className="border-t border-white/10 p-1.5 flex flex-col gap-0.5">
                    {DOCK_ITEMS.map((item) => (
                      <a
                        key={item.id}
                        href={item.href}
                        onClick={() => setMobileOpen(false)}
                        className="flex items-center justify-between px-2.5 py-2 rounded-[3px] text-[#DEDEDE] hover:text-white hover:bg-white/[0.08]"
                      >
                        <span>{item.label}</span>
                        {item.dot && (
                          <span className="size-[5px] rounded-full bg-[#FF9100]" aria-hidden />
                        )}
                      </a>
                    ))}
                    <div className="mt-1 pt-1 border-t border-white/10 flex flex-col gap-1">
                      <Link
                        href="/login"
                        onClick={() => setMobileOpen(false)}
                        className="px-2.5 py-2 rounded-[3px] text-[#DEDEDE] hover:bg-white/[0.08]"
                      >
                        SIGN IN
                      </Link>
                      <Link
                        href="/dashboard"
                        onClick={() => setMobileOpen(false)}
                        className="px-2.5 py-2 rounded-[3px] bg-[#F1EEE7] text-[#232323] font-medium text-center"
                      >
                        OPEN DASHBOARD
                      </Link>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </nav>
      </header>

      {/* ─── Fixed Bottom-Right Quick Action Badge (Matches Reference) ─── */}
      <div
        className="ca-boot-fade fixed bottom-4 right-4 z-40 flex flex-col items-end gap-2"
        style={{ '--boot-delay': '640ms' } as CSSProperties}
      >
        {quickOpen && (
          <div className="w-[216px] bg-[#191919] text-[#F1EEE7] border border-white/15 rounded-[4px] p-2 shadow-xl font-mono text-[11px] uppercase tracking-[0.05em]">
            <div className="px-2 py-1.5 text-[10px] text-[#8E8C84] border-b border-white/10 mb-1">
              Quick Actions
            </div>
            <Link
              href="/dashboard"
              onClick={() => setQuickOpen(false)}
              className="flex items-center justify-between px-2 py-2 rounded-[3px] hover:bg-white/[0.08] text-white"
            >
              <span>Open Dashboard</span>
              <span className="size-1.5 rounded-full bg-[#FF9100]" />
            </Link>
            <Link
              href="/login"
              onClick={() => setQuickOpen(false)}
              className="flex items-center justify-between px-2 py-2 rounded-[3px] hover:bg-white/[0.08] text-[#DEDEDE]"
            >
              <span>Sign In</span>
            </Link>
            <a
              href={GITHUB_REPO_URL}
              target="_blank"
              rel="noreferrer"
              onClick={() => setQuickOpen(false)}
              className="flex items-center justify-between px-2 py-2 rounded-[3px] hover:bg-white/[0.08] text-[#DEDEDE]"
            >
              <span>GitHub Repo</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </a>
          </div>
        )}

        <div className="flex flex-col items-end gap-1.5">
          <Link
            href="/dashboard"
            className="ca-focus hidden sm:inline-flex px-2.5 py-1 bg-[#DEDEDE] text-[#232323] border border-black/15 rounded-[2px] font-mono text-[10px] uppercase tracking-[0.08em] hover:bg-white transition-colors shadow-sm"
          >
            OPEN APP
          </Link>
          <button
            type="button"
            onClick={() => setQuickOpen((v) => !v)}
            aria-expanded={quickOpen}
            aria-label={quickOpen ? 'Close quick actions' : 'Open quick actions'}
            className="ca-focus size-11 bg-[#F1EEE7] text-[#232323] border border-black/15 rounded-[3px] inline-flex items-center justify-center hover:bg-white transition-colors shadow-md cursor-pointer"
          >
            {quickOpen ? <X className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
          </button>
        </div>
      </div>
    </>
  );
}
