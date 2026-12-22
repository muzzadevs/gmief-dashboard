"use client";

import { useEffect, useState, useCallback, useMemo } from "react";
import { useRouter, useParams } from "next/navigation";
import Image from "next/image";
import { Ban, Paperclip } from "lucide-react";
import LoaderPersonalizado from "../../../../components/LoaderPersonalizado";
import CredentialAttachmentsModal from "../../../../components/CredentialAttachmentsModal";
import Toast, { useToast } from "../../../../components/Toast";
import type { CredentialArtworkData } from "@/lib/credentialArtwork";
import { generateCredentialPdf } from "@/lib/credentialPdf";
import { useCredencialesPermissions } from "@/app/hooks/useCredencialesPermissions";
import SolicitudEstado from "../../SolicitudEstado";

import { CredencialDialog, CredencialPreview } from "../../CredencialDialog";

type MinisterioItem = {
  id: number;
  nombre: string;
  apellidos: string | null;
  alias: string | null;
  codigo: string | null;
  dni: string | null;
  nie: string | null;
  has_imagen: boolean;
  iglesia_nombre: string;
  zona_nombre: string;
  zona_codigo: string;
  cargos: string[];
};

type SolicitudItem = {
  id: number;
  numero_credencial: string;
  token_verificacion: string | null;
  eliminada_en: string | null;
  expedida: boolean;
  fecha_expedicion: string | null;
  ministerio: MinisterioItem;
};

type SolicitudDetail = {
  id: number;
  fecha: string;
  estado: string;
  motivo_denegacion: string | null;
  solicitante: string;
  notas: string | null;
  adjuntos: { id: number }[];
  items: SolicitudItem[];
};

function getCredentialData(item: SolicitudItem): CredentialArtworkData | null {
  const { ministerio, numero_credencial, token_verificacion, fecha_expedicion } = item;
  if (!token_verificacion) return null;
  return {
    nombre: ministerio.nombre,
    apellidos: ministerio.apellidos,
    dni: ministerio.dni,
    nie: ministerio.nie,
    has_imagen: ministerio.has_imagen,
    ministerio_id: ministerio.id,
    codigo_ministerio: ministerio.codigo,
    numero_credencial,
    token_verificacion,
    fecha_expedicion,
  };
}

