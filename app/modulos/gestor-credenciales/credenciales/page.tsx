"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronLeft, Download, Eye, IdCard, Trash2 } from "lucide-react";
import EmptyState from "@/app/components/EmptyState";
import LoaderPersonalizado from "@/app/components/LoaderPersonalizado";
import Toast, { useToast } from "@/app/components/Toast";
import { useCredencialesPermissions } from "@/app/hooks/useCredencialesPermissions";
import type { CredentialArtworkData } from "@/lib/credentialArtwork";
import { generateCredentialPdf } from "@/lib/credentialPdf";
import { credentialExpiry } from "@/lib/credentialVerification";
import { CredencialDialog, CredencialPreview } from "../CredencialDialog";

type Credencial = {
  id: number;
  nombre: string;
  numero_credencial: string;
  codigo_ministerio: string | null;
  fecha_expedicion: string | null;
  estado: string;
};

const formatoFecha = new Intl.DateTimeFormat("es-ES", { dateStyle: "short", timeZone: "UTC" });
const accion = "btn-primary bg-slate-100 text-slate-700 hover:bg-slate-200 text-sm disabled:opacity-50";

export default function GestionarCredenciales() {
  const router = useRouter();
  const { ready, canCreate } = useCredencialesPermissions();
  const { toast, showSuccess, showError, hideToast } = useToast();
  const [texto, setTexto] = useState("");
  const [busqueda, setBusqueda] = useState("");
  const [paginas, setPaginas] = useState([0]);
  const [siguiente, setSiguiente] = useState<number | null>(null);
  const [credenciales, setCredenciales] = useState<Credencial[]>([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState(false);
  const [recarga, setRecarga] = useState(0);
  const [pendiente, setPendiente] = useState<number | null>(null);
  const [preview, setPreview] = useState<{ item: Credencial; data: CredentialArtworkData } | null>(null);
  const [eliminar, setEliminar] = useState<Credencial | null>(null);
  const [errorAccion, setErrorAccion] = useState("");
  const cursor = paginas.at(-1) ?? 0;

  useEffect(() => {
    if (ready && !canCreate) router.replace("/modulos/gestor-credenciales");
  }, [ready, canCreate, router]);

  useEffect(() => {
    if (!ready || !canCreate) return;
    const controller = new AbortController();
    const params = new URLSearchParams({ q: busqueda, despues: String(cursor) });
    void (async () => {
      try {
        const res = await fetch(`/api/credenciales?${params}`, { signal: controller.signal });
        const json = await res.json();
        if (!res.ok || !json.ok) throw new Error("Error al cargar credenciales");
        if (controller.signal.aborted) return;
        setCredenciales(json.data);
        setSiguiente(json.siguiente);
      } catch {
        if (!controller.signal.aborted) setError(true);
      } finally {
        if (!controller.signal.aborted) setCargando(false);
      }
    })();
    return () => controller.abort();
  }, [ready, canCreate, busqueda, cursor, recarga]);

  function recargar() {
    setError(false);
    setCargando(true);
    setRecarga((n) => n + 1);
  }

  function buscar(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusqueda(texto.trim());
    setPaginas([0]);
    recargar();
  }

  async function verCredencial(item: Credencial, descargar: boolean) {
    setPendiente(item.id);
    setErrorAccion("");
    try {
      const res = await fetch(`/api/credenciales/${item.id}`);
      const json = await res.json();
      if (!res.ok || !json.ok) throw new Error(json.error || "No se pudo obtener la credencial");
      if (descargar) {
        await generateCredentialPdf(json.data);
        showSuccess("PDF descargado");
      } else {
        setPreview({ item, data: json.data });
      }
    } catch (caught) {
      const mensaje = caught instanceof Error ? caught.message : "No se pudo abrir la credencial";
      if (preview) setErrorAccion(mensaje);
      else showError(mensaje);
    } finally {
      setPendiente(null);
    }
  }

  async function confirmarEliminacion(item: Credencial) {
    setPendiente(item.id);
    setErrorAccion("");
    try {
      const res = await fetch(`/api/credenciales/${item.id}`, { method: "DELETE" });
      const json = await res.json();
      if (!res.ok || !json.ok) throw new Error(json.error || "No se pudo eliminar la credencial");
      setEliminar(null);
      if (credenciales.length === 1 && !siguiente && cursor) setPaginas(paginas.slice(0, -1));
      recargar();
      showSuccess("Credencial eliminada");
    } catch (caught) {
      setErrorAccion(caught instanceof Error ? caught.message : "No se pudo eliminar la credencial");
    } finally {
      setPendiente(null);
    }
  }

  if (!ready || !canCreate) return <LoaderPersonalizado>Cargando permisos...</LoaderPersonalizado>;

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-5xl flex-col gap-4 px-3 py-4 sm:px-6">
      <Toast {...toast} onClose={hideToast} />
      <header className="glass-card-solid space-y-4 p-4 sm:p-6">
        <div className="flex flex-wrap items-center gap-3">
          <Link href="/modulos/gestor-credenciales" className="btn-primary bg-slate-800 text-white hover:bg-slate-900 text-sm">
            <ChevronLeft className="size-4" aria-hidden="true" /> Volver
          </Link>
          <h1 className="text-xl font-bold text-slate-800">Gestionar credenciales</h1>
        </div>
        <form onSubmit={buscar} role="search" className="flex flex-wrap gap-2">
          <label htmlFor="buscar-credencial" className="sr-only">Buscar credenciales</label>
          <input id="buscar-credencial" className="input-glass min-w-0 flex-1" type="search" placeholder="Nombre, código o n.º de credencial" maxLength={100} value={texto} onChange={(event) => setTexto(event.target.value)} />
          <button type="submit" className="btn-primary bg-blue-600 text-white hover:bg-blue-700 text-sm">Buscar</button>
        </form>
      </header>

      {cargando ? <LoaderPersonalizado>Cargando credenciales...</LoaderPersonalizado> : error ? (
        <EmptyState icon={IdCard} title="No se pudieron cargar las credenciales" action={{ label: "Reintentar", onClick: recargar }} />
      ) : credenciales.length === 0 ? (
        <EmptyState icon={IdCard} title={busqueda ? "No se encontraron credenciales" : "No hay credenciales expedidas"} />
      ) : (
        <ul className="flex flex-col gap-3">
          {credenciales.map((item) => (
            <li key={item.id} className="glass-card-solid flex flex-wrap items-center justify-between gap-3 p-4">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="break-words font-bold text-slate-800">{item.nombre}</h2>
                  <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${item.estado === "Vigente" ? "bg-emerald-100 text-emerald-800" : "bg-slate-100 text-slate-700"}`}>{item.estado}</span>
                </div>
                <p className="mt-1 text-sm text-slate-700">Credencial {item.numero_credencial}{item.codigo_ministerio ? ` · ${item.codigo_ministerio}` : ""}</p>
                {item.fecha_expedicion && <p className="mt-1 text-xs text-slate-600">Expedida: {formatoFecha.format(new Date(item.fecha_expedicion))} · Válida hasta: {credentialExpiry(new Date(item.fecha_expedicion))}</p>}
              </div>
              <div className="flex flex-wrap gap-2">
                <button type="button" className={accion} disabled={pendiente !== null || !item.fecha_expedicion} onClick={() => void verCredencial(item, false)}><Eye className="size-4" aria-hidden="true" /> Vista 3D</button>
                <button type="button" className={accion} disabled={pendiente !== null || !item.fecha_expedicion} onClick={() => void verCredencial(item, true)}><Download className="size-4" aria-hidden="true" /> PDF</button>
                <button type="button" className="btn-primary bg-red-50 text-red-800 hover:bg-red-100 text-sm disabled:opacity-50" disabled={pendiente !== null}
                  onClick={() => { setErrorAccion(""); setEliminar(item); }}><Trash2 className="size-4" aria-hidden="true" /> Eliminar</button>
              </div>
            </li>
          ))}
        </ul>
      )}

      {!cargando && !error && (cursor > 0 || siguiente !== null) && (
        <nav aria-label="Páginas de credenciales" className="glass-card-solid flex items-center justify-between gap-2 p-3">
          <button type="button" className={accion} disabled={!cursor || pendiente !== null}
            onClick={() => { setPaginas(paginas.slice(0, -1)); setCargando(true); }}>Anterior</button>
          <span className="text-sm text-slate-700">Página {paginas.length}</span>
          <button type="button" className={accion} disabled={siguiente === null || pendiente !== null}
            onClick={() => { if (siguiente !== null) { setPaginas([...paginas, siguiente]); setCargando(true); } }}>Siguiente</button>
        </nav>
      )}

      {preview && <CredencialPreview title={preview.item.nombre} data={preview.data} action="Descargar PDF" error={errorAccion}
        busy={pendiente !== null} onClose={() => setPreview(null)} onAction={() => void verCredencial(preview.item, true)} />}

      {eliminar && (
        <CredencialDialog title={`Eliminar credencial ${eliminar.numero_credencial}`} busy={pendiente !== null} onClose={() => setEliminar(null)}>
          <p className="text-sm text-slate-700">Se eliminará la credencial de <strong>{eliminar.nombre}</strong> y su código QR dejará de validarse. La solicitud original se conservará en el historial.</p>
          {errorAccion && <p role="alert" className="mt-3 text-sm text-red-700">{errorAccion}</p>}
          <div className="mt-5 flex flex-wrap justify-end gap-2">
            <button type="button" className={accion} disabled={pendiente !== null} onClick={() => setEliminar(null)}>Cancelar</button>
            <button type="button" className="btn-primary bg-red-600 text-white hover:bg-red-700 disabled:opacity-50" disabled={pendiente !== null}
              onClick={() => void confirmarEliminacion(eliminar)}>{pendiente !== null ? "Eliminando…" : "Eliminar credencial"}</button>
          </div>
        </CredencialDialog>
      )}
    </main>
  );
}
