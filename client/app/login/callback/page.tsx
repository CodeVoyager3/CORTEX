'use client';

import { HandleSSOCallback } from '@clerk/nextjs';
import { useRouter } from 'next/navigation';
import { AuthShell, Busy } from '@/components/auth/auth-shell';
import { safeNextPath } from '@/components/auth/next-path';

export default function LoginCallbackPage() {
  const router = useRouter();
  const failed = () => router.replace('/login?failed');

  return (
    <AuthShell>
      <Busy title="Signing you in" />
      <HandleSSOCallback
        navigateToApp={({ decorateUrl }) => {
          const next = safeNextPath(new URLSearchParams(window.location.search).get('redirect_url'));
          const url = decorateUrl(next);
          if (url.startsWith('http')) window.location.href = url;
          else router.replace(url);
        }}
        navigateToSignIn={failed}
        navigateToSignUp={failed}
      />
    </AuthShell>
  );
}
