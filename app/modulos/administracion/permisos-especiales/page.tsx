"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useAuthStore } from "@/store/authStore";
import LoaderPersonalizado from "@/app/components/LoaderPersonalizado";
import Toast, { useToast } from "@/app/components/Toast";
import Combobox from "@/app/components/ui/Combobox";

interface CatalogoPermisoEspecial {
  usuarios: { id: number; nombre: string; apellidos: string | null; username: string | null }[];
  modulos: { id: number; nombre: string }[];
  permisos: { id: number; clave: string; nombre: string }[];
  asignaciones: {
    id: number;
    ministerio: { id: number; nombre: string; apellidos: string | null; username: string | null };
    modulo: { id: number; nombre: string };
    permiso: { id: number; clave: string; nombre: string };
  }[];
}

export default function PermisosEspecialesAdmin() {
  const router = useRouter();
  const { user, restoreSession } = useAuthStore();
  const { toast, showSuccess, showError, hideToast } = useToast();
  const [catalogo, setCatalogo] = useState<CatalogoPermisoEspecial | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [asignando, setAsignando] = useState(false);
  const [seleccion, setSeleccion] = useState({ ministerioId: "", moduloId: "", permisoId: "" });

  useEffect(() => { restoreSession(); }, [restoreSession]);
  useEffect(() => {
    if (user && !user.isSuperAdmin) router.replace("/dashboard");
  }, [user, router]);

  const cargarDatos = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const response = await fetch("/api/permisos-especiales");
      const data: { ok: boolean; data?: CatalogoPermisoEspecial; error?: string } = await response.json();
      if (!response.ok || !data.ok || !data.data) {
        throw new Error(data.error || `Error al cargar permisos especiales (${response.status})`);
      }
      setCatalogo(data.data);
    } catch (error) {
      const message = error instanceof Error ? error.message : "Error al cargar permisos especiales";
      setLoadError(message);
      showError(message);
    } finally {
      setLoading(false);
    }
  }, [showError]);

  useEffect(() => { void cargarDatos(); }, [cargarDatos]);

  const asignarPermiso = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!seleccion.ministerioId || !seleccion.moduloId || !seleccion.permisoId) return;

    setAsignando(true);
    try {
      const response = await fetch("/api/permisos-especiales", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ministerioId: Number(seleccion.ministerioId),
          moduloId: Number(seleccion.moduloId),
          permisoId: Number(seleccion.permisoId),
        }),
      });
      const data: { ok: boolean; error?: string } = await response.json();
      if (!response.ok || !data.ok) {
        throw new Error(data.error || `Error al asignar permiso (${response.status})`);
      }
      showSuccess("Permiso especial asignado");
      await cargarDatos();
    } catch (error) {
      showError(error instanceof Error ? error.message : "Error al asignar permiso");
    } finally {
      setAsignando(false);
    }
  };

  const quitarPermiso = async (id: number) => {
    if (!window.confirm("¿Quieres quitar este permiso especial?")) return;
    try {
      const response = await fetch(`/api/permisos-especiales/${id}`, { method: "DELETE" });
      const data: { ok: boolean; error?: string } = await response.json();
      if (!response.ok || !data.ok) {
        throw new Error(data.error || `Error al quitar permiso (${response.status})`);
      }
      showSuccess("Permiso especial quitado");
      await cargarDatos();
    } catch (error) {
      showError(error instanceof Error ? error.message : "Error al quitar permiso");
    }
  };

  return (
    <main className="min-h-screen min-h-dvh flex flex-col">
      <Toast message={toast.message} type={toast.type} show={toast.show} onClose={hideToast} />
      <div className="w-full flex justify-center px-3 pt-4 sm:pt-6 pb-2">
        <div className="w-full max-w-4xl glass-card-solid px-5 sm:px-8 py-5 sm:py-6">
          <div className="flex flex-col sm:flex-row items-center justify-between gap-4 mb-5">
            <div>
              <h1 className="text-2xl font-bold text-slate-800">Permisos especiales</h1>
              <p className="text-sm text-slate-500 mt-1">Añade permisos adicionales a usuarios concretos</p>
            </div>
            <button type="button" className="btn-primary bg-slate-800 text-white hover:bg-slate-900 text-sm" onClick={() => router.push("/modulos/administracion")}>
              Volver
            </button>
          </div>

          <form onSubmit={asignarPermiso} className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="text-xs font-semibold text-slate-600">
              Usuario
              <Combobox
                id="usuario-especial"
                options={catalogo?.usuarios.map((usuario) => ({
                  value: String(usuario.id),
                  label: `${[usuario.nombre, usuario.apellidos].filter(Boolean).join(" ")}${usuario.username ? ` (${usuario.username})` : ""}`,
                })) ?? []}
                value={seleccion.ministerioId}
                onChange={(ministerioId) => setSeleccion((prev) => ({ ...prev, ministerioId }))}
                placeholder="Selecciona un usuario"
                searchPlaceholder="Buscar por nombre o usuario..."
                emptyMessage="No se encontraron usuarios."
                disabled={loading || !catalogo?.usuarios.length}
                className="mt-1"
                aria-label="Usuario"
              />
            </label>
            <label className="text-xs font-semibold text-slate-600">
              Módulo
              <select
                value={seleccion.moduloId}
                onChange={(event) => setSeleccion((prev) => ({ ...prev, moduloId: event.target.value }))}
                className="select-glass mt-1 w-full"
                required
              >
                <option value="">Selecciona un módulo</option>
                {catalogo?.modulos.map((modulo) => (
                  <option key={modulo.id} value={modulo.id}>{modulo.nombre}</option>
                ))}
              </select>
            </label>
            <label className="text-xs font-semibold text-slate-600 sm:col-span-2">
              Permiso
              <select
                value={seleccion.permisoId}
                onChange={(event) => setSeleccion((prev) => ({ ...prev, permisoId: event.target.value }))}
                className="select-glass mt-1 w-full"
                required
              >
                <option value="">Selecciona un permiso</option>
                {catalogo?.permisos.map((permiso) => (
                  <option key={permiso.id} value={permiso.id}>{permiso.nombre} ({permiso.clave})</option>
                ))}
              </select>
            </label>
            <button
              type="submit"
              disabled={
                asignando ||
                loading ||
                !catalogo?.usuarios.length ||
                !catalogo.modulos.length ||
                !catalogo.permisos.length ||
                !seleccion.ministerioId ||
                !seleccion.moduloId ||
                !seleccion.permisoId
              }
              className="btn-primary sm:col-span-2 bg-emerald-600 text-white hover:bg-emerald-700 disabled:opacity-40"
            >
              {asignando ? "Asignando..." : "Añadir permiso"}
            </button>
          </form>
        </div>
      </div>

      <div className="w-full flex justify-center px-3 pb-6">
        <div className="w-full max-w-4xl">
          {loading ? <LoaderPersonalizado>Cargando permisos especiales...</LoaderPersonalizado> : loadError ? (
            <div className="glass-card-solid p-5 text-center">
              <p className="text-sm text-red-600">{loadError}</p>
              <button type="button" onClick={() => void cargarDatos()} className="mt-3 text-sm font-medium text-blue-700 hover:text-blue-800">Reintentar</button>
            </div>
          ) : !catalogo?.asignaciones.length ? (
            <div className="glass-card-solid p-5 text-center text-sm text-slate-500">Todavía no hay permisos especiales asignados.</div>
          ) : (
            <div className="space-y-2">
              {catalogo.asignaciones.map((asignacion) => (
                <div key={asignacion.id} className="glass-card-solid p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <p className="font-semibold text-slate-800">
                      {[asignacion.ministerio.nombre, asignacion.ministerio.apellidos].filter(Boolean).join(" ")}
                      {asignacion.ministerio.username && <span className="ml-2 text-xs font-normal text-slate-500">({asignacion.ministerio.username})</span>}
                    </p>
                    <p className="text-sm text-slate-600 mt-1">
                      {asignacion.modulo.nombre} · {asignacion.permiso.nombre}
                      <code className="ml-2 text-xs text-slate-500">{asignacion.permiso.clave}</code>
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void quitarPermiso(asignacion.id)}
                    className="text-xs bg-red-50 text-red-600 hover:bg-red-100 px-3 py-2 rounded-lg font-medium"
                  >
                    Quitar permiso
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </main>
  );
}
