'use client';
import { ProgressProvider } from '@bprogress/next/app';

export default function ClientProgressProvider({ children }: { children: React.ReactNode }) {
  return (
    <ProgressProvider
      height='4px'
      options={{ showSpinner: false, easing: 'ease' }}
      delay={150}
      stopDelay={80}
      disableSameURL
    >
      {children}
    </ProgressProvider>
  );
}
