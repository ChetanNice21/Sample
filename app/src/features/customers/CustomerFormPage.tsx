import { parseRupees, type PlanLine, type Schedule } from "@doordelee/shared";
import { addMonths } from "date-fns";
import { format } from "@/i18n/date";
import { ArrowLeft, Check, TriangleAlert } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { toast } from "sonner";
import { FormField } from "@/components/app/FormField";
import { Select } from "@/components/app/SelectField";
import { SegmentedControl } from "@/components/app/SegmentedControl";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { StepCard } from "@/features/setup/WizardLayout";
import { useOwner } from "@/features/owner/owner-context";
import { db } from "@/lib/firebase";
import { doc, getDoc } from "firebase/firestore";
import type { Customer } from "@doordelee/shared";
import { createCustomer, findAtSameAddress, updateCustomer, type CustomerRow, type DueDraft } from "./data";
import { AddTabs } from "./AddTabs";
import { PlanEditor } from "./PlanEditor";

const months = () => {
  const now = new Date();
  return Array.from({ length: 12 }, (_, i) => {
    const d = addMonths(now, -i);
    return { value: format(d, "yyyy-MM"), label: format(d, "MMMM yyyy") };
  });
};

/** Add customer (W5 flat version, AC_h_m house or plot version, AC_d desktop) and edit details. */
export default function CustomerFormPage() {
  const { id } = useParams();
  const { base } = useOwner();
  const navigate = useNavigate();
  const editing = !!id;
  const [loaded, setLoaded] = useState(!editing);
  const [kind, setKind] = useState<"flat" | "house">("flat");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [areaId, setAreaId] = useState("");
  const [wingId, setWingId] = useState("");
  const [flat, setFlat] = useState("");
  const [houseNo, setHouseNo] = useState("");
  const [address, setAddress] = useState("");
  const [lines, setLines] = useState<PlanLine[]>([]);
  const [schedule, setSchedule] = useState<Schedule>({ kind: "daily" });
  const [dueAmount, setDueAmount] = useState("");
  const [duePeriod, setDuePeriod] = useState("before");
  const [dueNote, setDueNote] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [dup, setDup] = useState<CustomerRow | null>(null);
  const [dupOk, setDupOk] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!id) return;
    void getDoc(doc(db, "businesses", base.bid, "customers", id)).then((s) => {
      const c = s.data() as Customer | undefined;
      if (c) {
        setName(c.name);
        setPhone(c.phone ?? "");
        setAreaId(c.areaId ?? "");
        setWingId(c.wingId ?? "");
        setFlat(c.flat ?? "");
        setHouseNo(c.houseNo ?? "");
        setAddress(c.address ?? "");
        setKind(c.houseNo ? "house" : "flat");
      }
      setLoaded(true);
    });
  }, [id, base.bid]);

  const areas = base.areas.filter((a) => (kind === "flat" ? a.kind === "society" : a.kind === "houses"));
  const area = base.areas.find((a) => a.id === areaId);
  const where = useMemo(
    () => ({
      areaId: areaId || null,
      wingId: kind === "flat" && area?.wings.length ? wingId || null : null,
      flat: kind === "flat" ? flat.trim() || null : null,
      houseNo: kind === "house" ? houseNo.trim() || null : null,
    }),
    [areaId, wingId, flat, houseNo, kind, area],
  );

  // Warn when someone already lives at this address.
  useEffect(() => {
    let live = true;
    const t = setTimeout(() => {
      void findAtSameAddress(base.bid, where, id).then((hit) => {
        if (!live) return;
        setDup(hit);
        setDupOk(false);
      });
    }, 350);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [base.bid, where, id]);

  const wingName = area?.wings.find((w) => w.id === wingId)?.name;
  const dupAt = dup && [area?.name, wingName && `Wing ${wingName}`, dup.flat ? `flat ${dup.flat}` : dup.houseNo ? `house ${dup.houseNo}` : ""].filter(Boolean).join(", ");

  const save = () => {
    const errs: Record<string, string> = {};
    if (name.trim().length < 2) errs.name = "Enter the customer's name";
    if (phone && !/^[6-9]\d{9}$/.test(phone)) errs.phone = "Enter a 10-digit mobile number";
    if (!areaId) errs.area = kind === "flat" ? "Choose the society" : "Choose the area";
    if (kind === "flat" && area?.wings.length && !wingId) errs.wing = "Choose the wing or building";
    if (kind === "flat" && !flat.trim()) errs.flat = "Enter the flat number";
    if (kind === "house" && !houseNo.trim()) errs.houseNo = "Enter the house or plot number";
    let due: DueDraft | null = null;
    if (!editing && dueAmount.trim()) {
      const paise = parseRupees(dueAmount);
      if (paise == null) errs.due = "Enter an amount like 1200";
      else due = { amountPaise: paise, period: duePeriod, note: dueNote.trim() };
    }
    setErrors(errs);
    if (Object.keys(errs).length) return;
    if (dup && !dupOk) return void toast.error("Someone already lives at this address. Tap Add anyway to save.");
    setSaving(true);
    const input = {
      name: name.trim(),
      phone: phone || null,
      areaId,
      wingId: where.wingId,
      flat: where.flat,
      houseNo: where.houseNo,
      address: kind === "house" ? address.trim() || null : null,
    };
    if (editing) {
      updateCustomer(base.bid, id, input);
      navigate(`/o/${base.bid}/customers/${id}`);
    } else {
      const cid = createCustomer(base.bid, base.tz, input, schedule, lines, due ? [due] : []);
      toast.success(`${input.name} added`);
      navigate(`/o/${base.bid}/customers/${cid}`);
    }
  };

  if (!loaded) return <p className="text-muted-foreground" aria-busy>Loading…</p>;

  return (
    <>
      <div className="flex items-center gap-3">
        <Button size="icon-sm" variant="outline" aria-label="Back" onClick={() => navigate(-1)}><ArrowLeft /></Button>
        <h1 className="font-display text-heading">{editing ? "Edit customer" : "Add customer"}</h1>
      </div>

      {!editing && <AddTabs bid={base.bid} current="manual" />}

      <div className="grid items-start gap-4 min-[1200px]:grid-cols-2">
        <div className="flex flex-col gap-4">
          <StepCard>
            <FormField label="Customer name" error={errors.name}>
              <Input placeholder="e.g. Mr. Patil" value={name} onChange={(e) => setName(e.target.value)} autoComplete="off" />
            </FormField>
            <FormField label="Phone number (optional)" error={errors.phone} hint="Customers without a phone are fine. You can still send bills on WhatsApp later.">
              <Input inputMode="numeric" maxLength={10} placeholder="10-digit mobile" value={phone} onChange={(e) => setPhone(e.target.value.replace(/\D/g, ""))} />
            </FormField>
          </StepCard>

          <StepCard title="Where do they live?">
            <SegmentedControl
              label="Kind of home"
              options={[{ value: "flat", label: "Flat in a society" }, { value: "house", label: "House or plot" }]}
              value={kind}
              onChange={(k) => { setKind(k); setAreaId(""); setWingId(""); }}
            />
            {areas.length === 0 ? (
              <p className="text-caption text-muted-foreground">
                No {kind === "flat" ? "societies" : "house areas"} yet. <Link className="font-bold text-primary underline" to={`/o/${base.bid}/setup/3`}>Add one in setup</Link>.
              </p>
            ) : (
              <>
                <FormField label={kind === "flat" ? "Society" : "Area"} error={errors.area}>
                  <Select value={areaId} onChange={(e) => { setAreaId(e.target.value); setWingId(""); }}>
                    <option value="">Select…</option>
                    {areas.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
                  </Select>
                </FormField>
                {kind === "flat" && area && area.wings.length > 0 && (
                  <FormField label="Wing or building" error={errors.wing} hint="Lists only the wings you added for this society.">
                    <Select value={wingId} onChange={(e) => setWingId(e.target.value)}>
                      <option value="">Select…</option>
                      {area.wings.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
                    </Select>
                  </FormField>
                )}
                {kind === "flat" ? (
                  <FormField label="Flat number" error={errors.flat}>
                    <Input value={flat} onChange={(e) => setFlat(e.target.value)} placeholder="e.g. 302" />
                  </FormField>
                ) : (
                  <>
                    <FormField label="House or plot number" error={errors.houseNo}>
                      <Input value={houseNo} onChange={(e) => setHouseNo(e.target.value)} placeholder="e.g. 14" />
                    </FormField>
                    <FormField label="Address or landmark (optional)">
                      <Input value={address} onChange={(e) => setAddress(e.target.value)} placeholder="e.g. next to the temple" />
                    </FormField>
                  </>
                )}
              </>
            )}
            {dup && (
              <div role="alert" className="flex flex-col gap-3 rounded-[12px] bg-warn-bg p-3 text-warn">
                <p className="flex items-start gap-2.5 text-label font-bold">
                  <TriangleAlert className="mt-0.5 size-5 shrink-0" aria-hidden />
                  {dup.name} already lives at {dupAt}.
                </p>
                <div className="grid grid-cols-2 gap-3">
                  <Button variant="outline" onClick={() => navigate(`/o/${base.bid}/customers/${dup.id}`)}>View {dup.name.split(" ")[0]}</Button>
                  <Button variant="secondary" className="bg-success-bg text-primary" onClick={() => setDupOk(true)} aria-pressed={dupOk}>
                    {dupOk ? <><Check aria-hidden /> Okay</> : "Add anyway"}
                  </Button>
                </div>
              </div>
            )}
          </StepCard>
        </div>

        {!editing && (
          <div className="flex flex-col gap-4">
            <StepCard title="Default order" hint="What they get on every scheduled day. You can change it later.">
              <PlanEditor items={base.items} lines={lines} schedule={schedule} onLines={setLines} onSchedule={setSchedule} />
            </StepCard>
            <StepCard title="Previous dues (optional)" hint="Moving from a paper diary? Add what they already owe. You can add more later from their page.">
              <div className="grid grid-cols-2 gap-3">
                <FormField label="Amount" error={errors.due}>
                  <Input inputMode="decimal" placeholder="₹ 0" value={dueAmount} onChange={(e) => setDueAmount(e.target.value)} />
                </FormField>
                <FormField label="For month">
                  <Select value={duePeriod} onChange={(e) => setDuePeriod(e.target.value)}>
                    <option value="before">Before using DoorDelee</option>
                    {months().map((m) => <option key={m.value} value={m.value}>{m.label}</option>)}
                  </Select>
                </FormField>
              </div>
              <FormField label="Note (optional)">
                <Input placeholder="e.g. pending since Diwali" value={dueNote} onChange={(e) => setDueNote(e.target.value)} />
              </FormField>
            </StepCard>
          </div>
        )}
      </div>

      <div className="sticky bottom-[72px] min-[1200px]:static">
        <Button size="lg" block onClick={save} disabled={saving} className="min-[1200px]:w-auto min-[1200px]:px-10">
          <Check aria-hidden /> Save customer
        </Button>
      </div>
    </>
  );
}

