import type { SetupData } from "./data";

export type SetupPatch = Partial<Omit<SetupData, "business">> & { business?: Partial<SetupData["business"]> };

/** What every wizard step (except step 1, which may have no business yet) receives from SetupPage. */
export type StepProps = {
  data: SetupData;
  /** Merge saved changes into the page's copy, so no reload is needed. */
  patch: (p: SetupPatch) => void;
  /** Go to another step (saves nothing). */
  go: (step: number) => void;
  /** Registers what the layout's Next button runs. Return true to continue to the next step. */
  register: (onNext: () => boolean | Promise<boolean>) => void;
};
