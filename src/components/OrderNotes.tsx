"use client";
import { MessageCircle, Send } from "lucide-react";
import { useState } from "react";
import { data } from "@/lib/data";
import type { OrderNote, Role } from "@/lib/types";
import { fmtTime } from "@/lib/format";
import { inputCls, run } from "./ui";

export function OrderNotes({ orderId, notes, me }: { orderId: string; notes: OrderNote[]; me: Role }) {
  const [open, setOpen] = useState(false);
  const [msg, setMsg] = useState("");
  const mine = notes.filter((n) => n.order_id === orderId);
  const unread = mine.filter((n) => n.author_role !== me && !n.is_read).length;

  return (
    <div>
      <button
        onClick={() => {
          setOpen(!open);
          if (!open) void data.notes.markReadFor(orderId, me);
        }}
        className="flex items-center gap-1.5 text-sm font-medium text-brand-700"
      >
        <MessageCircle size={16} /> Dudas y notas ({mine.length})
        {unread > 0 && <span className="rounded-full bg-red-600 px-1.5 text-xs text-white">{unread} nueva{unread > 1 ? "s" : ""}</span>}
      </button>
      {open && (
        <div className="mt-2 space-y-2 rounded-2xl bg-brand-50/70 p-2.5">
          {mine.length === 0 && <p className="text-sm text-neutral-500">Sin mensajes todavía.</p>}
          {mine.map((n) => (
            <div key={n.id} className={`max-w-[85%] rounded-xl px-3 py-1.5 text-sm ${n.author_role === me ? "ml-auto bg-brand-100" : "bg-white border"}`}>
              <div className="text-xs font-semibold text-neutral-500">{n.author_role === "chef" ? "Cocina" : "Atención"} · {fmtTime(n.created_at)}</div>
              {n.message}
            </div>
          ))}
          <form
            className="flex gap-2"
            onSubmit={async (e) => {
              e.preventDefault();
              const ok = await run(() => data.notes.add(orderId, me, msg).then(() => true));
              if (ok) setMsg("");
            }}
          >
            <input className={inputCls} value={msg} maxLength={500} onChange={(e) => setMsg(e.target.value)} placeholder="Escribe un mensaje…" aria-label="Mensaje" />
            <button className="rounded-xl bg-brand-600 px-3 text-white" aria-label="Enviar"><Send size={18} /></button>
          </form>
        </div>
      )}
    </div>
  );
}
