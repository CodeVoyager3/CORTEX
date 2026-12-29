'use client';

import Image from 'next/image';
import { useState } from 'react';
import { signOut, type User } from '@/lib/api';

export function AccountButton({ user }: { user: User }) {
  const [busy, setBusy] = useState(false);

  const leave = async () => {
    setBusy(true);
    try {
      await signOut();
      window.location.href = '/';
    } catch {
      setBusy(false);
    }
  };

  return (
    <div className="flex items-center gap-2">
      {user.avatarUrl && (
        <Image
          src={user.avatarUrl}
          alt={user.login}
          title={user.login}
          width={28}
          height={28}
          unoptimized
          className="size-7 rounded-[4px] ring-1 ring-white/20"
        />
      )}
      <button
        type="button"
        onClick={leave}
        disabled={busy}
        className="ca-focus h-8 cursor-pointer whitespace-nowrap rounded-[4px] px-2 text-[13px] text-[#DEDEDE] transition-colors hover:bg-white/[0.08] hover:text-white disabled:opacity-60"
      >
        Sign out
      </button>
    </div>
  );
}
