'use client';

import * as Dialog from '@radix-ui/react-dialog';
import { Braces, Check, FolderGit2, GitPullRequest, Layers, Play, Search, type LucideIcon } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useEffect, useId, useMemo, useState, type ReactNode } from 'react';
import { searchSymbols, type SymbolSummary } from '@/lib/api';
import styles from './dashboard.module.css';
import { PAGES } from './pages';
import { pullKey } from './pulls';
import { isReading, useWorkspace } from './workspace';

interface Item {
  id: string;
  group: string;
  icon: LucideIcon;
  label: string;
  detail?: string;
  run: () => void;
}

export function codeHref(symbol: string, repoId?: string, file?: string) {
  const params = new URLSearchParams({ symbol });
  if (repoId) params.set('in', repoId);
  if (file) params.set('file', file);
  return `/dashboard/code?${params}`;
}

/** Function names from the server, a moment after typing stops. */
export function useSymbolSearch(query: string, repoId?: string) {
  const [found, setFound] = useState<{ key: string; symbols: SymbolSummary[]; failed: boolean }>({ key: '', symbols: [], failed: false });
  const q = query.trim();
  const key = `${repoId ?? ''}:${q}`;
  const active = q.length >= 2;
  useEffect(() => {
    if (!active) return;
    const abort = new AbortController();
    const timer = setTimeout(() => {
      searchSymbols(q, repoId, abort.signal)
        .then((symbols) => setFound({ key, symbols: symbols.filter((s) => s.name.toLowerCase().includes(q.toLowerCase())), failed: false }))
        .catch(() => !abort.signal.aborted && setFound({ key, symbols: [], failed: true }));
    }, 140);
    return () => {
      clearTimeout(timer);
      abort.abort();
    };
  }, [active, q, repoId, key]);
  const ready = found.key === key;
  return { symbols: active && ready ? found.symbols : [], loading: active && !ready, failed: active && ready && found.failed };
}

interface FinderProps {
  label: string;
  placeholder: string;
  query: string;
  onQuery: (query: string) => void;
  items: Item[];
  note: string;
  onClose: () => void;
}

/** A search box with a list under it, driven entirely from the keyboard if you like. */
function Finder({ label, placeholder, query, onQuery, items, note, onClose }: FinderProps) {
  const id = useId();
  const [active, setActive] = useState(0);
  const index = Math.min(active, Math.max(0, items.length - 1));
  const choose = (item: Item | undefined) => {
    if (!item) return;
    onClose();
    item.run();
  };
  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.nativeEvent.isComposing) return;
    const step = e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0;
    if (step && items.length) {
      e.preventDefault();
      const next = (index + step + items.length) % items.length;
      setActive(next);
      document.getElementById(`${id}-${next}`)?.scrollIntoView({ block: 'nearest' });
    } else if (e.key === 'Enter') {
      e.preventDefault();
      choose(items[index]);
    }
  };

  return (
    <>
      <div className={styles.searchField}>
        <Search aria-hidden size={20} />
        <input
          autoFocus
          role="combobox"
          aria-expanded="true"
          aria-controls={id}
          aria-activedescendant={items.length ? `${id}-${index}` : undefined}
          aria-label={label}
          placeholder={placeholder}
          value={query}
          onChange={(e) => {
            onQuery(e.target.value);
            setActive(0);
          }}
          onKeyDown={onKeyDown}
          spellCheck={false}
          autoComplete="off"
        />
      </div>
      <div id={id} role="listbox" aria-label="Results" className={styles.found}>
        {items.map((item, i) => (
          <div key={item.id} role="presentation">
            {item.group && items[i - 1]?.group !== item.group && <p role="presentation">{item.group}</p>}
            {/* Keyboard use goes through the input, which tracks the active option. */}
            <div id={`${id}-${i}`} role="option" aria-selected={i === index} onMouseMove={() => i !== index && setActive(i)} onClick={() => choose(item)}>
              <item.icon aria-hidden size={17} />
              <span>{item.label}</span>
              {item.detail && <small>{item.detail}</small>}
            </div>
          </div>
        ))}
      </div>
      <p className={styles.foundNote} role="status">{note}</p>
    </>
  );
}

