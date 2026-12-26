'use client';

import { useEffect, useState } from 'react';
import { getSuggestions, type DynamicPrompt, type SymbolSummary } from '@/lib/api';

export function useRepoSuggestions(activeRepoId?: string) {
  const currentKey = activeRepoId ?? '__all__';
  const [state, setState] = useState<{
    key: string;
    repository: string | null;
    repositoryId: string | null;
    prompts: DynamicPrompt[];
    topSymbols: SymbolSummary[];
  }>({
    key: '',
    repository: null,
    repositoryId: null,
    prompts: [],
    topSymbols: [],
  });

  useEffect(() => {
    let mounted = true;

    getSuggestions(activeRepoId)
      .then((res) => {
        if (mounted) {
          setState({
            key: currentKey,
            repository: res.repository,
            repositoryId: res.repositoryId,
            prompts: res.prompts ?? [],
            topSymbols: res.topSymbols ?? [],
          });
        }
      })
      .catch(() => {
        if (mounted) {
          setState((prev) => ({ ...prev, key: currentKey }));
        }
      });

    return () => {
      mounted = false;
    };
  }, [activeRepoId, currentKey]);

  return {
    repository: state.repository,
    repositoryId: state.repositoryId,
    prompts: state.prompts,
    topSymbols: state.topSymbols,
    loading: state.key !== currentKey,
  };
}
