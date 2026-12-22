"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronLeft, ClipboardList } from "lucide-react";
import EmptyState from "@/app/components/EmptyState";
import LoaderPersonalizado from "@/app/components/LoaderPersonalizado";
import { useCredencialesPermissions } from "@/app/hooks/useCredencialesPermissions";
import SolicitudEstado from "../SolicitudEstado";

type Solicitud = {
  id: number;
  fecha: string;
  estado: string;
  motivo_denegacion: string | null;
  total_items: number;
  items_expedidos: number;
};

const formatoFecha = new Intl.DateTimeFormat("es-ES", { dateStyle: "short", timeStyle: "short" });

export default function MisSolicitudes() {
  const router = useRouter();
  const { ready, canRequest } = useCredencialesPermissions();
  const [solicitudes, setSolicitudes] = useState<Solicitud[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  const cargarSolicitudes = useCallback((signal?: AbortSignal) => {
    return fetch("/api/solicitudes-credencial?vista=propias", { cache: "no-store", signal })
      .then(async (res) => {
        const json = await res.json();
        if (!res.ok || !json.ok) throw new Error("No se pudieron cargar las solicitudes");
        if (!signal?.aborted) setSolicitudes(json.data);
      })
      .catch(() => { if (!signal?.aborted) setError(true); })
      .finally(() => { if (!signal?.aborted) setLoading(false); });
  }, []);

  useEffect(() => {
    if (!ready) return;
    if (!canRequest) {
      router.replace("/modulos/gestor-credenciales");
      return;
    }
    const controller = new AbortController();
    void cargarSolicitudes(controller.signal);
    return () => controller.abort();
  }, [ready, canRequest, router, cargarSolicitudes]);

  if (!ready || !canRequest) return <LoaderPersonalizado>Cargando permisos...</LoaderPersonalizado>;

  return (
    <main className="min-h-screen min-h-dvh flex flex-col items-center px-3 py-4 sm:pt-6 gap-4">
      <header className="w-full max-w-4xl glass-card-solid px-5 sm:px-8 py-5 sm:py-6 flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-2xl sm:text-3xl font-bold text-slate-800 tracking-tight">Mis solicitudes</h1>
        <Link
          href="/modulos/gestor-credenciales"
          className="btn-primary bg-slate-800 text-white hover:bg-slate-900 shadow-lg shadow-slate-800/20 text-sm"
        >
          <ChevronLeft className="w-5 h-5" aria-hidden="true" />
          Volver
        </Link>
      </header>

      <div className="w-full max-w-4xl">
        {loading ? (
          <LoaderPersonalizado>Cargando solicitudes...</LoaderPersonalizado>
        ) : error ? (
          <EmptyState
            icon={ClipboardList}
            title="No se pudieron cargar las solicitudes"
            action={{ label: "Reintentar", onClick: () => {
              setLoading(true);
              setError(false);
              void cargarSolicitudes();
            } }}
          />
        ) : solicitudes.length === 0 ? (
          <EmptyState icon={ClipboardList} title="Aún no tienes solicitudes" description="Aquí podrás seguir el estado de las solicitudes que envíes." />
        ) : (
          <ul className="flex flex-col gap-3">
            {solicitudes.map((solicitud) => (
              <li key={solicitud.id} className="glass-card-solid px-5 py-4">
                <div className="flex flex-wrap justify-between gap-2 items-center">
                  <div className="flex flex-wrap items-center gap-3">
                    <h2 className="font-bold text-slate-800">Solicitud #{solicitud.id}</h2>
                    <SolicitudEstado estado={solicitud.estado} />
                  </div>
                  <time dateTime={solicitud.fecha} className="text-sm text-slate-600">
                    {formatoFecha.format(new Date(solicitud.fecha))}
                  </time>
                </div>
                <p className="mt-2 text-sm text-slate-600">
                  {solicitud.items_expedidos} de {solicitud.total_items} credenciales expedidas
                </p>
                {solicitud.motivo_denegacion && (
                  <p className="mt-2 whitespace-pre-wrap break-words rounded-lg bg-red-50 p-3 text-sm text-red-800">
                    <strong>Motivo de la denegación: </strong>{solicitud.motivo_denegacion}
                  </p>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
    </main>
  );
}
