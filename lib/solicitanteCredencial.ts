export const solicitanteCredencialSelect = {
  solicitante_nombre: true,
  solicitante_codigo: true,
} as const;

export function etiquetaSolicitanteCredencial({ solicitante_nombre, solicitante_codigo }: {
  solicitante_nombre: string | null;
  solicitante_codigo: string | null;
}) {
  if (!solicitante_nombre) return "Solicitante no registrado";
  return solicitante_codigo ? `${solicitante_nombre} (${solicitante_codigo})` : solicitante_nombre;
}
