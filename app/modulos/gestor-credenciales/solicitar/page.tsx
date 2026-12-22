"use client";

import { useEffect, useState, useCallback, useMemo, useRef, type ChangeEvent } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import { Camera, ImagePlus, X } from "lucide-react";
import LoaderPersonalizado from "../../../components/LoaderPersonalizado";
import Toast, { useToast } from "../../../components/Toast";
import Combobox from "../../../components/ui/Combobox";
import { ministerioMatchesSearch } from "@/lib/search";
import { useCredencialesPermissions } from "@/app/hooks/useCredencialesPermissions";
import { ATTACHMENT_ACCEPT, MAX_ATTACHMENTS, MAX_ATTACHMENT_BYTES, MAX_ATTACHMENTS_TOTAL_BYTES, MAX_MINISTERIOS_PER_SOLICITUD } from "@/lib/credentialAttachments";

type MinisterioBuscar = {
  id: number;
  nombre: string;
  apellidos: string | null;
  alias: string | null;
  codigo: string | null;
  has_imagen: boolean;
  iglesia_id: number;
  iglesia_nombre: string;
  zona_nombre: string;
  zona_codigo: string;
  cargos: string[];
};

export default function SolicitarCredenciales() {
  const router = useRouter();
  const { ready, canRequest } = useCredencialesPermissions();
  const [ministerios, setMinisterios] = useState<MinisterioBuscar[]>([]);
  const [iglesias, setIglesias] = useState<{ id: number; nombre: string }[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorCarga, setErrorCarga] = useState(false);
  const [busqueda, setBusqueda] = useState("");
  const [iglesiaId, setIglesiaId] = useState("");
  const [seleccionados, setSeleccionados] = useState<Set<number>>(new Set());
  const [creando, setCreando] = useState(false);
  const [adjuntos, setAdjuntos] = useState<{ file: File; url: string }[]>([]);
  const cameraInput = useRef<HTMLInputElement>(null);
  const imageInput = useRef<HTMLInputElement>(null);
  const objectUrls = useRef(new Set<string>());
  const { toast, showSuccess, showError, hideToast } = useToast();

  useEffect(() => {
    const urls = objectUrls.current;
    return () => { for (const url of urls) URL.revokeObjectURL(url); urls.clear(); };
  }, []);

  useEffect(() => {
    if (ready && !canRequest) router.replace("/modulos/gestor-credenciales");
  }, [ready, canRequest, router]);

  const fetchMinisterios = useCallback(() => {
    return fetch("/api/ministerios/buscar")
      .then(async (res) => {
        const json = await res.json();
        if (!res.ok || !json.ok) throw new Error("No se pudieron cargar los ministerios");
        setMinisterios(json.data);
        setIglesias(json.iglesias);
      })
      .catch((err) => {
        console.error("Error fetching ministerios:", err);
        setErrorCarga(true);
      })
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    if (ready && canRequest) fetchMinisterios();
  }, [ready, canRequest, fetchMinisterios]);

  const filtrados = useMemo(() => ministerios.filter((m) => (
    (!iglesiaId || m.iglesia_id === Number(iglesiaId)) && ministerioMatchesSearch(m, busqueda)
  )), [ministerios, iglesiaId, busqueda]);

  const toggleSeleccion = (id: number) => {
    if (!seleccionados.has(id) && seleccionados.size >= MAX_MINISTERIOS_PER_SOLICITUD) {
      showError(`Se permiten hasta ${MAX_MINISTERIOS_PER_SOLICITUD} ministerios por solicitud`);
      return;
    }
    setSeleccionados((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  const selectAll = () => {
    setSeleccionados(new Set(filtrados.slice(0, MAX_MINISTERIOS_PER_SOLICITUD).map((m) => m.id)));
    if (filtrados.length > MAX_MINISTERIOS_PER_SOLICITUD) showError(`Se han seleccionado los primeros ${MAX_MINISTERIOS_PER_SOLICITUD} ministerios; ese es el máximo por solicitud`);
  };

  const clearSelection = () => {
    setSeleccionados(new Set());
  };

  const agregarAdjuntos = (event: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files || []);
    event.target.value = "";
    if (!files.length) return;
    if (adjuntos.length + files.length > MAX_ATTACHMENTS) {
      showError(`Se permiten hasta ${MAX_ATTACHMENTS} adjuntos`);
      return;
    }
    if (files.some((file) => !file.size || file.size > MAX_ATTACHMENT_BYTES || (file.type && !ATTACHMENT_ACCEPT.split(",").includes(file.type)))) {
      showError("Cada imagen debe ser JPG, PNG o WebP y no superar 8 MB");
      return;
    }
    if ([...adjuntos.map(({ file }) => file), ...files].reduce((sum, file) => sum + file.size, 0) > MAX_ATTACHMENTS_TOTAL_BYTES) {
      showError("Los adjuntos no pueden superar 12 MB en total");
      return;
    }
    const nuevos = files.map((file) => {
      const url = URL.createObjectURL(file);
      objectUrls.current.add(url);
      return { file, url };
    });
    setAdjuntos((prev) => [...prev, ...nuevos]);
  };

  const quitarAdjunto = (url: string) => {
    URL.revokeObjectURL(url);
    objectUrls.current.delete(url);
    setAdjuntos((prev) => prev.filter((adjunto) => adjunto.url !== url));
  };

  const handleCrearSolicitud = async () => {
    if (seleccionados.size === 0) {
      showError("Debe seleccionar al menos un ministerio");
      return;
    }

    setCreando(true);
    try {
      const form = new FormData();
      form.append("ministerio_ids", JSON.stringify(Array.from(seleccionados)));
      for (const { file } of adjuntos) form.append("adjuntos", file);
      const res = await fetch("/api/solicitudes-credencial", {
        method: "POST",
        body: form,
      });

      const json = await res.json().catch(() => null);
      if (res.ok && json?.ok) {
        showSuccess(`Solicitud creada con ${seleccionados.size} ministerio(s)`);
        setTimeout(() => {
          router.push("/modulos/gestor-credenciales/mis-solicitudes");
        }, 1500);
      } else {
        showError(json?.error || (res.status === 413 ? "Los adjuntos superan el tamaño permitido por el servidor" : "Error al crear solicitud"));
      }
    } catch (err) {
      console.error("Error creating solicitud:", err);
      showError("Error al crear solicitud");
    } finally {
      setCreando(false);
    }
  };

  const getDisplayName = (m: MinisterioBuscar) =>
    m.alias ? m.alias : `${m.nombre} ${m.apellidos || ""}`.trim();

  if (!ready || !canRequest) {
    return <LoaderPersonalizado>Cargando permisos...</LoaderPersonalizado>;
  }

  return (
    <main className="min-h-screen min-h-dvh flex flex-col">
      <Toast message={toast.message} type={toast.type} show={toast.show} onClose={hideToast} />

      {/* Header */}
      <div className="w-full flex justify-center z-header px-2 sm:px-0">
        <div className="mt-3 sm:mt-4 w-full sm:w-[95%] max-w-4xl glass-card-solid px-4 sm:px-6 py-3 sm:py-4">
          <div className="flex flex-col sm:flex-row items-center gap-3 mb-3">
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
              Solicitar Credenciales
            </h2>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
            <div className="flex-1">
              <input
                type="text"
                value={busqueda}
                onChange={(e) => setBusqueda(e.target.value)}
                aria-label="Buscar ministerios"
                placeholder="Nombre completo, alias/apodo o código..."
                className="input-glass w-full"
                autoComplete="off"
              />
            </div>
            <div className="w-full sm:w-56">
              <Combobox
                aria-label="Filtrar por iglesia"
                options={[
                  { value: "", label: "Todas las iglesias" },
                  ...iglesias.map((iglesia) => ({ value: String(iglesia.id), label: iglesia.nombre })),
                ]}
                value={iglesiaId}
                onChange={setIglesiaId}
                searchPlaceholder="Buscar iglesia..."
                emptyMessage="No se encontraron iglesias."
                disabled={loading || errorCarga}
              />
            </div>
            <div className="flex flex-row items-center gap-2 w-full sm:w-auto">
              <button
                type="button"
                className="btn-primary bg-blue-600 text-white hover:bg-blue-700 shadow-md text-xs sm:text-sm flex-1 sm:flex-initial disabled:opacity-50"
                onClick={selectAll}
                disabled={loading || errorCarga || filtrados.length === 0}
              >
                Todos (máx. 5)
              </button>
              <button
                type="button"
                className="btn-primary bg-slate-500 text-white hover:bg-slate-600 shadow-md text-xs sm:text-sm flex-1 sm:flex-initial"
                onClick={clearSelection}
              >
                Limpiar
              </button>
            </div>
          </div>

          <section className="mt-4 border-t border-slate-200 pt-3" aria-labelledby="adjuntos-titulo">
            <h3 id="adjuntos-titulo" className="text-sm font-semibold text-slate-800">Comprobantes de pago (opcional)</h3>
            <p className="mt-1 text-xs text-slate-500">Hasta 5 imágenes JPG, PNG o WebP; 8 MB por imagen y 12 MB en total.</p>
            <input ref={cameraInput} type="file" accept={ATTACHMENT_ACCEPT} capture="environment" onChange={agregarAdjuntos} className="hidden" />
            <input ref={imageInput} type="file" accept={ATTACHMENT_ACCEPT} multiple onChange={agregarAdjuntos} className="hidden" />
            <div className="mt-2 flex flex-wrap gap-2">
              <button type="button" onClick={() => cameraInput.current?.click()} disabled={creando} className="btn-primary bg-blue-600 text-white hover:bg-blue-700 text-xs disabled:opacity-50"><Camera className="h-4 w-4" aria-hidden="true" /> Hacer foto</button>
              <button type="button" onClick={() => imageInput.current?.click()} disabled={creando} className="btn-primary bg-slate-700 text-white hover:bg-slate-800 text-xs disabled:opacity-50"><ImagePlus className="h-4 w-4" aria-hidden="true" /> Elegir imágenes</button>
            </div>
            {adjuntos.length > 0 && (
              <ul className="mt-3 flex flex-wrap gap-3" aria-label="Imágenes seleccionadas">
                {adjuntos.map(({ url }, index) => (
                  <li key={url} className="relative">
                    {/* eslint-disable-next-line @next/next/no-img-element -- local preview, never uploaded until submission */}
                    <img src={url} alt={`Comprobante ${index + 1}`} className="h-20 w-20 rounded-lg border border-slate-300 object-cover" />
                    <button type="button" onClick={() => quitarAdjunto(url)} disabled={creando} aria-label={`Quitar comprobante ${index + 1}`} className="absolute -right-2 -top-2 rounded-full bg-slate-800 p-1 text-white disabled:opacity-50"><X className="h-4 w-4" aria-hidden="true" /></button>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {/* Selection counter & submit */}
          {seleccionados.size > 0 && (
            <div className="mt-3 flex items-center justify-between">
              <span className="text-sm font-semibold text-blue-700">
                {seleccionados.size}/{MAX_MINISTERIOS_PER_SOLICITUD} ministerio(s) seleccionado(s)
              </span>
              <button
                type="button"
                className="btn-primary bg-emerald-600 text-white hover:bg-emerald-700 shadow-lg shadow-emerald-600/20 text-sm disabled:opacity-50"
                onClick={handleCrearSolicitud}
                disabled={creando}
              >
                {creando ? (
                  <span className="flex items-center gap-2">
                    <svg className="animate-spin w-4 h-4" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                    </svg>
                    Creando...
                  </span>
                ) : (
                  <>
                    <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className="w-4 h-4">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M12 4.5v15m7.5-7.5h-15" />
                    </svg>
                    Crear Solicitud
                  </>
                )}
              </button>
            </div>
          )}
        </div>
      </div>

      {/* List */}
      <div className="flex-1 w-full flex justify-center px-2 sm:px-4 py-4">
        <div className="w-full max-w-4xl">
          {loading ? (
            <LoaderPersonalizado>Cargando ministerios...</LoaderPersonalizado>
          ) : errorCarga ? (
            <div role="alert" className="text-center text-white/60 py-12 text-sm">
              No se pudieron cargar los ministerios. <button type="button" onClick={() => { setLoading(true); setErrorCarga(false); void fetchMinisterios(); }} className="text-white underline">Reintentar</button>
            </div>
          ) : filtrados.length === 0 ? (
            <div className="text-center text-white/60 py-12 text-sm">
              {busqueda.trim() || iglesiaId
                ? "No se encontraron ministerios con esos filtros"
                : "No hay ministerios disponibles"}
            </div>
          ) : (
            <div className="flex flex-col gap-2">
              {filtrados.map((m) => {
                const isSelected = seleccionados.has(m.id);
                const displayName = getDisplayName(m);
                const subName = m.alias ? `${m.nombre} ${m.apellidos || ""}`.trim() : null;

                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => toggleSeleccion(m.id)}
                    className={`glass-card-solid px-4 py-3 flex items-center gap-3 transition-all duration-150 cursor-pointer text-left w-full ${
                      isSelected
                        ? "ring-2 ring-blue-500 bg-blue-50/80"
                        : "hover:bg-slate-50/80"
                    }`}
                  >
                    {/* Checkbox */}
                    <div
                      className={`w-5 h-5 rounded-md border-2 flex items-center justify-center flex-shrink-0 transition-all ${
                        isSelected
                          ? "bg-blue-600 border-blue-600"
                          : "border-slate-300"
                      }`}
                    >
                      {isSelected && (
                        <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={3} stroke="white" className="w-3 h-3">
                          <path strokeLinecap="round" strokeLinejoin="round" d="M4.5 12.75l6 6 9-13.5" />
                        </svg>
                      )}
                    </div>

                    {/* Avatar */}
                    <div className="w-10 h-10 rounded-full overflow-hidden bg-gradient-to-br from-blue-500 to-blue-700 flex items-center justify-center text-white font-bold text-sm flex-shrink-0">
                      {m.has_imagen ? (
                        <Image
                          src={`/api/ministerios/${m.id}/imagen`}
                          alt={displayName}
                          width={40}
                          height={40}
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
                        <span className="font-semibold text-sm text-slate-800 truncate">
                          {displayName}
                        </span>
                        {m.codigo && (
                          <span className="font-mono text-xs text-slate-500 bg-slate-100 px-1.5 py-0.5 rounded">
                            {m.codigo}
                          </span>
                        )}
                      </div>
                      {subName && (
                        <span className="text-xs text-slate-500 truncate block">{subName}</span>
                      )}
                      <div className="flex items-center gap-1.5 mt-0.5 flex-wrap">
                        <span className="text-[11px] text-slate-400">
                          [{m.zona_codigo}] {m.iglesia_nombre}
                        </span>
                        {m.cargos.length > 0 && (
                          <span className="text-[11px] text-blue-600 bg-blue-50 px-1.5 py-0.5 rounded">
                            {m.cargos[0]}
                          </span>
                        )}
                      </div>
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
