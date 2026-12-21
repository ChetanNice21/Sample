import type { ReactNode } from "react";

/** Single-column page for sign-in and join: 16 px padding, content on top, actions pinned to the bottom. */
export function PublicPage({ children, actions }: { children: ReactNode; actions?: ReactNode }) {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-[480px] flex-col px-6 pt-10 pb-[max(24px,env(safe-area-inset-bottom))]">
      <div className="flex flex-1 flex-col gap-6">{children}</div>
      {actions && <div className="mt-8 flex flex-col gap-4">{actions}</div>}
    </main>
  );
}
