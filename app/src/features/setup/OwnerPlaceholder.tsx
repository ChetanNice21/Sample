import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { toast } from "sonner";
import { BrandLockup } from "@/components/app/BrandLockup";
import { ConfirmDialog } from "@/components/app/ConfirmDialog";
import { DemoBanner } from "@/components/app/DemoBanner";
import { EmptyState } from "@/components/app/EmptyState";
import { PublicPage } from "@/components/app/PublicPage";
import { Button } from "@/components/ui/button";
import { deleteDemoBusiness, loadSetup, type SetupData } from "./data";

/** Stand-in for the owner's Today screen until Step 5. Shows the sample-data banner and "Continue setup". */
export default function OwnerPlaceholder() {
  const { bid = "" } = useParams();
  const navigate = useNavigate();
  const [data, setData] = useState<SetupData | null>(null);
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    void loadSetup(bid).then(setData);
  }, [bid]);

  const remove = async () => {
    setBusy(true);
    try {
      await deleteDemoBusiness(bid);
      toast.success("Sample data deleted");
      navigate("/o/setup", { replace: true });
    } catch {
      toast.error("Could not delete the sample data. Check your connection and try again.");
      setBusy(false);
    }
  };

  return (
    <PublicPage>
      <BrandLockup />
      {data?.business.demo && <DemoBanner onDelete={() => setConfirm(true)} busy={busy} />}
      <EmptyState
        title="Today"
        body="The owner's Today screen arrives in Step 5."
        action={
          <div className="flex flex-col gap-3">
            {data && !data.business.setupDone && (
              <Button onClick={() => navigate(`/o/${bid}/setup/${data.business.setupStep}`)}>Continue setup</Button>
            )}
            <Link to="/switch" className="inline-flex h-12 items-center justify-center rounded-[12px] border-[1.5px] border-border px-[18px] font-bold">
              Switch role / business
            </Link>
          </div>
        }
      />
      <ConfirmDialog
        open={confirm}
        onOpenChange={setConfirm}
        title="Delete the sample data?"
        body="The sample dairy, its items, areas and customers will be removed. Your real business is not touched."
        confirmLabel="Delete sample data"
        destructive
        onConfirm={() => void remove()}
      />
    </PublicPage>
  );
}
