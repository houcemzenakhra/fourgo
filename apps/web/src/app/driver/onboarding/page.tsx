"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { BadgeCheck, Camera, Car, CheckCircle2, Clock, FileText, GraduationCap, IdCard, Shield, Truck, XCircle, ArrowRight, Images, LogOut } from "lucide-react";
import { Badge, Button, Card, Input, Modal, VanArt, Wordmark, cn, Spinner } from "@/components/ui";
import { useToast } from "@/components/providers";
import { call, compressImage, useMe } from "@/lib/client";
import { PLACES } from "@/lib/geo";
import { VAN_SPECS, type DriverDocs, type VanSize } from "@/lib/types";
import { useRouter } from "next/navigation";

const DOCS: { key: keyof DriverDocs; label: string; hint: string; icon: React.ReactNode; expires?: boolean }[] = [
  { key: "identity", label: "National ID", hint: "Front side, all four corners visible", icon: <IdCard className="size-5" /> },
  { key: "licence", label: "Driving licence", hint: "Category B or C, valid", icon: <Car className="size-5" />, expires: true },
  { key: "registration", label: "Vehicle registration", hint: "Carte grise of the van you'll drive", icon: <FileText className="size-5" /> },
  { key: "insurance", label: "Insurance", hint: "Must cover goods transport", icon: <Shield className="size-5" />, expires: true },
  { key: "photos", label: "Van photos", hint: "Front, back, side and cargo area", icon: <Images className="size-5" /> },
];

const STATUS = {
  todo: { l: "To do", tone: "bg-surface-2 text-fg-2", i: <Clock className="size-3" /> },
  review: { l: "In review", tone: "bg-info-soft text-info", i: <Clock className="size-3" /> },
  approved: { l: "Approved", tone: "bg-success-soft text-success", i: <CheckCircle2 className="size-3" /> },
  rejected: { l: "Rejected", tone: "bg-danger-soft text-danger", i: <XCircle className="size-3" /> },
};

const QUIZ = [
  { q: "When do you take photos of the items?", a: ["Only if the customer asks", "Before loading and at drop-off", "Never"], ok: 1 },
  { q: "The customer wants to add a wardrobe. What do you do?", a: ["Ask for cash on the spot", "Request a price change in the app", "Refuse"], ok: 1 },
  { q: "How do you finish a job?", a: ["Press finish when you leave", "Enter the customer's PIN after unloading", "Wait for the customer to finish it"], ok: 1 },
];

