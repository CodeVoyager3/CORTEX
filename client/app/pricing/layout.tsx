import type { Metadata } from 'next';
import type { ReactNode } from 'react';

export const metadata: Metadata = {
  title: 'Pricing | Cortex',
  description: 'What the Free and Pro plans of Cortex include, and what Pro costs a month.',
};

export default function PricingLayout({ children }: { children: ReactNode }) {
  return children;
}