function Popup({ title, open, onOpenChange, children }: { title: string; open: boolean; onOpenChange: (open: boolean) => void; children: ReactNode }) {
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className={styles.overlay} />
        <Dialog.Content className={styles.search} aria-describedby={undefined}>
          <Dialog.Title className={styles.srOnly}>{title}</Dialog.Title>
          {children}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

function Results({ onClose }: { onClose: () => void }) {
  const router = useRouter();
  const { rows, repos, scope, setScope, checkPull } = useWorkspace();
  const [query, setQuery] = useState('');
  const { symbols, loading, failed } = useSymbolSearch(query, scope?.id);

  const items = useMemo<Item[]>(() => {
    const q = query.trim().toLowerCase();
    const go = (href: string) => () => router.push(href);
    const has = (...text: Array<string | null>) => text.some((t) => t?.toLowerCase().includes(q));
    const number = /^#?(\d{1,7})$/.exec(q)?.[1];
    const list: Item[] = [];

    const pulls = rows.filter((r) => (number ? String(r.number).startsWith(number) : has(r.title, r.author)));
    for (const row of pulls.slice(0, q ? 7 : 5)) {
      list.push({
        id: `pull-${row.key}`,
        group: q ? 'Pull requests' : 'Recent pull requests',
        icon: GitPullRequest,
        label: row.title,
        detail: `${row.repo.name} #${row.number}`,
        run: row.review
          ? go(`/dashboard/review/${row.review.id}`)
          : () => {
              void checkPull(row.repo, row.number);
              router.push('/dashboard');
            },
      });
    }
    if (number && scope && !rows.some((r) => r.key === pullKey(scope.id, Number(number)))) {
      list.push({
        id: 'check',
        group: 'Pull requests',
        icon: Play,
        label: `Check pull request #${number}`,
        detail: scope.name,
        run: () => {
          void checkPull(scope, Number(number));
          router.push('/dashboard');
        },
      });
    }
    for (const s of symbols.slice(0, 8)) {
      list.push({
        id: `symbol-${s.repositoryId}-${s.filePath}-${s.name}`,
        group: 'Code',
        icon: Braces,
        label: s.name,
        detail: s.filePath,
        run: go(codeHref(s.name, s.repositoryId, s.filePath)),
      });
    }
    if (q) {
      for (const repo of repos.filter((r) => has(`${r.owner}/${r.name}`)).slice(0, 5)) {
        list.push({
          id: `repo-${repo.id}`,
          group: 'Repositories',
          icon: FolderGit2,
          label: repo.name,
          detail: repo.owner,
          run: () => {
            setScope(repo.id);
            router.push('/dashboard');
          },
        });
      }
    }
    for (const page of PAGES.filter((p) => has(p.label))) {
      list.push({ id: page.href, group: 'Go to', icon: page.icon, label: page.label, run: go(page.href) });
    }
    return list;
  }, [query, rows, repos, scope, symbols, router, setScope, checkPull]);

  const note = loading ? 'Searching code…' : failed ? 'Code search isn’t responding.' : items.length === 0 ? `Nothing matches “${query.trim()}”.` : '';
  return <Finder label="Search" placeholder={`Search ${scope ? scope.name : 'pull requests, functions, repositories'}`} query={query} onQuery={setQuery} items={items} note={note} onClose={onClose} />;
}

export function SearchDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  return <Popup title="Search" open={open} onOpenChange={onOpenChange}><Results onClose={() => onOpenChange(false)} /></Popup>;
}

function Repositories({ onClose, onPick }: { onClose: () => void; onPick?: () => void }) {
  const { repos, scope, setScope } = useWorkspace();
  const [query, setQuery] = useState('');
  const q = query.trim().toLowerCase();
  const pick = (id: string | null) => () => {
    setScope(id);
    onPick?.();
  };
  const items: Item[] = repos
    .filter((r) => `${r.owner}/${r.name}`.toLowerCase().includes(q))
    .map((r) => ({
      id: r.id,
      group: '',
      icon: r.id === scope?.id ? Check : FolderGit2,
      label: r.name,
      detail: isReading(r) ? 'Reading…' : r.owner,
      run: pick(r.id),
    }));
  if (!q) items.unshift({ id: 'all', group: '', icon: scope ? Layers : Check, label: 'All repositories', detail: String(repos.length), run: pick(null) });
  return <Finder label="Find a repository" placeholder="Find a repository" query={query} onQuery={setQuery} items={items} note={items.length ? '' : `Nothing matches “${query.trim()}”.`} onClose={onClose} />;
}

/** Chooses which repository the whole dashboard shows. */
export function RepoDialog({ open, onOpenChange, onPick }: { open: boolean; onOpenChange: (open: boolean) => void; onPick?: () => void }) {
  return <Popup title="Show a repository" open={open} onOpenChange={onOpenChange}><Repositories onClose={() => onOpenChange(false)} onPick={onPick} /></Popup>;
}
