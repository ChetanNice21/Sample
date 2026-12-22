import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router";
import { SegmentedControl } from "@/components/app/SegmentedControl";

/** W5 tabs: Add manually, Import. (The design's third tab, Invite, is the join code in Settings.) */
export function AddTabs({ bid, current }: { bid: string; current: "manual" | "import" }) {
  const { t } = useTranslation("customers");
  const navigate = useNavigate();
  return (
    <SegmentedControl
      label={t("addTabsLabel")}
      options={[{ value: "manual", label: t("addManually") }, { value: "import", label: t("importTab") }]}
      className="min-[1200px]:max-w-md"
      value={current}
      onChange={(v) => v !== current && navigate(`/o/${bid}/customers/${v === "manual" ? "new" : "import"}`, { replace: true })}
    />
  );
}