export default function SolicitudDetalle() {
  const router = useRouter();
  const { ready, canCreate } = useCredencialesPermissions();
  const params = useParams();
  const solicitudId = params.id as string;
  const [solicitud, setSolicitud] = useState<SolicitudDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [previewItem, setPreviewItem] = useState<SolicitudItem | null>(null);
  const [showAttachments, setShowAttachments] = useState(false);
  const [expediting, setExpediting] = useState<number | null>(null);
  const [denegar, setDenegar] = useState(false);
  const [motivo, setMotivo] = useState("");
  const [denegando, setDenegando] = useState(false);
  const [errorDenegacion, setErrorDenegacion] = useState("");
  const { toast, showSuccess, showError, hideToast } = useToast();
  const previewData = useMemo(() => previewItem && getCredentialData(previewItem), [previewItem]);

  useEffect(() => {
    if (ready && !canCreate) router.replace("/modulos/gestor-credenciales");
  }, [ready, canCreate, router]);

  const fetchSolicitud = useCallback(async () => {
    return fetch(`/api/solicitudes-credencial/${solicitudId}`)
      .then((res) => res.json())
      .then((json) => {
        if (json.ok && json.data) setSolicitud(json.data);
      })
      .catch((err) => console.error("Error fetching solicitud:", err))
      .finally(() => setLoading(false));
  }, [solicitudId]);

  useEffect(() => {
    if (ready && canCreate) fetchSolicitud();
  }, [ready, canCreate, fetchSolicitud]);

  const handleExpedir = async (item: SolicitudItem) => {
    const original = getCredentialData(item);
    if (!original) return;
    let pdfData: CredentialArtworkData = original;
    setExpediting(item.id);
    let confirmed = item.expedida && Boolean(item.fecha_expedicion);
    try {
      if (item.expedida) {
        const res = await fetch(`/api/credenciales/${item.id}`);
        const json = await res.json();
        if (!res.ok || !json.ok) {
          showError(json.error || "No se pudo obtener la credencial");
          await fetchSolicitud();
          return;
        }
        pdfData = json.data;
      } else {
        const res = await fetch(`/api/solicitudes-credencial/${solicitudId}/expedir`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ item_id: item.id }),
        });
        const json = await res.json();
        if (!res.ok || !json.ok) {
          showError(json.error || "Error al expedir la credencial");
          return;
        }
        pdfData = {
          ...pdfData,
          numero_credencial: json.data.numero_credencial,
          token_verificacion: json.data.token_verificacion,
          fecha_expedicion: json.data.fecha_expedicion,
        };
        confirmed = true;
      }

      await generateCredentialPdf(pdfData);
      showSuccess(item.expedida ? "PDF descargado" : `Credencial expedida para ${getDisplayName(item.ministerio)}`);
    } catch (err) {
      console.error("Error en la expedición o descarga:", err);
      showError(confirmed ? "No se pudo descargar el PDF. Puedes volver a descargarlo desde la solicitud." : "Error al expedir la credencial");
    } finally {
      if (confirmed && (!item.expedida || !item.fecha_expedicion)) await fetchSolicitud();
      setExpediting(null);
    }
  };

  const handleDenegar = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setDenegando(true);
    setErrorDenegacion("");
    try {
      const res = await fetch(`/api/solicitudes-credencial/${solicitudId}/denegar`, {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ motivo }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        if (res.status === 409) await fetchSolicitud();
        throw new Error(json.error || "No se pudo denegar la solicitud");
      }
      setSolicitud((actual) => actual && { ...actual, ...json.data });
      setDenegar(false);
      showSuccess("Solicitud denegada");
      await fetchSolicitud();
    } catch (error) {
      setErrorDenegacion(error instanceof Error ? error.message : "No se pudo denegar la solicitud");
    } finally {
      setDenegando(false);
    }
  };

  const getDisplayName = (m: MinisterioItem) =>
    m.alias ? m.alias : `${m.nombre} ${m.apellidos || ""}`.trim();

  if (!ready || !canCreate) {
    return <LoaderPersonalizado>Cargando permisos...</LoaderPersonalizado>;
  }

  if (loading) {
    return (
      <main className="min-h-screen min-h-dvh flex flex-col">
        <LoaderPersonalizado>Cargando solicitud...</LoaderPersonalizado>
      </main>
    );
  }

  if (!solicitud) {
    return (
      <main className="min-h-screen min-h-dvh flex flex-col items-center justify-center">
        <div className="text-center text-white/60 py-12 text-sm">Solicitud no encontrada</div>
      </main>
    );
  }

  const totalExpedidos = solicitud.items.filter((i) => i.expedida).length;

  return (
    <main className="min-h-screen min-h-dvh flex flex-col">
      <Toast message={toast.message} type={toast.type} show={toast.show} onClose={hideToast} />

      {/* Header */}
      <div className="w-full flex justify-center z-header px-2 sm:px-0">
        <div className="mt-3 sm:mt-4 w-full sm:w-[95%] max-w-4xl glass-card-solid px-4 sm:px-6 py-3 sm:py-4">
          <div className="flex flex-col sm:flex-row items-center gap-3">
            <button
              type="button"
              className="btn-primary bg-slate-800 text-white hover:bg-slate-900 shadow-lg shadow-slate-800/20 sm:w-auto"
              onClick={() => router.push("/modulos/gestor-credenciales/generar")}
            >
              <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className="w-5 h-5">
                <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 19.5L8.25 12l7.5-7.5" />
              </svg>
              Volver
            </button>
            <div className="flex items-center gap-3 flex-wrap">
              <h2 className="text-lg font-bold text-slate-800 tracking-tight">
                Solicitud #{solicitud.id}
              </h2>
              <SolicitudEstado estado={solicitud.estado} />
              <span className="text-xs text-slate-500">
                {totalExpedidos}/{solicitud.items.length} expedidas
              </span>
            </div>
            <button type="button" onClick={() => setShowAttachments(true)} className="btn-primary bg-blue-600 text-white hover:bg-blue-700 shadow-md text-sm sm:ml-auto">
              <Paperclip className="h-4 w-4" aria-hidden="true" /> Adjuntos ({solicitud.adjuntos.length})
            </button>
            {(solicitud.estado === "PENDIENTE" || solicitud.estado === "EN_PROCESO") && (
              <button type="button" disabled={expediting !== null} onClick={() => { setMotivo(""); setErrorDenegacion(""); setDenegar(true); }}
                className="btn-primary bg-red-600 text-white hover:bg-red-700 disabled:opacity-50 text-sm">
                <Ban className="size-4" aria-hidden="true" /> Denegar
              </button>
            )}
          </div>

          <p className="mt-3 text-sm text-slate-600">Solicitada por: <strong>{solicitud.solicitante}</strong></p>
          {solicitud.motivo_denegacion && (
            <p className="mt-3 whitespace-pre-wrap break-words rounded-lg bg-red-50 p-3 text-sm text-red-800">
              <strong>Motivo de la denegación: </strong>{solicitud.motivo_denegacion}
            </p>
          )}

          {/* Progress bar */}
          <div className="mt-3 flex items-center gap-3">
            <div className="flex-1 bg-slate-200 rounded-full h-2 overflow-hidden">
              <div
                className={`h-2 rounded-full transition-all duration-500 ${
                  solicitud.estado === "COMPLETADA" ? "bg-emerald-500" : "bg-blue-500"
                }`}
                style={{
                  width: `${solicitud.items.length > 0 ? (totalExpedidos / solicitud.items.length) * 100 : 0}%`,
                }}
              />
            </div>
          </div>
        </div>
      </div>

      {/* Items list */}
      <div className="flex-1 w-full flex justify-center px-2 sm:px-4 py-4">
        <div className="w-full max-w-4xl flex flex-col gap-3">
          {solicitud.items.map((item) => {
            const m = item.ministerio;
            const displayName = getDisplayName(m);
            const subName = m.alias ? `${m.nombre} ${m.apellidos || ""}`.trim() : null;
            const isExpediting = expediting === item.id;

            return (
              <div
                key={item.id}
                className={`glass-card-solid px-5 py-4 flex flex-col gap-3 ${
                  item.expedida ? "opacity-60" : ""
                }`}
              >
                <div className="flex items-center gap-3">
                  {/* Avatar */}
                  <div className="w-12 h-12 rounded-full overflow-hidden bg-gradient-to-br from-blue-500 to-blue-700 flex items-center justify-center text-white font-bold text-lg flex-shrink-0">
                    {m.has_imagen ? (
                      <Image
                        src={`/api/ministerios/${m.id}/imagen`}
                        alt={displayName}
                        width={48}
                        height={48}
                        className="w-full h-full object-cover"
                        unoptimized
                      />
                    ) : (
                      displayName[0]
                    )}
                  </div>

                  {/* Info */}
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-semibold text-base text-slate-800">{displayName}</span>
                      {m.codigo && (
                        <span className="font-mono text-xs text-slate-500 bg-slate-100 px-2 py-0.5 rounded-lg">
                          {m.codigo}
                        </span>
                      )}
                      {item.eliminada_en ? (
                        <span className="rounded-full bg-red-100 px-2 py-0.5 text-xs font-semibold text-red-800">Eliminada</span>
                      ) : item.expedida && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700 text-[10px] font-bold">
                          ✅ Expedida
                        </span>
                      )}
                    </div>
                    {subName && <span className="text-xs text-slate-500 block">{subName}</span>}
                    <div className="flex items-center gap-2 mt-1 flex-wrap">
                      <span className="text-[11px] text-slate-400">[{m.zona_codigo}] {m.iglesia_nombre}</span>
                      <span className="text-[11px] text-slate-400">• Zona de {m.zona_nombre}</span>
                    </div>
                    {m.cargos.length > 0 && (
                      <div className="flex gap-1.5 mt-1">
                        {m.cargos.map((c, i) => (
                          <span key={i} className="text-[11px] text-blue-600 bg-blue-50 px-1.5 py-0.5 rounded">
                            {c}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Actions */}
                  {!item.eliminada_en && item.token_verificacion && (item.expedida || solicitud.estado !== "DENEGADA") && (
                  <div className="flex flex-col gap-2 flex-shrink-0">
                        <button
                          type="button"
                          className="btn-primary bg-blue-600 text-white hover:bg-blue-700 shadow-md text-xs"
                          aria-label="Vista previa de la credencial"
                          onClick={() => setPreviewItem(item)}
                        >
                          <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className="w-4 h-4">
                            <path strokeLinecap="round" strokeLinejoin="round" d="M2.036 12.322a1.012 1.012 0 010-.639C3.423 7.51 7.36 4.5 12 4.5c4.638 0 8.573 3.007 9.963 7.178.07.207.07.431 0 .639C20.577 16.49 16.64 19.5 12 19.5c-4.638 0-8.573-3.007-9.963-7.178z" />
                            <path strokeLinecap="round" strokeLinejoin="round" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                          </svg>
                          <span className="hidden sm:inline">Vista previa</span>
                        </button>
                        <button
                          type="button"
                          className="btn-primary bg-amber-500 text-white hover:bg-amber-600 shadow-md text-xs disabled:opacity-50"
                          aria-label={item.expedida ? "Descargar PDF" : "Expedir credencial"}
                          onClick={() => handleExpedir(item)}
                          disabled={expediting !== null}
                        >
                          {isExpediting ? (
                            <svg className="animate-spin w-4 h-4" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                              <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                            </svg>
                          ) : (
                            <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className="w-4 h-4">
                              <path strokeLinecap="round" strokeLinejoin="round" d="M6.72 13.829c-.24.03-.48.062-.72.096m.72-.096a42.415 42.415 0 0110.56 0m-10.56 0L6.34 18m10.94-4.171c.24.03.48.062.72.096m-.72-.096L17.66 18m0 0l.229 2.523a1.125 1.125 0 01-1.12 1.227H7.231c-.662 0-1.18-.568-1.12-1.227L6.34 18m11.318 0h1.091A2.25 2.25 0 0021 15.75V9.456c0-1.081-.768-2.015-1.837-2.175a48.055 48.055 0 00-1.913-.247M6.34 18H5.25A2.25 2.25 0 013 15.75V9.456c0-1.081.768-2.015 1.837-2.175a48.041 48.041 0 011.913-.247m10.5 0a48.536 48.536 0 00-10.5 0m10.5 0V3.375c0-.621-.504-1.125-1.125-1.125h-8.25c-.621 0-1.125.504-1.125 1.125v3.659M18.75 7.131H5.25" />
                            </svg>
                          )}
                          <span className="hidden sm:inline">{item.expedida ? "Descargar PDF" : "Expedir"}</span>
                        </button>
                    {item.expedida && item.fecha_expedicion && (
                      <span className="text-[10px] text-emerald-600 text-center">
                        {new Date(item.fecha_expedicion).toLocaleDateString("es-ES")}
                      </span>
                    )}
                  </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {showAttachments && <CredentialAttachmentsModal solicitudId={solicitud.id} adjuntos={solicitud.adjuntos} onClose={() => setShowAttachments(false)} />}

      {denegar && (
        <CredencialDialog title={`Denegar solicitud #${solicitud.id}`} busy={denegando} onClose={() => setDenegar(false)}>
          <form onSubmit={handleDenegar} className="flex flex-col gap-3">
            {totalExpedidos > 0 && <p className="text-sm text-slate-600">Las credenciales ya expedidas se mantendrán. Se cerrará la tramitación de las pendientes.</p>}
            <label htmlFor="motivo-denegacion" className="text-sm font-semibold">Motivo de la denegación</label>
            <textarea id="motivo-denegacion" className="input-glass w-full" rows={4} required maxLength={500} value={motivo}
              disabled={denegando} onChange={(event) => setMotivo(event.target.value)} />
            <p className="text-sm text-slate-600">El motivo será visible para quien hizo la solicitud.</p>
            {errorDenegacion && <p role="alert" className="text-sm text-red-700">{errorDenegacion}</p>}
            <div className="flex flex-wrap justify-end gap-2">
              <button type="button" className="btn-primary bg-slate-100 text-slate-700" disabled={denegando} onClick={() => setDenegar(false)}>Cancelar</button>
              <button type="submit" className="btn-primary bg-red-600 text-white hover:bg-red-700 disabled:opacity-50" disabled={denegando || !motivo.trim()}>
                {denegando ? "Denegando…" : "Confirmar denegación"}
              </button>
            </div>
          </form>
        </CredencialDialog>
      )}

      {previewItem && previewData && (
        <CredencialPreview
          data={previewData}
          title={getDisplayName(previewItem.ministerio)}
          action={previewItem.expedida ? "Descargar PDF" : "Expedir y descargar PDF"}
          busy={expediting !== null}
          onClose={() => setPreviewItem(null)}
          onAction={() => { void handleExpedir(previewItem); setPreviewItem(null); }}
        />
      )}
    </main>
  );
}
