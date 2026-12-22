"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { ChevronLeft, ClipboardList, FilePlus, IdCard, Library } from "lucide-react";
import LoaderPersonalizado from "../../components/LoaderPersonalizado";
import ModuleMenuCard from "../../components/ModuleMenuCard";
import { useCredencialesPermissions } from "@/app/hooks/useCredencialesPermissions";

export default function GestorCredenciales() {
  const router = useRouter();
  const { ready, canAccess, canCreate, canRequest } = useCredencialesPermissions();

  useEffect(() => {
    if (ready && !canAccess) router.replace("/dashboard");
  }, [ready, canAccess, router]);

  if (!ready || !canAccess) {
    return <LoaderPersonalizado>Cargando permisos...</LoaderPersonalizado>;
  }

  return (
    <main className="min-h-screen min-h-dvh flex flex-col">
      <div className="w-full flex justify-center px-3 pt-4 sm:pt-6 pb-2">
        <div className="w-full max-w-4xl glass-card-solid px-5 sm:px-8 py-5 sm:py-6">
          <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
            <h1 className="text-2xl sm:text-3xl font-bold text-slate-800 tracking-tight">
              Gestor de Credenciales
            </h1>
            <button
              type="button"
              className="btn-primary bg-slate-800 text-white hover:bg-slate-900 shadow-lg shadow-slate-800/20 text-sm"
              onClick={() => router.push("/dashboard")}
            >
              <ChevronLeft className="w-5 h-5" aria-hidden="true" />
              Menú principal
            </button>
          </div>
        </div>
      </div>

      <div className="flex-1 w-full flex justify-center px-3 py-4">
        <div className="w-full max-w-4xl">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {canRequest && (
              <>
                <ModuleMenuCard
                  title="Solicitar credenciales"
                  description="Crea una solicitud de credenciales seleccionando ministerios."
                  colors={{ bg: "from-blue-500 to-indigo-600", iconBg: "bg-blue-100", iconText: "text-blue-700" }}
                  icon={<FilePlus className="w-7 h-7" />}
                  onClick={() => router.push("/modulos/gestor-credenciales/solicitar")}
                />
                <ModuleMenuCard
                  title="Mis solicitudes"
                  description="Consulta tus solicitudes y el estado de expedición."
                  colors={{ bg: "from-emerald-500 to-teal-600", iconBg: "bg-emerald-100", iconText: "text-emerald-700" }}
                  icon={<ClipboardList className="w-7 h-7" />}
                  onClick={() => router.push("/modulos/gestor-credenciales/mis-solicitudes")}
                />
              </>
            )}
            {canCreate && (
              <>
              <ModuleMenuCard
                title="Generar credenciales"
                description="Revisa las solicitudes pendientes y expide las credenciales."
                colors={{ bg: "from-amber-500 to-orange-600", iconBg: "bg-amber-100", iconText: "text-amber-700" }}
                icon={<IdCard className="w-7 h-7" />}
                onClick={() => router.push("/modulos/gestor-credenciales/generar")}
              />
              <ModuleMenuCard
                title="Gestionar credenciales"
                description="Consulta las credenciales expedidas, descarga el PDF o elimina las que ya no deban utilizarse."
                colors={{ bg: "from-violet-500 to-indigo-600", iconBg: "bg-violet-100", iconText: "text-violet-700" }}
                icon={<Library className="w-7 h-7" />}
                onClick={() => router.push("/modulos/gestor-credenciales/credenciales")}
              />
              </>
            )}
          </div>
        </div>
      </div>
    </main>
  );
}
