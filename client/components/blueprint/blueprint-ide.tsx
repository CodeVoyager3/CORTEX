'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { ChevronDown, ChevronRight, FileCode2, FileJson, FileText, Folder, Search, X } from 'lucide-react';
import { IDE_REPO_FILES, CORTEXRC_SNIPPET } from './data';

gsap.registerPlugin(ScrollTrigger);

function colorizeLine(line: string): string {
  if (line.startsWith('#')) return 'text-[#7DD3FC] font-medium';
  if (line.trim().startsWith('//') || line.startsWith('>')) return 'text-[#8E8C84]';
  if (line.includes('`') || line.includes("'") || line.includes('"')) return 'text-[#E8C47C]';
  if (/^\s*(export|import|const|for|if|else|return|function|async|await)\b/.test(line)) {
    return 'text-[#F1EEE7]';
  }
  return 'text-[#CFCBC1]';
}

const FOLDERS = ['PULL REQUEST', 'SRC / CART', 'SRC / CHECKOUT'];

export function BlueprintIde() {
  const [engineTab, setEngineTab] = useState<'shop' | 'comment'>('shop');
  const [activeFileId, setActiveFileId] = useState<string>('pr-comment');
  const [openFolders, setOpenFolders] = useState<Record<string, boolean>>({
    'PULL REQUEST': true,
    'SRC / CART': true,
    'SRC / CHECKOUT': true,
  });
  const [terminalOpen, setTerminalOpen] = useState(true);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [paletteQuery, setPaletteQuery] = useState('');
  const [termInput, setTermInput] = useState('');
  const [termHistory, setTermHistory] = useState<Array<{ cmd: string; out: string }>>([
    {
      cmd: 'cortex check --pr 14 # example shop app',
      out: 'risk 46/100 (moderate) · 3 files · 2 direct · 1 two-step · 1 rule finding',
    },
  ]);
  const termEndRef = useRef<HTMLDivElement | null>(null);
  const ideSectionRef = useRef<HTMLElement | null>(null);
  const ideTrackRef = useRef<HTMLDivElement | null>(null);
  const ideShellRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const track = ideTrackRef.current;
    const shell = ideShellRef.current;
    if (!track || !shell) return;

    const mm = gsap.matchMedia();
    mm.add('(min-width: 1024px) and (prefers-reduced-motion: no-preference)', () => {
      // Entry expansion: inset rounded card -> full-bleed 100vw x 100svh
      gsap.fromTo(
        shell,
        { scale: 0.92, borderRadius: 12 },
        {
          scale: 1,
          borderRadius: 0,
          ease: 'none',
          scrollTrigger: {
            trigger: track,
            start: 'top 92%',
            end: 'top top',
            scrub: 0.35,
          },
        },
      );

      // Exit retraction: full-bleed -> subtly inset card before #showcase
      gsap.fromTo(
        shell,
        { scale: 1, borderRadius: 0 },
        {
          scale: 0.95,
          borderRadius: 10,
          ease: 'none',
          immediateRender: false,
          scrollTrigger: {
            trigger: track,
            start: 'bottom bottom',
            end: 'bottom 20%',
            scrub: 0.35,
          },
        },
      );

      // Hide floating checkerboard dock while IDE occupies full screen
      const dockTrigger = ScrollTrigger.create({
        trigger: track,
        start: 'top 8%',
        end: 'bottom 92%',
        onToggle: (self) => {
          window.dispatchEvent(
            new CustomEvent('cortex:ide-fullscreen', { detail: self.isActive }),
          );
        },
      });

      return () => {
        dockTrigger.kill();
        window.dispatchEvent(new CustomEvent('cortex:ide-fullscreen', { detail: false }));
      };
    });

    return () => mm.revert();
  }, []);

  const visibleFiles = useMemo(() => {
    if (engineTab === 'shop') return IDE_REPO_FILES;
    return IDE_REPO_FILES.filter((f) => f.engine === 'all');
  }, [engineTab]);

  const activeFile =
    visibleFiles.find((f) => f.id === activeFileId) ??
    IDE_REPO_FILES.find((f) => f.id === activeFileId) ??
    IDE_REPO_FILES[0]!;

  const paletteMatches = useMemo(() => {
    const q = paletteQuery.trim().toLowerCase();
    if (!q) return IDE_REPO_FILES;
    return IDE_REPO_FILES.filter(
      (f) => f.name.toLowerCase().includes(q) || f.path.toLowerCase().includes(q),
    );
  }, [paletteQuery]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((v) => !v);
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'j') {
        e.preventDefault();
        setTerminalOpen((v) => !v);
      } else if (e.key === 'Escape') {
        setPaletteOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const runCommand = (raw: string) => {
    const cmd = raw.trim();
    if (!cmd) return;
    if (cmd === 'clear') {
      setTermHistory([]);
      setTermInput('');
      return;
    }
    let out = `unknown command: ${cmd}. try: help, ls, cat .cortexrc.json, score, clear`;
    if (cmd === 'help') {
      out = 'commands: ls | cat .cortexrc.json | score | clear';
    } else if (cmd === 'ls') {
      out = IDE_REPO_FILES.map((f) => f.name.toLowerCase()).join('  ');
    } else if (cmd === 'cat .cortexrc.json') {
      out = CORTEXRC_SNIPPET;
      setActiveFileId('rules');
    } else if (cmd === 'score') {
      out = '+24 direct (2) + +6 two-step (1) + +12 files (3) + +25 rule (1) = 67 raw -> 46/100';
    }
    setTermHistory((prev) => [...prev.slice(-4), { cmd, out }]);
    setTermInput('');
    setTimeout(() => termEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }), 20);
  };

  const fileIcon = (id: string) => {
    if (id === 'rules') return <FileJson className="w-3.5 h-3.5 shrink-0 text-[#FF9100]" />;
    if (id === 'pr-comment') return <FileText className="w-3.5 h-3.5 shrink-0 text-[#8E8C84]" />;
    return <FileCode2 className="w-3.5 h-3.5 shrink-0 text-[#DEDEDE]" />;
  };

  return (
    <section
      ref={ideSectionRef}
      id="the-repo"
      className="relative bg-[#F1EEE7] text-[#232323] py-12 lg:py-20 lg:-scroll-mt-20 px-3 sm:px-6 lg:px-0"
    >
      <div ref={ideTrackRef} className="relative lg:h-[160svh] motion-reduce:lg:h-[100svh]">
        <div className="lg:sticky lg:top-0 lg:h-[100svh] w-full flex items-center justify-center">
          <div
            ref={ideShellRef}
            className="w-full lg:h-full flex flex-col rounded-[6px] lg:rounded-none overflow-hidden border border-black/20 lg:border-0 shadow-[0_30px_80px_-36px_rgba(0,0,0,0.45)] bg-[#1F1F1F] text-[#DEDEDE] will-change-transform"
          >
            {/* ─── Top IDE Bar (Exact Reference Pattern) ─── */}
            <div className="shrink-0 flex flex-wrap items-center justify-between gap-3 px-3 sm:px-4 h-11 bg-[#2B2B2B] border-b border-black/40 font-mono text-[11px] uppercase tracking-[0.05em]">
          {/* Engine switcher */}
          <div className="flex items-center bg-[#191919] rounded-[4px] p-0.5 border border-white/10">
            <button
              type="button"
              onClick={() => {
                setEngineTab('shop');
                setActiveFileId('pricing');
              }}
              className={`ca-focus px-2.5 py-1 rounded-[3px] transition-colors cursor-pointer ${
                engineTab === 'shop' ? 'bg-[#DEDEDE] text-[#191919] font-medium' : 'text-[#9E9C95] hover:text-white'
              }`}
            >
              SHOP APP
            </button>
            <button
              type="button"
              onClick={() => {
                setEngineTab('comment');
                setActiveFileId('pr-comment');
              }}
              className={`ca-focus px-2.5 py-1 rounded-[3px] transition-colors cursor-pointer ${
                engineTab === 'comment' ? 'bg-[#DEDEDE] text-[#191919] font-medium' : 'text-[#9E9C95] hover:text-white'
              }`}
            >
              PR COMMENT
            </button>
          </div>

          <span className="hidden md:inline text-[#B8B6AF] tracking-[0.08em]">
            SEE IT ON A PR.
          </span>

          {/* Shortcut triggers */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setTerminalOpen((v) => !v)}
              className="ca-focus px-2 py-1 rounded-[3px] bg-[#191919] border border-white/15 text-[#DEDEDE] hover:text-white hover:border-white/30 cursor-pointer"
            >
              Ctrl J
            </button>
            <button
              type="button"
              onClick={() => setPaletteOpen(true)}
              className="ca-focus inline-flex items-center gap-1.5 px-2 py-1 rounded-[3px] bg-[#191919] border border-white/15 text-[#DEDEDE] hover:text-white hover:border-white/30 cursor-pointer"
            >
              <Search className="w-3 h-3" />
              Ctrl K
            </button>
          </div>
        </div>

        {/* ─── Body: File Tree + Code Editor + Minimap ─── */}
        <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-[268px_1fr] min-h-[460px] lg:min-h-0">
          {/* Left File Tree */}
          <aside className="bg-[#1C1C1C] border-b lg:border-b-0 lg:border-r border-white/[0.08] font-mono text-[11px] uppercase tracking-[0.03em] overflow-y-auto max-h-[220px] lg:h-full lg:max-h-none">
            {FOLDERS.map((folder) => {
              const items = visibleFiles.filter((f) => f.folder === folder);
              if (items.length === 0) return null;
              const isOpen = openFolders[folder];
              return (
                <div key={folder}>
                  <button
                    type="button"
                    onClick={() => setOpenFolders((prev) => ({ ...prev, [folder]: !prev[folder] }))}
                    className="w-full flex items-center gap-1.5 px-3 py-2 text-[#9E9C95] hover:text-white hover:bg-white/[0.04] cursor-pointer"
                  >
                    {isOpen ? <ChevronDown className="w-3 h-3 shrink-0" /> : <ChevronRight className="w-3 h-3 shrink-0" />}
                    <Folder className="w-3 h-3 shrink-0 opacity-75" />
                    <span className="truncate">{folder}</span>
                  </button>
                  {isOpen && (
                    <div className="pb-1">
                      {items.map((file) => {
                        const active = file.id === activeFile.id;
                        return (
                          <button
                            key={file.id}
                            type="button"
                            onClick={() => setActiveFileId(file.id)}
                            className={`ca-focus w-full flex items-center gap-2 pl-7 pr-3 py-1.5 text-left transition-colors cursor-pointer ${
                              active
                                ? 'bg-white/[0.1] text-white'
                                : 'text-[#B5B3AC] hover:text-white hover:bg-white/[0.04]'
                            }`}
                          >
                            {fileIcon(file.id)}
                            <span className="truncate">{file.name}</span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </aside>

          {/* Right Editor Column */}
          <div className="flex flex-col min-w-0 min-h-0 lg:h-full bg-[#232323]">
            {/* Tab bar */}
            <div className="shrink-0 flex items-center justify-between px-4 h-9 bg-[#1E1E1E] border-b border-white/[0.07] font-mono text-[11px] uppercase tracking-[0.04em]">
              <span className="text-white truncate">{activeFile.name}</span>
              <span className="text-[#7E7C75] hidden sm:inline truncate ml-3">
                {activeFile.path}
              </span>
            </div>

            {/* Code + right-side minimap */}
            <div className="flex-1 min-h-[300px] lg:min-h-0 flex overflow-hidden">
              <div className="flex-1 overflow-auto p-4 sm:p-5 font-mono text-[12.5px] leading-[1.72]">
                {activeFile.lines.map((line, idx) => (
                  <div key={`${activeFile.id}-${idx}`} className="flex min-w-max">
                    <span className="w-9 shrink-0 select-none text-right pr-4 text-[#6B6962] tabular-nums">
                      {idx + 1}
                    </span>
                    <span className={`whitespace-pre ${colorizeLine(line)}`}>
                      {line || ' '}
                    </span>
                  </div>
                ))}
              </div>

              {/* Miniature vertical code-density minimap matching reference */}
              <div
                aria-hidden="true"
                className="hidden md:flex flex-col gap-[3px] w-[72px] shrink-0 p-2.5 bg-[#1D1D1D] border-l border-white/[0.06] overflow-hidden select-none"
              >
                {activeFile.lines.map((line, idx) => {
                  const pct = Math.min(100, Math.max(8, line.length * 1.45));
                  const barBg = line.startsWith('#')
                    ? 'rgba(125,211,252,0.45)'
                    : line.includes('`') || line.includes("'")
                    ? 'rgba(232,196,124,0.42)'
                    : 'rgba(222,222,222,0.22)';
                  return (
                    <div
                      key={idx}
                      className="h-[2px] rounded-full"
                      style={{
                        width: line.trim() ? `${pct}%` : '0%',
                        backgroundColor: barBg,
                      }}
                    />
                  );
                })}
              </div>
            </div>

            {/* Bottom Interactive Terminal */}
            {terminalOpen && (
              <div className="shrink-0 border-t border-white/[0.1] bg-[#191919] font-mono text-[12px]">
                <div className="flex items-center justify-between px-4 h-8 border-b border-white/[0.06] text-[10px] uppercase tracking-[0.08em] text-[#9E9C95]">
                  <span>TERMINAL</span>
                  <div className="flex items-center gap-2">
                    {['ls', 'cat .cortexrc.json', 'score'].map((cmd) => (
                      <button
                        key={cmd}
                        type="button"
                        onClick={() => runCommand(cmd)}
                        className="hover:text-white cursor-pointer hidden sm:inline"
                      >
                        {cmd}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="p-4 space-y-2 max-h-[140px] lg:max-h-[168px] overflow-y-auto">
                  {termHistory.map((entry, idx) => (
                    <div key={idx} className="space-y-0.5">
                      <div className="text-[#8E8C84]">
                        ~/shop-app <span className="text-white">&gt;</span>{' '}
                        <span className="text-[#FF9100]">{entry.cmd}</span>
                      </div>
                      <div className="text-[#DEDEDE] break-all pl-2">{entry.out}</div>
                    </div>
                  ))}
                  <div ref={termEndRef} />

                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      runCommand(termInput);
                    }}
                    className="flex items-center gap-2 text-[#8E8C84]"
                  >
                    <span className="shrink-0">
                      ~/shop-app <span className="text-white">&gt;</span>
                    </span>
                    <input
                      type="text"
                      value={termInput}
                      onChange={(e) => setTermInput(e.target.value)}
                      placeholder="try: ls, cat .cortexrc.json, score, clear"
                      aria-label="Interactive example terminal"
                      className="flex-1 min-w-0 bg-transparent text-[#F1EEE7] placeholder:text-[#66645E] outline-none"
                    />
                  </form>
                </div>
              </div>
            )}
          </div>
        </div>
            {/* Bottom Status Bar (Reference Match) */}
            <div className="shrink-0 h-8 bg-[#181818] border-t border-white/[0.08] px-4 flex items-center justify-between gap-4 font-mono text-[10.5px] uppercase tracking-[0.06em] text-[#9E9C95]">
              <span className="truncate">EXAMPLE PULL REQUEST · SHOP APP</span>
              <span className="hidden sm:inline truncate">
                RISK 46 OF 100 · 3 AFFECTED FILES · 1 RULE FINDING
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Ctrl+K Quick Open Modal */}
      {paletteOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Open repository file"
          className="fixed inset-0 z-[70] bg-black/60 backdrop-blur-[2px] flex items-start justify-center pt-24 px-4"
          onClick={() => setPaletteOpen(false)}
        >
          <div
            className="w-full max-w-[520px] bg-[#191919] text-[#F1EEE7] border border-white/15 rounded-[6px] shadow-2xl overflow-hidden font-mono"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-2.5 px-4 py-3 border-b border-white/10">
              <Search className="w-4 h-4 text-[#8E8C84]" />
              <input
                type="text"
                autoFocus
                value={paletteQuery}
                onChange={(e) => setPaletteQuery(e.target.value)}
                placeholder="Jump to file..."
                className="flex-1 bg-transparent text-[13px] text-white outline-none placeholder:text-[#7E7C75]"
              />
              <button
                type="button"
                onClick={() => setPaletteOpen(false)}
                aria-label="Close file picker"
                className="text-[#8E8C84] hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="max-h-[280px] overflow-y-auto p-1.5">
              {paletteMatches.map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => {
                    setActiveFileId(f.id);
                    setPaletteOpen(false);
                    setPaletteQuery('');
                  }}
                  className="w-full flex items-center justify-between gap-3 px-3 py-2 rounded-[4px] hover:bg-white/[0.08] text-left text-[12px] cursor-pointer"
                >
                  <span className="inline-flex items-center gap-2 text-white">
                    {fileIcon(f.id)}
                    {f.name}
                  </span>
                  <span className="text-[10.5px] text-[#8E8C84] truncate">{f.path}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
