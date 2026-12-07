"use client";
import { useEffect, useRef, useState } from "react";
import useSWR from "swr";
import { motion } from "motion/react";
import { Send, ImagePlus } from "lucide-react";
import { Modal, Spinner, cn } from "@/components/ui";
import { call, compressImage, fmtTime } from "@/lib/client";
import { useI18n, useToast } from "@/components/providers";

type Msg = { id: string; senderId: string; body: string; image: string | null; createdAt: number };

export function ChatModal({ jobId, open, onClose, title, quick }: { jobId: string; open: boolean; onClose: () => void; title: string; quick: string[] }) {
  const { t, lang } = useI18n();
  const toast = useToast();
  const { data, mutate } = useSWR<{ messages: Msg[]; me: string }>(open ? `/api/jobs/${jobId}/messages` : null, { refreshInterval: 20000 });
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const end = useRef<HTMLDivElement>(null);
  const file = useRef<HTMLInputElement>(null);
  useEffect(() => end.current?.scrollIntoView({ behavior: "smooth" }), [data?.messages.length]);

  async function send(body: string, image?: string) {
    if (!body.trim() && !image) return;
    setSending(true);
    try {
      const r = await call<{ messages: Msg[]; me: string }>(`/api/jobs/${jobId}/messages`, { body: { body, image } });
      mutate(r, false);
      setText("");
    } catch (e) {
      toast("error", (e as Error).message);
    } finally {
      setSending(false);
    }
  }

  return (
    <Modal open={open} onClose={onClose} title={title}>
      <div className="flex h-[52dvh] flex-col">
        <div className="flex-1 space-y-2 overflow-y-auto py-2">
          {!data && <div className="flex justify-center py-10"><Spinner /></div>}
          {data?.messages.length === 0 && <p className="py-10 text-center text-body-m text-fg-3">Messages are private. Phone numbers stay hidden.</p>}
          {data?.messages.map((m) => {
            const mine = m.senderId === data.me;
            return (
              <motion.div key={m.id} initial={{ opacity: 0, y: 8, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} className={cn("flex", mine ? "justify-end" : "justify-start")}>
                <div className={cn("max-w-[78%] rounded-[16px] px-3.5 py-2 text-body-m", mine ? "rounded-ee-[4px] bg-brand text-ink" : "rounded-es-[4px] bg-surface-1")}>
                  {m.image && <img src={m.image} alt="Shared photo" className="mb-1.5 max-h-48 rounded-[10px]" />}
                  {m.body}
                  <span className={cn("mt-0.5 block text-[10px]", mine ? "text-ink/70" : "text-fg-3")}>{fmtTime(m.createdAt, lang)}{mine ? " · ✓✓" : ""}</span>
                </div>
              </motion.div>
            );
          })}
          <div ref={end} />
        </div>
        <div className="-mx-5 flex gap-2 overflow-x-auto px-5 py-2 no-scrollbar">
          {quick.map((q) => (
            <button key={q} onClick={() => send(q)} className="shrink-0 rounded-full border border-line px-3 py-1.5 text-label hover:bg-surface-1">{q}</button>
          ))}
        </div>
        <form onSubmit={(e) => { e.preventDefault(); send(text); }} className="flex items-center gap-2 border-t border-line pt-3">
          <button type="button" onClick={() => file.current?.click()} aria-label="Attach photo" className="flex size-11 items-center justify-center rounded-full text-fg-2 hover:bg-surface-1"><ImagePlus className="size-5" /></button>
          <input ref={file} type="file" accept="image/*" className="hidden" onChange={async (e) => { const f = e.target.files?.[0]; if (f) send("", await compressImage(f, 1200, 0.75, "chat")); e.target.value = ""; }} />
          <input value={text} onChange={(e) => setText(e.target.value)} placeholder={t("track.chat")} aria-label="Message" className="h-11 flex-1 rounded-full border border-line bg-surface-0 px-4 text-body-m outline-none focus:border-brand" />
          <motion.button whileTap={{ scale: 0.9 }} disabled={sending || !text.trim()} aria-label="Send" className="flex size-11 items-center justify-center rounded-full bg-brand text-ink disabled:opacity-40"><Send className="size-5 rtl:rotate-180" /></motion.button>
        </form>
      </div>
    </Modal>
  );
}
