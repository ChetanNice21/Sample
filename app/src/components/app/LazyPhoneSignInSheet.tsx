import { lazy, Suspense, type ComponentProps } from "react";

// Phone sign-in is off (features.phoneAuth); loading the sheet (bottom sheet and dialog code) on demand keeps it out of Welcome and Join.
const Sheet = lazy(() => import("./PhoneSignInSheet").then((m) => ({ default: m.PhoneSignInSheet })));

export function LazyPhoneSignInSheet(props: ComponentProps<typeof Sheet>) {
  return (
    <Suspense fallback={null}>
      <Sheet {...props} />
    </Suspense>
  );
}