export default function Onboarding() {
  const toast = useToast();
  const router = useRouter();
  const { user, driver, mutate } = useMe();
  const [uploading, setUploading] = useState<string | null>(null);
  const [expiry, setExpiry] = useState<Record<string, string>>({});
  const [vehicle, setVehicle] = useState({ vanSize: "M" as VanSize, vanModel: "", plate: "", vanColor: "White", home: "kouba" });
  const [savingV, setSavingV] = useState(false);
  const [training, setTraining] = useState(false);
  const [trained, setTrained] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const target = useRef<keyof DriverDocs | null>(null);

  useEffect(() => {
    setTrained(localStorage.getItem("fg_trained") === "1");
    if (driver?.vanModel) setVehicle((v) => ({ ...v, vanSize: driver.vanSize, vanModel: driver.vanModel, plate: driver.plate, vanColor: driver.vanColor }));
    const i = setInterval(() => mutate(), 6000);
    return () => clearInterval(i);
  }, [driver?.vanModel]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!user || !driver) return <div className="flex h-dvh items-center justify-center"><Spinner className="size-8" /></div>;
  const docs = DOCS.map((d) => ({ ...d, s: driver.docs[d.key]?.status ?? "todo" }));
  const vehicleDone = !!driver.vanModel && !!driver.plate;
  const done = docs.filter((d) => d.s !== "todo" && d.s !== "rejected").length + (vehicleDone ? 1 : 0) + (trained ? 1 : 0);
  const total = DOCS.length + 2;
  const approved = driver.status === "approved";

  async function upload(file: File) {
    const key = target.current;
    if (!key) return;
    setUploading(key);
    try {
      const data = await compressImage(file, 1800, 0.8, "doc");
      await call("/api/driver/onboarding", { body: { doc: key, file: data, expires: expiry[key] } });
      await mutate();
      toast("success", "Uploaded. We review documents within 24 hours.");
    } catch (e) {
      toast("error", (e as Error).message);
    } finally {
      setUploading(null);
    }
  }

  return (
    <div className="mx-auto max-w-2xl px-5 pb-16 pt-[max(1.25rem,env(safe-area-inset-top))]">
      <div className="flex items-center justify-between">
        <Wordmark />
        <button onClick={async () => { await call("/api/auth/logout", { method: "POST" }); await mutate(); router.replace("/"); }} className="flex items-center gap-1.5 text-label text-fg-2"><LogOut className="size-4" /> Sign out</button>
      </div>

      <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="mt-8">
        <h1 className="text-title-l">{approved ? "You're approved" : `Welcome, ${user.name.split(" ")[0]}`}</h1>
        <p className="mt-1 text-body-m text-fg-2">{approved ? "Everything checks out. Go online to start receiving jobs." : "Finish these steps to start driving with Fourgo. A person checks every document."}</p>
        <div className="mt-5 flex items-center gap-3">
          <div className="h-2 flex-1 overflow-hidden rounded-full bg-surface-2">
            <motion.div className="h-full rounded-full bg-brand" initial={{ width: 0 }} animate={{ width: `${(done / total) * 100}%` }} transition={{ type: "spring", stiffness: 80, damping: 18 }} />
          </div>
          <span className="text-label tabular">{done} of {total}</span>
        </div>
        {approved && <Link href="/driver"><Button full size="lg" className="mt-5" icon={<Truck className="size-5" />}>Go to the driver app <ArrowRight className="size-5 rtl:rotate-180" /></Button></Link>}
        {driver.status === "pending" && done === total && (
          <Card className="mt-5 flex items-center gap-3 border-info/30 bg-info-soft p-4">
            <BadgeCheck className="size-6 text-info" />
            <p className="text-body-m">All set. Our team is reviewing your documents, usually within 24 hours.</p>
          </Card>
        )}
      </motion.div>

      <h2 className="mb-3 mt-8 text-title-m">Documents</h2>
      <div className="space-y-2">
        {docs.map((d, i) => {
          const st = STATUS[d.s];
          const reason = driver.docs[d.key]?.reason;
          return (
            <motion.div key={d.key} initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: i * 0.05 }}>
              <Card className={cn("p-4", d.s === "rejected" && "border-danger/40")}>
                <div className="flex items-center gap-3">
                  <span className={cn("flex size-11 items-center justify-center rounded-full", d.s === "approved" ? "bg-success-soft text-success" : "bg-surface-1 text-fg-2")}>{d.icon}</span>
                  <div className="min-w-0 flex-1">
                    <p className="text-body-m font-semibold">{d.label}</p>
                    <p className="text-caption text-fg-2">{reason ?? d.hint}</p>
                  </div>
                  <Badge tone={st.tone}>{st.i}{st.l}</Badge>
                </div>
                {(d.s === "todo" || d.s === "rejected") && (
                  <div className="mt-3 flex flex-wrap items-end gap-2">
                    {d.expires && <Input className="min-w-40 flex-1" label="Expiry date" type="date" value={expiry[d.key] ?? ""} onChange={(e) => setExpiry({ ...expiry, [d.key]: e.target.value })} />}
                    <Button variant="dark" icon={<Camera className="size-4" />} loading={uploading === d.key} disabled={d.expires && !expiry[d.key]} onClick={() => { target.current = d.key; fileRef.current?.click(); }}>
                      {d.s === "rejected" ? "Upload again" : "Take photo"}
                    </Button>
                  </div>
                )}
              </Card>
            </motion.div>
          );
        })}
      </div>
      <input ref={fileRef} type="file" accept="image/*" capture="environment" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) upload(f); e.target.value = ""; }} />

      <h2 className="mb-3 mt-8 text-title-m">Your van</h2>
      <Card className="p-4">
        <div className="grid grid-cols-3 gap-2">
          {(["S", "M", "L"] as VanSize[]).map((v) => (
            <button key={v} onClick={() => setVehicle({ ...vehicle, vanSize: v })} className={cn("rounded-[12px] border-2 p-2.5 text-start", vehicle.vanSize === v ? "border-brand bg-brand-soft/40" : "border-line")}>
              <VanArt size={v} active={vehicle.vanSize === v} className="h-10 w-full" />
              <p className="mt-1 text-label">{VAN_SPECS[v].label}</p>
              <p className="text-caption text-fg-3">{VAN_SPECS[v].m3} m³ · {VAN_SPECS[v].dims}</p>
            </button>
          ))}
        </div>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <Input label="Make & model" placeholder="Renault Master" value={vehicle.vanModel} onChange={(e) => setVehicle({ ...vehicle, vanModel: e.target.value })} />
          <Input label="Plate number" placeholder="12345-121-16" value={vehicle.plate} onChange={(e) => setVehicle({ ...vehicle, plate: e.target.value })} dir="ltr" />
          <Input label="Colour" value={vehicle.vanColor} onChange={(e) => setVehicle({ ...vehicle, vanColor: e.target.value })} />
          <label className="text-label text-fg-2">
            Home base
            <select value={vehicle.home} onChange={(e) => setVehicle({ ...vehicle, home: e.target.value })} className="mt-1.5 h-12 w-full rounded-[10px] border border-line bg-surface-0 px-3 text-body-m text-fg outline-none focus:border-brand">
              {PLACES.filter((p) => p.kind !== "landmark").map((p) => <option key={p.id} value={p.id}>{p.name}{p.kind === "district" ? `, ${p.city}` : ""}</option>)}
            </select>
          </label>
        </div>
        <Button full className="mt-4" variant={vehicleDone ? "secondary" : "primary"} loading={savingV} onClick={async () => {
          setSavingV(true);
          try {
            await call("/api/driver/onboarding", { body: { vehicle } });
            await mutate();
            toast("success", "Vehicle saved");
          } catch (e) {
            toast("error", (e as Error).message);
          } finally {
            setSavingV(false);
          }
        }}>{vehicleDone ? "Update vehicle" : "Save vehicle"}</Button>
      </Card>

      <h2 id="training" className="mb-3 mt-8 text-title-m">Training · 5 minutes</h2>
      <Card className="flex items-center gap-3 p-4">
        <span className={cn("flex size-11 items-center justify-center rounded-full", trained ? "bg-success-soft text-success" : "bg-brand-soft text-accent-ink")}><GraduationCap className="size-5" /></span>
        <div className="flex-1">
          <p className="text-body-m font-semibold">Handling items, photo proof, customer etiquette</p>
          <p className="text-caption text-fg-2">{trained ? "Completed" : "3 short lessons and a quiz"}</p>
        </div>
        <Button size="sm" variant={trained ? "secondary" : "primary"} onClick={() => setTraining(true)}>{trained ? "Review" : "Start"}</Button>
      </Card>
      <Training open={training} onClose={() => setTraining(false)} onPass={() => { localStorage.setItem("fg_trained", "1"); setTrained(true); setTraining(false); toast("success", "Training complete"); }} />
    </div>
  );
}

