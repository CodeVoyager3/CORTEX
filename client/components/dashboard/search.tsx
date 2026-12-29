'use client';

import * as Dialog from '@radix-ui/react-dialog';
import { Braces, FolderGit2, GitPullRequest, Play, Search, type LucideIcon } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import { searchSymbols, type SymbolSummary } from '@/lib/api';
import styles from './dashboard.module.css';
import { PAGES } from './pages';
import { pullKey } from './pulls';
import { useWorkspace } from './workspace';

interface Item {
  id: string;
  group: string;
  icon: LucideIcon;
  label: string;
  detail?: string;
  run: () => void;
}

export function codeHref(symbol: string, repoId?: string) {
  const params = new URLSearchParams({ symbol });
  if (repoId) params.set('in', repoId);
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

function Results({ onClose }: { onClose: () => void }) {
  const router = useRouter();
  const { rows, repos, scope, setScope, checkPull } = useWorkspace();
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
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
        run: go(codeHref(s.name, s.repositoryId)),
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
      document.getElementById(`found-${next}`)?.scrollIntoView({ block: 'nearest' });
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
          aria-controls="found"
          aria-activedescendant={items.length ? `found-${index}` : undefined}
          aria-label="Search"
          placeholder={`Search ${scope ? scope.name : 'pull requests, functions, repositories'}`}
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setActive(0);
          }}
          onKeyDown={onKeyDown}
          spellCheck={false}
          autoComplete="off"
        />
      </div>
      <div id="found" role="listbox" aria-label="Results" className={styles.found}>
        {items.map((item, i) => (
          <div key={item.id} role="presentation">
            {items[i - 1]?.group !== item.group && <p role="presentation">{item.group}</p>}
            {/* Keyboard use goes through the input, which tracks the active option. */}
            <div id={`found-${i}`} role="option" aria-selected={i === index} onMouseMove={() => i !== index && setActive(i)} onClick={() => choose(item)}>
              <item.icon aria-hidden size={17} />
              <span>{item.label}</span>
              {item.detail && <small>{item.detail}</small>}
            </div>
          </div>
        ))}
      </div>
      <p className={styles.foundNote} role="status">
        {loading ? 'Searching code…' : failed ? 'Code search isn’t responding.' : items.length === 0 ? `Nothing matches “${query.trim()}”.` : ''}
      </p>
    </>
  );
}

export function SearchDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className={styles.overlay} />
        <Dialog.Content className={styles.search} aria-describedby={undefined}>
          <Dialog.Title className={styles.srOnly}>Search</Dialog.Title>
          <Results onClose={() => onOpenChange(false)} />
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
