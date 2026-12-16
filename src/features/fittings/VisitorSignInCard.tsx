import { useState, type ReactNode } from 'react';
import { beginEveLogin } from '@/app/loginFlow';
import { SignInCard } from '@/components/ui';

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