function Training({ open, onClose, onPass }: { open: boolean; onClose: () => void; onPass: () => void }) {
  const [i, setI] = useState(0);
  const [answers, setAnswers] = useState<number[]>([]);
  const lessons = [
    { t: "Handle with care", b: "Wrap fragile items, lift with your legs, and never stack heavy boxes on furniture. Use straps in the van." },
    { t: "Photos protect you", b: "Take at least two photos before loading and two at drop-off. They settle damage claims in your favour when you did it right." },
    { t: "Prices change only in the app", b: "Extra items, stops or waiting go through 'Add extra'. The customer approves before you collect anything more." },
  ];
  const step = i < lessons.length ? "lesson" : i < lessons.length + QUIZ.length ? "quiz" : "result";
  const q = QUIZ[i - lessons.length];
  const score = answers.filter((a, k) => a === QUIZ[k].ok).length;
  return (
    <Modal open={open} onClose={onClose} title="Driver training">
      <div className="mb-4 flex gap-1">{Array.from({ length: lessons.length + QUIZ.length }).map((_, k) => <div key={k} className={cn("h-1 flex-1 rounded-full", k < i ? "bg-brand" : "bg-surface-2")} />)}</div>
      <AnimatePresence mode="wait">
        <motion.div key={i} initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -20 }}>
          {step === "lesson" && (
            <>
              <p className="text-title-m">{lessons[i].t}</p>
              <p className="mt-2 text-body-m text-fg-2">{lessons[i].b}</p>
              <Button full className="mt-6" onClick={() => setI(i + 1)}>Next</Button>
            </>
          )}
          {step === "quiz" && (
            <>
              <p className="text-title-m">{q.q}</p>
              <div className="mt-4 space-y-2">
                {q.a.map((a, k) => (
                  <button key={k} onClick={() => { setAnswers([...answers, k]); setI(i + 1); }} className="w-full rounded-[12px] border border-line p-3.5 text-start text-body-m hover:border-brand hover:bg-brand-soft/40">{a}</button>
                ))}
              </div>
            </>
          )}
          {step === "result" && (
            <div className="text-center">
              <p className="text-display">{score}/{QUIZ.length}</p>
              <p className="mt-2 text-body-m text-fg-2">{score === QUIZ.length ? "Perfect. You're ready." : "Review the lessons and try again."}</p>
              <Button full className="mt-6" onClick={() => (score === QUIZ.length ? onPass() : (setI(0), setAnswers([])))}>{score === QUIZ.length ? "Finish" : "Try again"}</Button>
            </div>
          )}
        </motion.div>
      </AnimatePresence>
    </Modal>
  );
}
