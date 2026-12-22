import { useTranslation } from "react-i18next";
import { Repeat } from "lucide-react";
import { Link } from "react-router";
import { BrandLockup } from "./BrandLockup";
import { EmptyState } from "./EmptyState";
import { PublicPage } from "./PublicPage";

/** Temporary screen for routes whose build step has not run yet. */
export function Placeholder({ title, body }: { title: string; body: string }) {
  const { t } = useTranslation("shared");
  return (
    <PublicPage>
      <BrandLockup />
      <EmptyState
        title={title}
        body={body}
        action={
          <Link to="/switch" className="inline-flex h-12 items-center gap-2 rounded-[12px] border-[1.5px] border-border px-[18px] font-bold">
            <Repeat className="size-5" aria-hidden />
            {t("placeholder.switch")}
          </Link>
        }
      />
    </PublicPage>
  );
}
