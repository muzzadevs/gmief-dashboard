export function normalizeSearchText(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

export function searchIncludes(text: string, query: string): boolean {
  return normalizeSearchText(text).includes(normalizeSearchText(query));
}

export function searchStartsWith(text: string, query: string): boolean {
  return normalizeSearchText(text).startsWith(normalizeSearchText(query));
}

export function ministerioMatchesSearch(
  ministerio: { nombre: string; apellidos: string | null; alias: string | null; codigo: string | null },
  query: string
): boolean {
  const normalizedQuery = normalizeSearchText(query);
  if (!normalizedQuery) return true;

  const { nombre, apellidos, alias, codigo } = ministerio;
  const nombreCompleto = [nombre.trim(), apellidos?.trim()].filter(Boolean).join(" ");
  return [nombreCompleto, alias, codigo].some(
    (value) => value != null && normalizeSearchText(value).includes(normalizedQuery)
  );
}
