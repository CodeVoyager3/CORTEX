'use client';

import * as Dialog from '@radix-ui/react-dialog';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { CopyButton, Loading, PageHead, Pager, plural, usePages } from '@/components/dashboard/bits';
import { ChooseRepositories, NoRepositories, RepoPicker, SyncProblem } from '@/components/dashboard/connect';
import styles from '@/components/dashboard/dashboard.module.css';
import { RoomLeft, size } from '@/components/dashboard/limits';
import { errorText, isReading, repoJobKey, useWorkspace } from '@/components/dashboard/workspace';
import { deleteRepo, type ApiRepo } from '@/lib/api';

const RULES = `{
  "rules": [
    {
      "name": "keep-cart-out-of-billing",
      "from": "src/cart",
      "disallowImport": "src/billing",
      "severity": "high"
    }
  ]
}`;

function RemoveDialog({ repos, onClose, onDone }: { repos: ApiRepo[]; onClose: () => void; onDone: () => void }) {
  const { refresh, say, scope, setScope } = useWorkspace();
  const [done, setDone] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const busy = done !== null;
  const one = repos.length === 1 ? repos[0]! : null;
  const checks = repos.reduce((sum, r) => sum + r.reviewCount, 0);
  const close = () => {
    setError(null);
    onClose();
  };
  const remove = async () => {
    setError(null);
    const failed: string[] = [];
    let reason = '';
    for (const [i, repo] of repos.entries()) {
      setDone(i);
      try {
        await deleteRepo(repo.id);
        if (scope?.id === repo.id) setScope(null);
      } catch (err) {
        failed.push(repo.name);
        reason = errorText(err, 'Try again.');
      }
    }
    await refresh();
    setDone(null);
    if (failed.length > 0) {
      setError(`${failed.length === repos.length ? 'Nothing was removed' : `${failed.join(', ')} couldn’t be removed`}. ${reason}`);
      return;
    }
    say(one ? `Removed ${one.name}.` : `Removed ${repos.length} repositories.`);
    onDone();
    close();
  };
  return (
    <Dialog.Root open={repos.length > 0} onOpenChange={(open) => !open && !busy && close()}>
      <Dialog.Portal>
        <Dialog.Overlay className={styles.overlay} />
        <Dialog.Content className={styles.dialog}>
          <Dialog.Title>Remove {one ? one.name : plural(repos.length, 'repository', 'repositories')}?</Dialog.Title>
          <Dialog.Description>
            This deletes everything Cortex stored about {one ? 'it' : 'them'}{checks ? `, including ${plural(checks, 'check')}` : ''}. Nothing changes on GitHub, and you can add {one ? 'it' : 'them'} again later.
          </Dialog.Description>
          {error && <p className={styles.problem} role="alert">{error}</p>}
          <div className={styles.actions}>
            <button type="button" className={styles.danger} disabled={busy} onClick={() => void remove()}>{busy ? (one ? 'Removing…' : `Removing ${done + 1} of ${repos.length}…`) : 'Remove'}</button>
            <Dialog.Close className={styles.secondary} disabled={busy}>Keep</Dialog.Close>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

function AddForm() {
  const { readRepo, failure } = useWorkspace();
  const [value, setValue] = useState('');
  const [sent, setSent] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const input = value.trim();
    if (!input || busy) return;
    setBusy(true);
    setSent(input);
    if (await readRepo(input)) setValue('');
    setBusy(false);
  };
  const problem = sent && !busy ? failure(`repo:${sent.toLowerCase()}`) : undefined;
  return (
    <form onSubmit={submit} className={styles.add}>
      <label htmlFor="add-repo">Or add a public repository</label>
      <div>
        <input id="add-repo" className={styles.input} value={value} onChange={(e) => setValue(e.target.value)} placeholder="owner/name" autoComplete="off" spellCheck={false} aria-describedby={problem ? 'add-problem' : undefined} />
        <button type="submit" className={styles.secondary} disabled={!value.trim() || busy}>{busy ? 'Adding…' : 'Add'}</button>
      </div>
      {problem && <p id="add-problem" className={styles.problem} role="alert">{problem}</p>}
    </form>
  );
}

type Ready = { label: string; state: 'true' | 'false' | 'failed' };
function readiness(repo: ApiRepo, busy: boolean): Ready {
  if (busy || repo.readState === 'active') return { label: 'Reading…', state: 'false' };
  if (repo.neededBytes) return repo.lastIndexedSha ? { label: 'Not up to date', state: 'false' } : { label: 'Too big', state: 'failed' };
  if (repo.lastIndexedSha) return { label: 'Ready', state: 'true' };
  if (repo.readState === 'waiting') return { label: 'Waiting', state: 'false' };
  if (repo.readState === 'failed') return { label: 'Couldn’t read', state: 'failed' };
  return { label: 'Not read yet', state: 'false' };
}

function Added() {
  const { repos, isBusy, failure, readRepo, setScope } = useWorkspace();
  const [filter, setFilter] = useState('');
  const [ticked, setTicked] = useState<ReadonlySet<string>>(new Set());
  const [removing, setRemoving] = useState<ApiRepo[]>([]);
  const q = filter.trim().toLowerCase();
  const matches = repos.filter((r) => `${r.owner}/${r.name}`.toLowerCase().includes(q));
  const { shown, pager } = usePages(matches, 10, q);
  const removable = matches.filter((r) => !r.isPublicDemo);
  const selected = repos.filter((r) => ticked.has(r.id));
  const all = removable.length > 0 && removable.every((r) => ticked.has(r.id));

  const tick = (ids: string[], on: boolean) =>
    setTicked((old) => {
      const next = new Set(old);
      for (const id of ids) {
        if (on) next.add(id);
        else next.delete(id);
      }
      return next;
    });

  return (
    <section>
      {removable.length + selected.length > 1 && <div className={styles.tools}>
        <label className={styles.check}>
          <input type="checkbox" checked={all} onChange={(e) => tick(removable.map((r) => r.id), e.target.checked)} />
          {selected.length ? `${selected.length} selected` : `Select all ${removable.length}`}
        </label>
        {selected.length > 0 && <button type="button" className={styles.secondary} onClick={() => setRemoving(selected)}>Remove selected</button>}
        {repos.length > 10 && <input type="search" className={styles.input} value={filter} onChange={(e) => setFilter(e.target.value)} placeholder="Filter repositories" aria-label="Filter added repositories" />}
      </div>}
      {matches.length === 0 && <p className={styles.dim}>Nothing matches “{filter.trim()}”.</p>}
      <ul className={styles.repos}>
        {shown.map((repo) => {
          const busy = isBusy(repoJobKey(repo));
          const { label, state } = readiness(repo, busy);
          const problem = failure(repoJobKey(repo));
          return (
            <li key={repo.id}>
              {repo.isPublicDemo ? <span /> : (
                <label className={styles.tick}>
                  <span className={styles.srOnly}>Select {repo.name}</span>
                  <input type="checkbox" checked={ticked.has(repo.id)} onChange={(e) => tick([repo.id], e.target.checked)} />
                </label>
              )}
              <div>
                <Link href="/dashboard" onClick={() => setScope(repo.id)} className={styles.pullTitle}>{repo.name}</Link>
                <p>{repo.owner}{repo.isPublicDemo ? ', demo' : ''}</p>
              </div>
              <span className={styles.ready} data-ready={state}>{label}</span>
              <span className={styles.facts}>
                <span>{plural(repo.fileCount, 'file')}</span>
                <span>{plural(repo.chunkCount, 'function')}</span>
              </span>
              <span className={styles.facts}><span>{plural(repo.reviewCount, 'check')}</span></span>
              <span className={styles.repoActions}>
                <a href={`https://github.com/${repo.owner}/${repo.name}`} target="_blank" rel="noreferrer" className={styles.quiet}>GitHub<span className={styles.srOnly}> page for {repo.name}</span></a>
                {!repo.isPublicDemo && (
                  <>
                    <button type="button" className={styles.quiet} disabled={busy || isReading(repo)} onClick={() => void readRepo(`${repo.owner}/${repo.name}`)}>Read again<span className={styles.srOnly}>: {repo.name}</span></button>
                    <button type="button" className={styles.quiet} onClick={() => setRemoving([repo])}>Remove<span className={styles.srOnly}> {repo.name}</span></button>
                  </>
                )}
              </span>
              {repo.neededBytes && !busy ? (
                <p className={styles.problem}>
                  {repo.lastIndexedSha
                    ? `Its newest code needs about ${size(repo.neededBytes)}, more than there is room for. Cortex keeps using the code it read before.`
                    : `Needs about ${size(repo.neededBytes)}, more than there is room for, so nothing was stored.`}
                  {' '}Remove another repository, then choose Read again.
                </p>
              ) : null}
              {problem && !busy && <p className={styles.problem} role="alert">{problem}</p>}
            </li>
          );
        })}
      </ul>
      <Pager {...pager} label="Added repositories, pages" />
      <RemoveDialog repos={removing} onClose={() => setRemoving([])} onDone={() => setTicked(new Set())} />
    </section>
  );
}

export default function RepositoriesPage() {
  const { repos, loaded, error, install, sync, syncing, synced, available } = useWorkspace();

  // The list of what can still be added comes from GitHub, so fetch it when this page needs it.
  const asked = useRef(false);
  useEffect(() => {
    if (!loaded || error || repos.length === 0 || synced || asked.current) return;
    asked.current = true;
    queueMicrotask(() => void sync());
  }, [loaded, error, repos.length, synced, sync]);

  return (
    <>
      <PageHead
        title="Repositories"
        action={repos.length > 0 && <button type="button" className={styles.secondary} disabled={syncing} onClick={() => void sync()}>{syncing ? 'Checking GitHub…' : 'Check GitHub again'}</button>}
      >
        {install?.status === 'installed' && install.accounts.length > 0
          ? `Connected to GitHub for ${install.accounts.join(', ')}. Cortex reads and checks only the repositories you add.`
          : 'Cortex reads each repository you add once, then keeps up with every push.'}
      </PageHead>

      {error && <p className={styles.banner} role="alert">{error}</p>}
      {!loaded && <Loading label="Loading repositories" />}
      {loaded && !error && repos.length === 0 && <NoRepositories />}
      {repos.length > 0 && (
        <>
          <SyncProblem />
          <Added />
          <section className={styles.block}>
            <h2>Add from GitHub{available.length > 0 && <span>{available.length}</span>}</h2>
            <RoomLeft />
            {available.length > 0 ? <RepoPicker /> : (
              <p className={styles.dim}>{syncing || !synced ? 'Checking GitHub…' : 'Everything you gave Cortex on GitHub is already added.'}</p>
            )}
            <p className={styles.manage}>Missing one? <ChooseRepositories label="Change what Cortex can see" className={styles.quiet} /></p>
          </section>
        </>
      )}

      {loaded && <AddForm />}

      <section id="rules" className={styles.block}>
        <h2>Your rules</h2>
        <p className={styles.dim}>Add a file called <code>.cortexrc.json</code> to a repository to say which folders must not import each other. Cortex reports any pull request that breaks a rule.</p>
        <div className={styles.codeBox}>
          <pre>{RULES}</pre>
          <CopyButton text={() => RULES} label="Copy example" />
        </div>
      </section>
    </>
  );
}
