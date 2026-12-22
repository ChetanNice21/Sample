import { parseJoinInput, type JoinRequest } from "@doordelee/shared";
import { zodResolver } from "@hookform/resolvers/zod";
import { doc, onSnapshot } from "firebase/firestore";
import { CircleX, Clock } from "lucide-react";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { useForm, useWatch } from "react-hook-form";
import { Navigate, useNavigate, useParams } from "react-router";
import { toast } from "sonner";
import { z } from "zod";
import logoMark from "@/assets/brand/logo-mark.svg";
import { AuthButtons } from "@/components/app/AuthButtons";
import { CodeCard } from "@/components/app/CodeCard";
import { EmptyState } from "@/components/app/EmptyState";
import { FormField } from "@/components/app/FormField";
import { LazyPhoneSignInSheet as PhoneSignInSheet } from "@/components/app/LazyPhoneSignInSheet";
import { PublicPage } from "@/components/app/PublicPage";
import { Select } from "@/components/app/SelectField";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { features } from "@/config/features";
import { rememberRole, signInWithGoogle } from "@/lib/auth-actions";
import { LINK_NEEDED } from "@/lib/email-auth";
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
  const { t } = useTranslation(["join", "common"]);
  const navigate = useNavigate();
  const [value, setValue] = useState("");
  const [error, setError] = useState<string>();
  const go = () => {
    const c = parseJoinInput(value);
    if (!c) return setError(t("enterCodeErr"));
    navigate(`/join/${c}`);
  };
  return (
    <PublicPage actions={<Button size="lg" block onClick={go}>{t("common:continue")}</Button>}>
      <img src={logoMark} alt="" className="size-14 rounded-[22%]" />
      <div className="flex flex-col gap-2">
        <h1 className="font-display text-display">{t("joinVendorTitle")}</h1>
        <p className="text-muted-foreground">{t("enterCodeBody")}</p>
      </div>
      <FormField label={t("codeOrLink")} error={error}>
        <Input value={value} onChange={(e) => setValue(e.target.value)} inputMode="numeric" placeholder="482 913" onKeyDown={(e) => e.key === "Enter" && go()} />
      </FormField>
    </PublicPage>
  );
}

function JoinWithCode({ code }: { code: string }) {
  const { t } = useTranslation("join");
  const { user } = useAuth();
  const [info, setInfo] = useState<JoinCodeInfo | null | undefined>(undefined);

  useEffect(() => {
    if (!user) return;
    lookupJoinCode(code).then(setInfo, () => setInfo(null));
  }, [code, user]);

  if (!user) return <SignedOut code={code} />;
  if (info === undefined) return <Intro code={code} title={t("checkingCode")} />;
  if (info === null) return <BadCode />;
  return <RequestForm info={info} />;
}

function Intro({ code, title, staff }: { code: string; title: string; staff?: boolean }) {
  const { t } = useTranslation("join");
  return (
    <>
      <img src={logoMark} alt="" className="size-14 rounded-[22%]" />
      <div className="flex flex-col gap-2">
        <span className="text-label font-semibold text-muted-foreground">{t("youAreInvited")}</span>
        <h1 className="font-display text-display">{title}</h1>
        <p className="text-muted-foreground">
          {staff ? t("introStaff") : t("introCustomer")}
        </p>
      </div>
      <CodeCard code={code} />
    </>
  );
}

