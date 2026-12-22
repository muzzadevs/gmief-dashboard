"use client";

import { useEffect, useState, useCallback } from "react";
import { useRouter } from "next/navigation";
import LoaderPersonalizado from "../../../components/LoaderPersonalizado";
import EmptyState from "../../../components/EmptyState";
import { useCredencialesPermissions } from "@/app/hooks/useCredencialesPermissions";
import SolicitudEstado from "../SolicitudEstado";

type SolicitudItem = {
  id: number;
  ministerio_id: number;
  expedida: boolean;
  fecha_expedicion: string | null;
  ministerio_nombre: string;
  ministerio_apellidos: string | null;
  ministerio_alias: string | null;
  ministerio_codigo: string | null;
};

type Solicitud = {
  id: number;
  fecha: string;
  estado: string;
  solicitante: string;
  notas: string | null;
  total_items: number;
  items_expedidos: number;
  items: SolicitudItem[];
};

export default function GenerarCredenciales() {
  const router = useRouter();
  const { ready, canCreate } = useCredencialesPermissions();
  const [solicitudes, setSolicitudes] = useState<Solicitud[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  useEffect(() => {
    if (ready && !canCreate) router.replace("/modulos/gestor-credenciales");
  }, [ready, canCreate, router]);

  const fetchSolicitudes = useCallback((signal?: AbortSignal) => {
    return fetch("/api/solicitudes-credencial", { cache: "no-store", signal })
      .then(async (res) => {
        const json = await res.json();
        if (!res.ok || !json.ok) throw new Error("No se pudieron cargar las solicitudes");
        if (!signal?.aborted) setSolicitudes(json.data);
      })
      .catch(() => { if (!signal?.aborted) setError(true); })
      .finally(() => { if (!signal?.aborted) setLoading(false); });
  }, []);

  useEffect(() => {
    if (!ready || !canCreate) return;
    const controller = new AbortController();
    void fetchSolicitudes(controller.signal);
    return () => controller.abort();
  }, [ready, canCreate, fetchSolicitudes]);

  // Mostrar primero las solicitudes que aún no se han empezado a expedir.
  const sortedSolicitudes = [...solicitudes].sort((a, b) => {
    const order: Record<string, number> = { PENDIENTE: 0, EN_PROCESO: 1 };
    const oa = order[a.estado] ?? 99;
    const ob = order[b.estado] ?? 99;
    if (oa !== ob) return oa - ob;
    return new Date(b.fecha).getTime() - new Date(a.fecha).getTime();
  });

  if (!ready || !canCreate) {
    return <LoaderPersonalizado>Cargando permisos...</LoaderPersonalizado>;
  }

  return (
    <main className="min-h-screen min-h-dvh flex flex-col">
      {/* Header */}
      <div className="w-full flex justify-center z-header px-2 sm:px-0">
        <div className="mt-3 sm:mt-4 w-full sm:w-[95%] max-w-4xl glass-card-solid px-4 sm:px-6 py-3 sm:py-4">
          <div className="flex flex-col sm:flex-row items-center gap-3">
            <button
              type="button"
              className="btn-primary bg-slate-800 text-white hover:bg-slate-900 shadow-lg shadow-slate-800/20 sm:w-auto"
              onClick={() => router.push("/modulos/gestor-credenciales")}
            >
              <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className="w-5 h-5">
                <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 19.5L8.25 12l7.5-7.5" />
              </svg>
              Volver
            </button>
            <h2 className="text-lg font-bold text-slate-800 tracking-tight">
              Generar Credenciales
            </h2>
          </div>
        </div>
      </div>

      {/* Solicitudes list */}
      <div className="flex-1 w-full flex justify-center px-2 sm:px-4 py-4">
        <div className="w-full max-w-4xl">
          {loading ? (
            <LoaderPersonalizado>Cargando solicitudes...</LoaderPersonalizado>
          ) : error ? (
            <EmptyState
              title="No se pudieron cargar las solicitudes"
              action={{ label: "Reintentar", onClick: () => {
                setLoading(true);
                setError(false);
                void fetchSolicitudes();
              } }}
            />
          ) : sortedSolicitudes.length === 0 ? (
            <EmptyState title="No hay solicitudes pendientes de expedición" />
          ) : (
            <div className="flex flex-col gap-3">
              {sortedSolicitudes.map((sol) => {
                const fechaStr = new Date(sol.fecha).toLocaleDateString("es-ES", {
                  day: "2-digit",
                  month: "2-digit",
                  year: "numeric",
                  hour: "2-digit",
                  minute: "2-digit",
                });

                return (
                  <button
                    key={sol.id}
                    type="button"
                    onClick={() =>
                      router.push(`/modulos/gestor-credenciales/generar/${sol.id}`)
                    }
                    className="glass-card-solid px-5 py-4 flex flex-col gap-2 transition-all duration-150 cursor-pointer text-left w-full hover:shadow-lg"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div className="flex items-center gap-3">
                        <span className="font-bold text-base text-slate-800">
                          Solicitud #{sol.id}
                        </span>
                        <SolicitudEstado estado={sol.estado} />
                      </div>
                      <span className="text-xs text-slate-400">{fechaStr}</span>
                    </div>
                    <span className="text-sm text-slate-600">Solicitada por: <strong>{sol.solicitante}</strong></span>

                    {/* Progress */}
                    <div className="flex items-center gap-3">
                      <div className="flex-1 bg-slate-200 rounded-full h-2 overflow-hidden">
                        <div
                          className="h-2 rounded-full transition-all duration-500 bg-blue-500"
                          style={{
                            width: `${
                              sol.total_items > 0
                                ? (sol.items_expedidos / sol.total_items) * 100
                                : 0
                            }%`,
                          }}
                        />
                      </div>
                      <span className="text-xs text-slate-500 font-semibold whitespace-nowrap">
                        {sol.items_expedidos}/{sol.total_items}
                      </span>
                    </div>

                    {/* Ministerios preview */}
                    <div className="flex flex-wrap gap-1.5 mt-1">
                      {sol.items.slice(0, 5).map((item) => {
                        const name = item.ministerio_alias
                          ? item.ministerio_alias
                          : `${item.ministerio_nombre} ${item.ministerio_apellidos || ""}`.trim();
                        return (
                          <span
                            key={item.id}
                            className={`px-2 py-0.5 rounded-lg text-[11px] font-medium ${
                              item.expedida
                                ? "bg-emerald-50 text-emerald-700 line-through"
                                : "bg-slate-100 text-slate-600"
                            }`}
                          >
                            {item.ministerio_codigo && (
                              <span className="font-mono mr-1">{item.ministerio_codigo}</span>
                            )}
                            {name}
                          </span>
                        );
                      })}
                      {sol.items.length > 5 && (
                        <span className="px-2 py-0.5 rounded-lg text-[11px] font-medium bg-slate-100 text-slate-500">
                          +{sol.items.length - 5} más
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </main>
  );
}
