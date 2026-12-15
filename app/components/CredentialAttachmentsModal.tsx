"use client";

import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { ArrowLeft, X, ZoomIn, ZoomOut } from "lucide-react";

type Attachment = { id: number };

export default function CredentialAttachmentsModal({ solicitudId, adjuntos, onClose }: {
  solicitudId: number;
  adjuntos: Attachment[];
  onClose: () => void;
}) {
  const [selected, setSelected] = useState<number | null>(null);
  const [zoom, setZoom] = useState(false);
  const dialog = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const previouslyFocused = document.activeElement as HTMLElement | null;
    dialog.current?.focus();
    return () => previouslyFocused?.focus();
  }, []);

  useEffect(() => {
    dialog.current?.focus();
  }, [selected]);

  const src = (id: number) => `/api/solicitudes-credencial/${solicitudId}/adjuntos/${id}`;
  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === "Escape") {
      event.preventDefault();
      if (selected !== null) { setSelected(null); setZoom(false); }
      else onClose();
    }
    if (event.key === "Tab") {
      const buttons = Array.from(dialog.current?.querySelectorAll<HTMLButtonElement>("button:not(:disabled)") || []);
      if (!buttons.length) return;
      const first = buttons[0];
      const last = buttons[buttons.length - 1];
      if (event.shiftKey && (document.activeElement === first || document.activeElement === dialog.current)) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    }
  };

  return (
    <div className="fixed inset-0 z-modal flex items-center justify-center bg-black/80 p-3 sm:p-6" onClick={onClose}>
      <div ref={dialog} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby="adjuntos-modal-titulo" onKeyDown={handleKeyDown} onClick={(event) => event.stopPropagation()} className="flex max-h-[90dvh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl bg-white text-slate-900 shadow-2xl outline-none">
        <div className="flex items-center gap-3 border-b border-slate-200 p-4">
          {selected !== null && <button type="button" aria-label="Volver a los adjuntos" onClick={() => { setSelected(null); setZoom(false); }} className="rounded-lg p-2 hover:bg-slate-100"><ArrowLeft className="h-5 w-5" /></button>}
          <h2 id="adjuntos-modal-titulo" className="flex-1 font-bold">{selected === null ? `Adjuntos (${adjuntos.length})` : `Comprobante ${adjuntos.findIndex((item) => item.id === selected) + 1} de ${adjuntos.length}`}</h2>
          {selected !== null && <button type="button" aria-label={zoom ? "Reducir imagen" : "Ampliar imagen"} onClick={() => setZoom(!zoom)} className="rounded-lg p-2 hover:bg-slate-100">{zoom ? <ZoomOut className="h-5 w-5" /> : <ZoomIn className="h-5 w-5" />}</button>}
          <button type="button" aria-label="Cerrar adjuntos" onClick={onClose} className="rounded-lg p-2 hover:bg-slate-100"><X className="h-5 w-5" /></button>
        </div>
        {selected === null ? (
          <div className="overflow-auto p-4">
            {adjuntos.length === 0 ? <p className="py-8 text-center text-sm text-slate-500">Esta solicitud no tiene adjuntos.</p> : (
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
                {adjuntos.map((adjunto, index) => (
                  <button type="button" key={adjunto.id} onClick={() => setSelected(adjunto.id)} className="overflow-hidden rounded-lg border border-slate-200 bg-slate-50 text-left hover:ring-2 hover:ring-blue-500">
                    {/* eslint-disable-next-line @next/next/no-img-element -- protected image endpoint, no optimization or public cache */}
                    <img src={src(adjunto.id)} alt="" className="aspect-square w-full object-cover" />
                    <span className="block p-2 text-sm font-medium">Comprobante {index + 1}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        ) : (
          <div className="min-h-0 flex-1 overflow-auto bg-slate-100 p-3 text-center">
            {/* eslint-disable-next-line @next/next/no-img-element -- protected image endpoint, no optimization or public cache */}
            <img key={selected} src={src(selected)} alt={`Comprobante ${adjuntos.findIndex((item) => item.id === selected) + 1}`} className={zoom ? "mx-auto max-w-none w-[200%]" : "mx-auto max-h-[70dvh] max-w-full object-contain"} />
          </div>
        )}
      </div>
    </div>
  );
}
