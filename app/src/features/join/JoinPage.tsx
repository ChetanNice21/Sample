import { parseJoinInput } from "@doordelee/shared";
import { zodResolver } from "@hookform/resolvers/zod";
import { FirebaseError } from "firebase/app";
import { httpsCallable } from "firebase/functions";
import { useCallback, useEffect, useRef, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { useNavigate, useParams } from "react-router";
import { toast } from "sonner";
import { z } from "zod";
import { AuthButtons } from "@/components/app/AuthButtons";
import { CodeCard } from "@/components/app/CodeCard";
import { EmptyState } from "@/components/app/EmptyState";
import { FormField } from "@/components/app/FormField";
import { PhoneSignInSheet } from "@/components/app/PhoneSignInSheet";
import { features } from "@/config/features";
import { PublicPage } from "@/components/app/PublicPage";
import { Select } from "@/components/app/SelectField";
import logoMark from "@/assets/brand/logo-mark.svg";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { rememberRole, signInWithGoogle } from "@/lib/auth-actions";
import { useAuth } from "@/lib/auth-context";
import { functions } from "@/lib/firebase";
import { CircleX } from "lucide-react";

type Area = { id: string; name: string; kind: "society" | "houses"; wings: { id: string; name: string }[] };
type CodeInfo = { businessName: string; kind: "customer" | "staff"; personal: boolean; areas: Area[] };
type Redeemed = { kind: "customer" | "staff"; businessId: string };

const checkJoinCode = httpsCallable<{ code: string }, CodeInfo>(functions, "checkJoinCode");
const redeemJoinCode = httpsCallable<Record<string, string | undefined>, Redeemed>(functions, "redeemJoinCode");

const errorText = (e: unknown) =>
  e instanceof FirebaseError ? e.message.replace(/^.*?: /, "") || "Something went wrong." : "No internet. Connect and try again.";

/** X1: join a vendor (customer) or a delivery team (staff) with an invite link or 6-digit code. */
export default function JoinPage() {
  const { code } = useParams();
  return code ? <JoinWithCode key={code} code={code} /> : <EnterCode />;
}

function EnterCode() {
  const navigate = useNavigate();
  const [value, setValue] = useState("");
  const [error, setError] = useState<string>();
  const go = () => {
    const c = parseJoinInput(value);
    if (!c) return setError("Enter the 6-digit code from your vendor");
    navigate(`/join/${c}`);
  };
  return (
    <PublicPage actions={<Button size="lg" block onClick={go}>Continue</Button>}>
      <img src={logoMark} alt="" className="size-14 rounded-[22%]" />
      <div className="flex flex-col gap-2">
        <h1 className="font-display text-display">Join your vendor</h1>
        <p className="text-muted-foreground">Enter the code or paste the invite link your vendor sent you.</p>
      </div>
      <FormField label="Join code or link" error={error}>
        <Input value={value} onChange={(e) => setValue(e.target.value)} inputMode="numeric" placeholder="482 913" onKeyDown={(e) => e.key === "Enter" && go()} />
      </FormField>
    </PublicPage>
  );
}

function JoinWithCode({ code }: { code: string }) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [info, setInfo] = useState<CodeInfo | null>(null);
  const [failed, setFailed] = useState<string>();
  const [phoneOpen, setPhoneOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const wantJoin = useRef(false);

  useEffect(() => {
    checkJoinCode({ code }).then((r) => setInfo(r.data), (e) => setFailed(errorText(e)));
  }, [code]);

  const needsForm = info?.kind === "customer" && !info.personal;
  const schema = z
    .object({
      name: z.string().trim().min(2, "Enter your name").max(80),
      areaId: needsForm ? z.string().min(1, "Choose your society or area") : z.string().optional(),
      wingId: z.string().optional(),
      flat: z.string().trim().max(20).optional(),
      houseNo: z.string().trim().max(40).optional(),
    })
    .superRefine((v, ctx) => {
      const area = info?.areas.find((a) => a.id === v.areaId);
      if (!area) return;
      if (area.wings.length && !v.wingId) ctx.addIssue({ code: "custom", path: ["wingId"], message: "Choose your wing" });
      if (area.kind === "society" && !v.flat) ctx.addIssue({ code: "custom", path: ["flat"], message: "Enter your flat" });
      if (area.kind === "houses" && !v.houseNo) ctx.addIssue({ code: "custom", path: ["houseNo"], message: "Enter your house or plot number" });
    });
  type Form = z.infer<typeof schema>;
  const form = useForm<Form>({ resolver: zodResolver(schema), defaultValues: { name: user?.displayName ?? "" } });
  const areaId = useWatch({ control: form.control, name: "areaId" });
  const area = info?.areas.find((a) => a.id === areaId);

  const redeem = useCallback(
    async (v: Form) => {
      setBusy(true);
      try {
        const { data } = await redeemJoinCode({ code, ...v });
        if (user) await rememberRole(user.uid, data.kind === "staff" ? "staff" : "customer", data.businessId);
        toast.success(`You joined ${info?.businessName}`);
        navigate(data.kind === "staff" ? `/s/${data.businessId}/today` : "/c/home", { replace: true });
      } catch (e) {
        toast.error(errorText(e));
      } finally {
        setBusy(false);
      }
    },
    [code, info, navigate, user],
  );

  // Signed in from this page: join straight away with what was typed.
  useEffect(() => {
    if (user && wantJoin.current) {
      wantJoin.current = false;
      void form.handleSubmit(redeem)();
    }
  }, [user, form, redeem]);

  const startSignIn = (how: "google" | "phone") =>
    form.handleSubmit(async () => {
      wantJoin.current = true;
      if (how === "phone") return setPhoneOpen(true);
      try {
        await signInWithGoogle();
      } catch {
        wantJoin.current = false;
      }
    })();

  if (failed) {
    return (
      <PublicPage actions={<Button size="lg" variant="outline" block onClick={() => navigate("/join")}>Enter another code</Button>}>
        <EmptyState icon={CircleX} title="Code not valid" body={failed} className="mt-16 [&>span]:bg-danger-bg [&>span]:text-danger" />
      </PublicPage>
    );
  }

  const staff = info?.kind === "staff";
  const errors = form.formState.errors;
  return (
    <PublicPage
      actions={
        user ? (
          <Button size="lg" block disabled={!info || busy} onClick={form.handleSubmit(redeem)}>
            {staff ? "Join the delivery team" : `Join ${info?.businessName ?? ""}`}
          </Button>
        ) : (
          <AuthButtons busy={!info || busy} onGoogle={() => startSignIn("google")} onPhone={() => startSignIn("phone")} />
        )
      }
    >
      <img src={logoMark} alt="" className="size-14 rounded-[22%]" />
      <div className="flex flex-col gap-2">
        <span className="text-label font-semibold text-muted-foreground">You are invited</span>
        <h1 className="font-display text-display">{info ? `Join ${info.businessName}` : "Checking code…"}</h1>
        <p className="text-muted-foreground">
          {staff
            ? "You will see your delivery route each morning and mark deliveries. Nothing else."
            : "See tomorrow’s order, skip a day, and pay your bill. Your account with this vendor stays separate from any other."}
        </p>
      </div>
      <CodeCard code={code} />
      {info && (
        <form className="flex flex-col gap-4" onSubmit={(e) => e.preventDefault()} noValidate>
          <FormField label="Your name" error={errors.name?.message}>
            <Input {...form.register("name")} placeholder="e.g. Mrs. Nair" autoComplete="name" />
          </FormField>
          {needsForm && (
            <>
              <div className="grid grid-cols-[1fr_110px] gap-3">
                <FormField label={area?.kind === "houses" ? "Area" : "Society"} error={errors.areaId?.message}>
                  <Select {...form.register("areaId")} defaultValue="">
                    <option value="" disabled>Choose</option>
                    {info.areas.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
                  </Select>
                </FormField>
                {area?.kind === "houses" ? (
                  <FormField label="House no." error={errors.houseNo?.message}>
                    <Input {...form.register("houseNo")} placeholder="12" />
                  </FormField>
                ) : (
                  <FormField label="Flat" error={errors.flat?.message}>
                    <Input {...form.register("flat")} placeholder="C-3" autoCapitalize="characters" />
                  </FormField>
                )}
              </div>
              {!!area?.wings.length && (
                <FormField label="Wing / building" error={errors.wingId?.message}>
                  <Select {...form.register("wingId")} defaultValue="">
                    <option value="" disabled>Choose</option>
                    {area.wings.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
                  </Select>
                </FormField>
              )}
            </>
          )}
        </form>
      )}
      {features.phoneAuth && (
      <PhoneSignInSheet open={phoneOpen} onOpenChange={(o) => { setPhoneOpen(o); if (!o && !user) wantJoin.current = false; }} />
      )}
    </PublicPage>
  );
}
