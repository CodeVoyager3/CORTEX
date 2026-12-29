'use client';

import * as Dialog from '@radix-ui/react-dialog';
import Link from 'next/link';
import { useState } from 'react';
import { CopyButton, Loading, PageHead, plural } from '@/components/dashboard/bits';
import { ChooseRepositories, NoRepositories, SyncProblem } from '@/components/dashboard/connect';
import styles from '@/components/dashboard/dashboard.module.css';
import { errorText, repoJobKey, useWorkspace } from '@/components/dashboard/workspace';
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

function RemoveDialog({ repo, onClose }: { repo: ApiRepo | null; onClose: () => void }) {
  const { refresh, say, scope, setScope } = useWorkspace();
  const [state, setState] = useState<{ busy: boolean; error: string | null }>({ busy: false, error: null });
  const close = () => {
    setState({ busy: false, error: null });
    onClose();
  };
  const remove = async () => {
    if (!repo) return;
    setState({ busy: true, error: null });
    try {
      await deleteRepo(repo.id);
      if (scope?.id === repo.id) setScope(null);
      await refresh();
      say(`Removed ${repo.name}.`);
      close();
    } catch (err) {
      setState({ busy: false, error: errorText(err, 'The repository couldn’t be removed.') });
    }
  };
  return (
    <Dialog.Root open={repo !== null} onOpenChange={(open) => !open && !state.busy && close()}>
      <Dialog.Portal>
        <Dialog.Overlay className={styles.overlay} />
        <Dialog.Content className={styles.dialog}>
          <Dialog.Title>Remove {repo?.name}?</Dialog.Title>
          <Dialog.Description>
            This deletes everything Cortex stored about it{repo?.reviewCount ? `, including ${plural(repo.reviewCount, 'check')}` : ''}. Nothing changes on GitHub.
            {repo?.installationId && ' To keep it out for good, also remove it from the GitHub App. Otherwise it comes back the next time Cortex checks GitHub.'}
          </Dialog.Description>
          {state.error && <p className={styles.problem} role="alert">{state.error}</p>}
          <div className={styles.actions}>
            <button type="button" className={styles.danger} disabled={state.busy} onClick={() => void remove()}>{state.busy ? 'Removing…' : 'Remove'}</button>
            <Dialog.Close className={styles.secondary} disabled={state.busy}>Keep</Dialog.Close>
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

export default function RepositoriesPage() {
  const { repos, loaded, error, install, isBusy, failure, readRepo, setScope, sync, syncing } = useWorkspace();
  const [removing, setRemoving] = useState<ApiRepo | null>(null);

  return (
    <>
      <PageHead
        title="Repositories"
        action={repos.length > 0 && (
          <div className={styles.actions}>
            <button type="button" className={styles.secondary} disabled={syncing} onClick={() => void sync()}>{syncing ? 'Checking GitHub…' : 'Check GitHub for changes'}</button>
            <ChooseRepositories />
          </div>
        )}
      >
        {install?.status === 'installed' && install.accounts.length > 0
          ? `Connected to GitHub for ${install.accounts.join(', ')}. New pull requests are checked automatically.`
          : 'Cortex reads each repository once, then keeps up with every push.'}
      </PageHead>

      {error && <p className={styles.banner} role="alert">{error}</p>}
      {!loaded && <Loading label="Loading repositories" />}
      {loaded && !error && repos.length === 0 && <NoRepositories />}
      {repos.length > 0 && <SyncProblem />}

      {repos.length > 0 && (
        <ul className={styles.repos}>
          {repos.map((repo) => {
            const reading = isBusy(repoJobKey(repo));
            const problem = failure(repoJobKey(repo));
            return (
              <li key={repo.id}>
                <div>
                  <Link href="/dashboard" onClick={() => setScope(repo.id)} className={styles.pullTitle}>{repo.name}</Link>
                  <p>{repo.owner}{repo.isPublicDemo ? ', demo' : ''}</p>
                </div>
                <span className={styles.ready} data-ready={Boolean(repo.lastIndexedSha) && !reading}>
                  {reading ? 'Reading…' : repo.lastIndexedSha ? 'Ready' : repo.installationId ? 'Reading…' : 'Not read yet'}
                </span>
                <span className={styles.facts}>
                  <span>{plural(repo.fileCount, 'file')}</span>
                  <span>{plural(repo.chunkCount, 'function')}</span>
                </span>
                <span className={styles.facts}><span>{plural(repo.reviewCount, 'check')}</span></span>
                <span className={styles.repoActions}>
                  <a href={`https://github.com/${repo.owner}/${repo.name}`} target="_blank" rel="noreferrer" className={styles.quiet}>GitHub<span className={styles.srOnly}> page for {repo.name}</span></a>
                  {!repo.isPublicDemo && (
                    <>
                      <button type="button" className={styles.quiet} disabled={reading} onClick={() => void readRepo(`${repo.owner}/${repo.name}`)}>Read again<span className={styles.srOnly}>: {repo.name}</span></button>
                      <button type="button" className={styles.quiet} onClick={() => setRemoving(repo)}>Remove<span className={styles.srOnly}> {repo.name}</span></button>
                    </>
                  )}
                </span>
                {problem && !reading && <p className={styles.problem} role="alert">{problem}</p>}
              </li>
            );
          })}
        </ul>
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
      <RemoveDialog repo={removing} onClose={() => setRemoving(null)} />
    </>
  );
}
