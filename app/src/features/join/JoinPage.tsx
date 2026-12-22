import { parseJoinInput, type JoinRequest } from "@doordelee/shared";
import { zodResolver } from "@hookform/resolvers/zod";
import { doc, onSnapshot } from "firebase/firestore";
import { CircleX, Clock } from "lucide-react";
import { useEffect, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { Navigate, useNavigate, useParams } from "react-router";
import { toast } from "sonner";
import { z } from "zod";
import logoMark from "@/assets/brand/logo-mark.svg";
import { AuthButtons } from "@/components/app/AuthButtons";
import { CodeCard } from "@/components/app/CodeCard";
import { EmptyState } from "@/components/app/EmptyState";
import { FormField } from "@/components/app/FormField";
import { PhoneSignInSheet } from "@/components/app/PhoneSignInSheet";
import { PublicPage } from "@/components/app/PublicPage";
import { Select } from "@/components/app/SelectField";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { features } from "@/config/features";
import { rememberRole, signInWithGoogle } from "@/lib/auth-actions";
import { useAuth } from "@/lib/auth-context";
import { db } from "@/lib/firebase";
import { lookupJoinCode, requestToJoin, type JoinCodeInfo } from "@/lib/join";

/**
 * X1: join a vendor (customer) or a delivery team (staff) with an invite link or 6-digit code.
 * Phase 1 runs on Firestore only: sign in, look up the code, send a join request, wait for the owner.
 */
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
  const [info, setInfo] = useState<JoinCodeInfo | null | undefined>(undefined);

  useEffect(() => {
    if (!user) return;
    lookupJoinCode(code).then(setInfo, () => setInfo(null));
  }, [code, user]);

  if (!user) return <SignedOut code={code} />;
  if (info === undefined) return <Intro code={code} title="Checking code…" />;
  if (info === null) return <BadCode />;
  return <RequestForm info={info} />;
}

function Intro({ code, title, staff }: { code: string; title: string; staff?: boolean }) {
  return (
    <>
      <img src={logoMark} alt="" className="size-14 rounded-[22%]" />
      <div className="flex flex-col gap-2">
        <span className="text-label font-semibold text-muted-foreground">You are invited</span>
        <h1 className="font-display text-display">{title}</h1>
        <p className="text-muted-foreground">
          {staff
            ? "You will see your delivery route each morning and mark deliveries. Nothing else."
            : "See tomorrow’s order, skip a day, and pay your bill. Your account with this vendor stays separate from any other."}
        </p>
      </div>
      <CodeCard code={code} />
    </>
  );
}

function SignedOut({ code }: { code: string }) {
  const [phoneOpen, setPhoneOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const google = async () => {
    setBusy(true);
    try {
      await signInWithGoogle();
    } catch {
      // Popup closed: stay on this page.
    } finally {
      setBusy(false);
    }
  };
  return (
    <PublicPage actions={<AuthButtons busy={busy} onGoogle={google} onPhone={() => setPhoneOpen(true)} />}>
      <Intro code={code} title="Join your vendor" />
      <p className="text-caption text-muted-foreground">Sign in to see who invited you and send your request.</p>
      {features.phoneAuth && <PhoneSignInSheet open={phoneOpen} onOpenChange={setPhoneOpen} />}
    </PublicPage>
  );
}

function BadCode() {
  const navigate = useNavigate();
  return (
    <PublicPage actions={<Button size="lg" variant="outline" block onClick={() => navigate("/join")}>Enter another code</Button>}>
      <EmptyState
        icon={CircleX}
        title="Code not valid"
        body="This code is wrong or has expired. Ask your vendor for a new one."
        className="mt-16 [&>span]:bg-danger-bg [&>span]:text-danger"
      />
    </PublicPage>
  );
}

function RequestForm({ info }: { info: JoinCodeInfo }) {
  const { user, links, memberships } = useAuth();
  const navigate = useNavigate();
  const [request, setRequest] = useState<JoinRequest | null | undefined>(undefined);
  const [busy, setBusy] = useState(false);
  const staff = info.kind === "staff";
  const bid = info.businessId;

  // Live status of this user's request, so approval moves them on without a reload.
  useEffect(() => {
    if (!user) return;
    return onSnapshot(
      doc(db, "businesses", bid, "joinRequests", user.uid),
      (s) => setRequest(s.exists() ? (s.data() as JoinRequest) : null),
      () => setRequest(null),
    );
  }, [bid, user]);

  const needsForm = info.kind === "customer" && !info.customerId;
  const schema = z
    .object({
      name: z.string().trim().min(2, "Enter your name").max(80),
      areaId: needsForm ? z.string().min(1, "Choose your society or area") : z.string().optional(),
      wingId: z.string().optional(),
      flat: z.string().trim().max(20).optional(),
      houseNo: z.string().trim().max(40).optional(),
    })
    .superRefine((v, ctx) => {
      const area = info.areas.find((a) => a.id === v.areaId);
      if (!area) return;
      if (area.wings.length && !v.wingId) ctx.addIssue({ code: "custom", path: ["wingId"], message: "Choose your wing" });
      if (area.kind === "society" && !v.flat) ctx.addIssue({ code: "custom", path: ["flat"], message: "Enter your flat" });
      if (area.kind === "houses" && !v.houseNo) ctx.addIssue({ code: "custom", path: ["houseNo"], message: "Enter your house or plot number" });
    });
  type Form = z.infer<typeof schema>;
  const form = useForm<Form>({ resolver: zodResolver(schema), defaultValues: { name: user?.displayName ?? "" } });
  const areaId = useWatch({ control: form.control, name: "areaId" });
  const area = info.areas.find((a) => a.id === areaId);

  const joined = staff ? memberships.some((m) => m.businessId === bid) : links.some((l) => l.businessId === bid);
  useEffect(() => {
    if (joined && user) void rememberRole(user.uid, staff ? "staff" : "customer", bid);
  }, [joined, user, staff, bid]);
  if (joined) {
    return <Navigate to={staff ? `/s/${bid}/today` : `/c/home?v=${bid}`} replace />;
  }

  if (request?.status === "pending") {
    return (
      <PublicPage actions={<Button size="lg" variant="outline" block onClick={() => navigate("/switch")}>Switch role / business</Button>}>
        <EmptyState
          icon={Clock}
          title="Request sent"
          body={`${info.businessName} will approve it soon. This page moves on by itself once they do.`}
          className="mt-16 [&>span]:bg-pending-bg [&>span]:text-pending"
        />
      </PublicPage>
    );
  }

  const send = form.handleSubmit(async (v) => {
    setBusy(true);
    try {
      await requestToJoin(info, v);
      toast.success("Request sent");
    } catch {
      toast.error("Could not send. Check your internet and try again.");
    } finally {
      setBusy(false);
    }
  });

  const errors = form.formState.errors;
  return (
    <PublicPage
      actions={
        <Button size="lg" block disabled={busy || request === undefined} onClick={send}>
          {staff ? "Ask to join the team" : `Ask to join ${info.businessName}`}
        </Button>
      }
    >
      <Intro code={info.code} title={`Join ${info.businessName}`} staff={staff} />
      {request?.status === "rejected" && (
        <p className="flex items-center gap-1.5 text-caption text-danger">
          <CircleX className="size-4" aria-hidden />
          Your last request was not approved. Check your details and ask again.
        </p>
      )}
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
    </PublicPage>
  );
}
