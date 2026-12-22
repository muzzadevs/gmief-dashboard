"use client";

import { useEffect, useId, useRef, type ReactNode } from "react";
import dynamic from "next/dynamic";
import { X } from "lucide-react";
import type { CredentialArtworkData } from "@/lib/credentialArtwork";

const CredentialCard3D = dynamic(() => import("@/app/components/CredentialCard3D"), { ssr: false });

export function CredencialDialog({ title, children, onClose, busy, wide }: {
  title: string;
  children: ReactNode;
  onClose: () => void;
  busy?: boolean;
  wide?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onCancel={(event) => { event.preventDefault(); if (!busy) onClose(); }}
      className={`m-auto max-h-[90dvh] w-[calc(100%-2rem)] rounded-2xl p-5 shadow-2xl backdrop:bg-black/80 ${wide ? "max-w-3xl bg-slate-950 text-white" : "max-w-lg bg-white text-slate-800"}`}
    >
      <div className="mb-4 flex items-start justify-between gap-3">
        <h2 id={titleId} className="break-words text-lg font-bold">{title}</h2>
        <button type="button" aria-label="Cerrar" disabled={busy} onClick={onClose} className="shrink-0 rounded-lg p-1.5 hover:bg-slate-500/20 disabled:opacity-50">
          <X className="size-5" aria-hidden="true" />
        </button>
      </div>
      {children}
    </dialog>
  );
}

export function CredencialPreview({ data, title, action, busy, error, onAction, onClose }: {
  data: CredentialArtworkData;
  title: string;
  action: string;
  busy?: boolean;
  error?: string;
  onAction: () => void;
  onClose: () => void;
}) {
  return (
    <CredencialDialog title={title} busy={busy} wide onClose={onClose}>
      <CredentialCard3D data={data} />
      {error && <p role="alert" className="mt-3 text-sm text-red-200">{error}</p>}
      <div className="mt-4 flex justify-center">
        <button type="button" className="btn-primary bg-amber-600 text-white hover:bg-amber-700 disabled:opacity-50" disabled={busy} onClick={onAction}>
          {busy ? "Preparando PDF…" : action}
        </button>
      </div>
    </CredencialDialog>
  );
}
