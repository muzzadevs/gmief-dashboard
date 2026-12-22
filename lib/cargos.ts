export function compararCargos(a: string, b: string): number {
  return a.localeCompare(b, "es", { sensitivity: "base" });
}

export function tieneCargoSecretarioDeZona(cargos: { cargo: { cargo: string } }[]): boolean {
  return cargos.some(({ cargo }) => /^secretari[oa]\s+de\s+zona$/i.test(cargo.cargo.trim()));
}
