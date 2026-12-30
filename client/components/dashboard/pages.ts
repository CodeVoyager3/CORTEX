import { FolderGit2, Gauge, GitPullRequest, ListChecks, Network } from 'lucide-react';

export const PAGES = [
  { href: '/dashboard', label: 'Pull requests', icon: GitPullRequest },
  { href: '/dashboard/findings', label: 'Findings', icon: ListChecks },
  { href: '/dashboard/repositories', label: 'Repositories', icon: FolderGit2 },
  { href: '/dashboard/code', label: 'Code explorer', icon: Network },
  { href: '/dashboard/usage', label: 'Usage', icon: Gauge },
] as const;
