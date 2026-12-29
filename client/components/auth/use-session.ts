'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { getMe, type User } from '@/lib/api';

type SessionState = 'loading' | 'in' | 'out' | 'error';

/** The signed-in user. With `required`, visitors who aren't signed in are sent to /login and back. */
export function useSession({ required = false } = {}): { user: User | null; state: SessionState } {
  const router = useRouter();
  const [session, setSession] = useState<{ user: User | null; state: SessionState }>({
    user: null,
    state: 'loading',
  });

  useEffect(() => {
    let mounted = true;
    getMe()
      .then((user) => {
        if (!mounted) return;
        setSession({ user, state: user ? 'in' : 'out' });
        if (!user && required) {
          const here = `${window.location.pathname}${window.location.search}`;
          router.replace(`/login?next=${encodeURIComponent(here)}`);
        }
      })
      .catch(() => {
        if (mounted) setSession({ user: null, state: 'error' });
      });
    return () => {
      mounted = false;
    };
  }, [required, router]);

  return session;
}
