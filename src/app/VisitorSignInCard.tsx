import { useState, type ReactNode } from 'react';
import { SignInCard } from '@/components/ui';
import { beginEveLogin } from './loginFlow';

export function VisitorSignInCard({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  const [pending, setPending] = useState(false);
  return (
    <SignInCard
      className={className}
      pending={pending}
      onSignIn={() => {
        setPending(true);
        void beginEveLogin().catch(() => setPending(false));
      }}
    >
      {children}
    </SignInCard>
  );
}