function SignedOut({ code }: { code: string }) {
  const { t } = useTranslation(["join", "auth"]);
  const [phoneOpen, setPhoneOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const google = async () => {
    setBusy(true);
    try {
      await signInWithGoogle();
    } catch (e) {
      // Popup closed: stay on this page. Same email with a password account: sign in on Welcome to link Google.
      if ((e as { code?: string } | null)?.code === LINK_NEEDED) toast.info(t("auth:linkGoogle"), { duration: 10_000 });
    } finally {
      setBusy(false);
    }
  };
  return (
    <PublicPage actions={<AuthButtons busy={busy} onGoogle={google} onPhone={() => setPhoneOpen(true)} />}>
      <Intro code={code} title={t("joinVendorTitle")} />
      <p className="text-caption text-muted-foreground">{t("signInToSee")}</p>
      {features.phoneAuth && <PhoneSignInSheet open={phoneOpen} onOpenChange={setPhoneOpen} />}
    </PublicPage>
  );
}

function BadCode() {
  const { t } = useTranslation("join");
  const navigate = useNavigate();
  return (
    <PublicPage actions={<Button size="lg" variant="outline" block onClick={() => navigate("/join")}>{t("enterAnother")}</Button>}>
      <EmptyState
        icon={CircleX}
        title={t("badCodeTitle")}
        body={t("badCodeBody")}
        className="mt-16 [&>span]:bg-danger-bg [&>span]:text-danger"
      />
    </PublicPage>
  );
}

function RequestForm({ info }: { info: JoinCodeInfo }) {
  const { t } = useTranslation("join");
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
      name: z.string().trim().min(2, t("nameErr")).max(80),
      areaId: needsForm ? z.string().min(1, t("areaErr")) : z.string().optional(),
      wingId: z.string().optional(),
      flat: z.string().trim().max(20).optional(),
      houseNo: z.string().trim().max(40).optional(),
    })
    .superRefine((v, ctx) => {
      const area = info.areas.find((a) => a.id === v.areaId);
      if (!area) return;
      if (area.wings.length && !v.wingId) ctx.addIssue({ code: "custom", path: ["wingId"], message: t("wingErr") });
      if (area.kind === "society" && !v.flat) ctx.addIssue({ code: "custom", path: ["flat"], message: t("flatErr") });
      if (area.kind === "houses" && !v.houseNo) ctx.addIssue({ code: "custom", path: ["houseNo"], message: t("houseErr") });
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
      <PublicPage actions={<Button size="lg" variant="outline" block onClick={() => navigate("/switch")}>{t("switchRole")}</Button>}>
        <EmptyState
          icon={Clock}
          title={t("requestSent")}
          body={t("requestSentBody", { name: info.businessName })}
          className="mt-16 [&>span]:bg-pending-bg [&>span]:text-pending"
        />
      </PublicPage>
    );
  }

  const send = form.handleSubmit(async (v) => {
    setBusy(true);
    try {
      await requestToJoin(info, v);
      toast.success(t("requestSent"));
    } catch {
      toast.error(t("sendFailed"));
    } finally {
      setBusy(false);
    }
  });

  const errors = form.formState.errors;
  return (
    <PublicPage
      actions={
        <Button size="lg" block disabled={busy || request === undefined} onClick={send}>
          {staff ? t("askJoinTeam") : t("askJoin", { name: info.businessName })}
        </Button>
      }
    >
      <Intro code={info.code} title={t("joinName", { name: info.businessName })} staff={staff} />
      {request?.status === "rejected" && (
        <p className="flex items-center gap-1.5 text-caption text-danger">
          <CircleX className="size-4" aria-hidden />
          {t("rejected")}
        </p>
      )}
      <form className="flex flex-col gap-4" onSubmit={(e) => e.preventDefault()} noValidate>
        <FormField label={t("yourName")} error={errors.name?.message}>
          <Input {...form.register("name")} placeholder={t("namePh")} autoComplete="name" />
        </FormField>
        {needsForm && (
          <>
            <div className="grid grid-cols-[1fr_110px] gap-3">
              <FormField label={area?.kind === "houses" ? t("area") : t("society")} error={errors.areaId?.message}>
                <Select {...form.register("areaId")} defaultValue="">
                  <option value="" disabled>{t("choose")}</option>
                  {info.areas.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
                </Select>
              </FormField>
              {area?.kind === "houses" ? (
                <FormField label={t("houseNo")} error={errors.houseNo?.message}>
                  <Input {...form.register("houseNo")} placeholder="12" />
                </FormField>
              ) : (
                <FormField label={t("flat")} error={errors.flat?.message}>
                  <Input {...form.register("flat")} placeholder="C-3" autoCapitalize="characters" />
                </FormField>
              )}
            </div>
            {!!area?.wings.length && (
              <FormField label={t("wingBuilding")} error={errors.wingId?.message}>
                <Select {...form.register("wingId")} defaultValue="">
                  <option value="" disabled>{t("choose")}</option>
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
