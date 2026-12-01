'use client';

import { useEffect, useState } from 'react';
import { getSuggestions, type DynamicPrompt, type SymbolSummary } from '@/lib/api';

export function useRepoSuggestions(activeRepoId?: string) {
  const [data, setData] = useState<{
    repository: string | null;
    repositoryId: string | null;
    prompts: DynamicPrompt[];
    topSymbols: SymbolSummary[];
    loading: boolean;
  }>({
    repository: null,
    repositoryId: null,
    prompts: [],
    topSymbols: [],
    loading: true,
  });

  useEffect(() => {
    let mounted = true;
    setData((prev) => ({ ...prev, loading: true }));

    getSuggestions(activeRepoId)
      .then((res) => {
        if (mounted) {
          setData({
            repository: res.repository,
            repositoryId: res.repositoryId,
            prompts: res.prompts ?? [],
            topSymbols: res.topSymbols ?? [],
            loading: false,
          });
        }
      })
      .catch(() => {
        if (mounted) {
          setData((prev) => ({ ...prev, loading: false }));
        }
      });

    return () => {
      mounted = false;
    };
  }, [activeRepoId]);

  return data;
}
