'use client';

import type { ReactNode } from 'react';
import { AuthShell, Busy } from '@/components/auth/auth-shell';
import { useSession } from '@/components/auth/use-session';
import { Shell } from '@/components/dashboard/shell';
import { WorkspaceProvider } from '@/components/dashboard/workspace';

export default function DashboardLayout({ children }: { children: ReactNode }) {
  const { user, state } = useSession({ required: true });
  if (user) {
    return (
      <WorkspaceProvider user={user}>
        <Shell>{children}</Shell>
      </WorkspaceProvider>
    );
  }
  return (
    <AuthShell>
      {state === 'error' ? (
        <>
          <h1>Cortex isn’t responding</h1>
          <p>Your work is safe. Reload this page in a minute, or <a href="/uptime">see what’s going on</a>.</p>
        </>
      ) : (
        <Busy title="Opening your dashboard" />
      )}
    </AuthShell>
  );
}
