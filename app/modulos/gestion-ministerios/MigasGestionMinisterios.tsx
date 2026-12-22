"use client";

import Image from "next/image";
import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { useZonasStore } from "@/store/zonasStore";

const base = "/modulos/gestion-ministerios";

type Props = {
  nivel: "zonas" | "iglesias" | "ministerios";
  pagina?: string;
  navegacionDeshabilitada?: boolean;
};

export default function MigasGestionMinisterios({ nivel, pagina, navegacionDeshabilitada }: Props) {
  const zona = useZonasStore((state) => state.zonaSelected);
  const iglesia = useZonasStore((state) => state.iglesiaSelected);
  const setZonaSelected = useZonasStore((state) => state.setZonaSelected);

  const migas = [{ href: base, texto: "Gestión de Ministerios" }];
  if (nivel !== "zonas") {
    migas.push({ href: `${base}/zonas-subzonas`, texto: zona?.nombre ?? "Iglesias" });
  }
  if (nivel === "ministerios") {
    migas.push({ href: `${base}/ministerios`, texto: iglesia ? `${iglesia.nombre} · Ministerios` : "Ministerios" });
  }
  if (pagina) migas.push({ href: "", texto: pagina });

  return (
    <nav aria-label="Ruta de navegación" className="min-w-0 w-full">
      <ol role="list" className="flex flex-wrap items-center gap-x-1 gap-y-1.5 text-xs sm:text-sm">
        <li className="shrink-0">
          {navegacionDeshabilitada ? (
            <span className="inline-flex size-9 items-center justify-center overflow-hidden rounded-xl bg-black p-1.5 opacity-50" aria-hidden="true">
              <Image src="/FCLogoTemporal.png" alt="" width={24} height={24} />
            </span>
          ) : (
            <Link
              href="/dashboard"
              aria-label="Menú principal de filadelfiaConecta"
              className="inline-flex size-9 items-center justify-center overflow-hidden rounded-xl bg-black p-1.5 shadow-sm transition-shadow hover:ring-2 hover:ring-slate-400 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
            >
              <Image src="/FCLogoTemporal.png" alt="" width={24} height={24} />
            </Link>
          )}
        </li>
        {migas.map(({ href, texto }, index) => {
          const actual = index === migas.length - 1;
          return (
            <li key={href} className="flex min-w-0 max-w-full items-center gap-1">
              <ChevronRight className="size-3.5 shrink-0 text-slate-400" aria-hidden="true" />
              {actual ? (
                <span aria-current="page" className="min-w-0 rounded-lg bg-slate-100 px-2 py-1.5 font-semibold text-slate-800 [overflow-wrap:anywhere]">
                  {texto}
                </span>
              ) : navegacionDeshabilitada ? (
                <span className="px-2 py-1.5 text-slate-500 [overflow-wrap:anywhere]">{texto}</span>
              ) : (
                <Link
                  href={href}
                  onNavigate={href === base ? () => setZonaSelected(null) : undefined}
                  className="min-w-0 rounded-lg px-2 py-1.5 font-medium text-slate-600 transition-colors hover:bg-blue-50 hover:text-blue-800 focus-visible:outline-2 focus-visible:outline-blue-600 [overflow-wrap:anywhere]"
                >
                  {texto}
                </Link>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
