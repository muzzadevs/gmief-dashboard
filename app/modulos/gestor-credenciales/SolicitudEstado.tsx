const estados: Record<string, { label: string; colors: string }> = {
  PENDIENTE: { label: "Pendiente", colors: "bg-amber-100 text-amber-800" },
  EN_PROCESO: { label: "En proceso", colors: "bg-blue-100 text-blue-800" },
  COMPLETADA: { label: "Completada", colors: "bg-emerald-100 text-emerald-800" },
  DENEGADA: { label: "Denegada", colors: "bg-red-100 text-red-800" },
};

export default function SolicitudEstado({ estado }: { estado: string }) {
  const { label, colors } = estados[estado] ?? { label: estado, colors: "bg-slate-100 text-slate-800" };

  return (
    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold ${colors}`}>
      {label}
    </span>
  );
}
