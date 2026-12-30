'use client';

import '@fontsource-variable/inter-tight';
import '@fontsource-variable/jetbrains-mono';
import * as Dialog from '@radix-ui/react-dialog';
import { ChevronsUpDown, LogOut, Menu, Search, X } from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { CortexLogo } from '@/components/brand/cortex-logo';
import { signOut } from '@/lib/api';
import { plural } from './bits';
import styles from './dashboard.module.css';
import { LimitNotice } from './limits';
import { PAGES } from './pages';
import { needsLook } from './pulls';
import { RepoDialog, SearchDialog } from './search';
import { errorText, isReading, useWorkspace } from './workspace';

const shortcut = () => (/mac|iphone|ipad/i.test(navigator.userAgent) ? '⌘K' : 'Ctrl K');

function Sidebar({ onSearch, onNavigate }: { onSearch: () => void; onNavigate?: () => void }) {
  const { user, repos, rows, scope, say } = useWorkspace();
  const path = usePathname();
  const [leaving, setLeaving] = useState(false);
  const [choosing, setChoosing] = useState(false);
  const reading = repos.filter(isReading).length;
  const waiting = rows.filter((row) => (!scope || row.repo.id === scope.id) && needsLook(row)).length;

  const isCurrent = (href: string) =>
    href === '/dashboard' ? path === href || path.startsWith('/dashboard/review/') : path.startsWith(href);

  const leave = async () => {
    setLeaving(true);
    try {
      await signOut();
      window.location.href = '/';
    } catch (err) {
      say(errorText(err, 'You couldn’t be signed out. Try again.'));
      setLeaving(false);
    }
  };

  return (
    <div className={styles.sidebar}>
      <Link href="/" className={styles.logo} aria-label="Cortex home">
        <CortexLogo />
      </Link>

      <button type="button" className={styles.searchButton} onClick={onSearch}>
        <Search aria-hidden size={17} />
        <span>Search</span>
        <kbd>{shortcut()}</kbd>
      </button>

      <nav aria-label="Dashboard" className={styles.nav}>
        {PAGES.map(({ href, label, icon: Icon }) => (
          <Link key={href} href={href} aria-current={isCurrent(href) ? 'page' : undefined} onClick={onNavigate}>
            <Icon aria-hidden size={18} />
            <span>{label}</span>
            {href === '/dashboard' && waiting > 0 && (
              <span className={styles.badge} title={`${waiting} need a look`}>
                {waiting}
                <span className={styles.srOnly}> need a look</span>
              </span>
            )}
          </Link>
        ))}
      </nav>

      {repos.length > 0 && (
        <div className={styles.scope}>
          <button type="button" className={styles.switcher} onClick={() => setChoosing(true)} aria-haspopup="dialog">
            <span className={styles.srOnly}>Showing </span>
            <span>{scope?.name ?? 'All repositories'}</span>
            <ChevronsUpDown aria-hidden size={16} />
          </button>
          {reading > 0 && (
            <Link href="/dashboard/repositories" onClick={onNavigate} className={styles.reading}>Reading {plural(reading, 'repository', 'repositories')}…</Link>
          )}
          <RepoDialog open={choosing} onOpenChange={setChoosing} onPick={onNavigate} />
        </div>
      )}

      <div className={styles.account}>
        {user.avatarUrl ? <Image src={user.avatarUrl} alt="" width={32} height={32} unoptimized /> : <span className={styles.noAvatar} aria-hidden />}
        <span className={styles.accountName}>
          {user.name || user.login}
          {user.name && <small>{user.login}</small>}
        </span>
        <button type="button" onClick={leave} disabled={leaving} aria-label="Sign out" title="Sign out" className={styles.iconButton}>
          <LogOut aria-hidden size={17} />
        </button>
      </div>
    </div>
  );
}

export function Shell({ children }: { children: ReactNode }) {
  const { notice } = useWorkspace();
  const path = usePathname();
  const [searching, setSearching] = useState(false);
  const [menu, setMenu] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      const typing = el?.closest('input, textarea, select, [contenteditable="true"]');
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearching((open) => !open);
      } else if (e.key === '/' && !typing && !e.metaKey && !e.ctrlKey && !e.altKey && !document.querySelector('[role="dialog"]')) {
        e.preventDefault();
        setSearching(true);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const search = useCallback(() => {
    setMenu(false);
    setSearching(true);
  }, []);

  return (
    <div className={styles.app}>
      <a href="#main" className={styles.skip}>Skip to content</a>
      <aside className={styles.rail}>
        <Sidebar onSearch={search} />
      </aside>

      <header className={styles.topbar}>
        <Dialog.Root open={menu} onOpenChange={setMenu}>
          <Dialog.Trigger className={styles.iconButton} aria-label="Open menu">
            <Menu aria-hidden size={22} />
          </Dialog.Trigger>
          <Dialog.Portal>
            <Dialog.Overlay className={styles.overlay} />
            <Dialog.Content className={styles.drawer} aria-describedby={undefined}>
              <Dialog.Title className={styles.srOnly}>Menu</Dialog.Title>
              <Dialog.Close className={styles.drawerClose} aria-label="Close menu">
                <X aria-hidden size={20} />
              </Dialog.Close>
              <Sidebar onSearch={search} onNavigate={() => setMenu(false)} />
            </Dialog.Content>
          </Dialog.Portal>
        </Dialog.Root>
        <Link href="/dashboard" aria-label="Pull requests"><CortexLogo /></Link>
        <button type="button" className={styles.iconButton} onClick={search} aria-label="Search">
          <Search aria-hidden size={20} />
        </button>
      </header>

      <main id="main" className={styles.main} tabIndex={-1}>
        {path !== '/dashboard/usage' && <LimitNotice />}
        {children}
      </main>
      <p role="status" className={styles.notice} data-show={Boolean(notice)}>{notice}</p>
      <SearchDialog open={searching} onOpenChange={setSearching} />
    </div>
  );
}
