import type { AssistantDatabaseSchema, AssistantTable } from "./database-schema";

function normalize(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

export function buildDatabaseSchemaContext(
  question: string,
  schema: AssistantDatabaseSchema
): string {
  const queryTerms = new Set(normalize(question).split(/[^\p{L}\p{N}_]+/u).filter((term) => term.length > 2));
  const ranked = schema.tables
    .map((table) => ({
      table,
      score: [...table.synonyms, table.name.replace(/_/g, " "), table.description, ...table.columns]
        .flatMap((term) => normalize(term).split(/[^\p{L}\p{N}_]+/u))
        .filter((term) => term.length > 2 && queryTerms.has(term)).length,
    }))
    .sort((left, right) => right.score - left.score);
  const directlyRelevant = ranked.filter(({ score }) => score > 0).slice(0, 8).map(({ table }) => table);
  const selected = directlyRelevant.length
    ? new Set(directlyRelevant.map((table) => table.name))
    : new Set(schema.tables.map((table) => table.name));

  if (directlyRelevant.length) {
    let frontier = [...selected];
    for (let depth = 0; depth < 2; depth++) {
      const next = new Set<string>();
      for (const name of frontier) {
        const table = schema.tables.find((candidate) => candidate.name === name);
        for (const foreignKey of table?.foreignKeys ?? []) {
          const referencedTable = foreignKey.references.split(".")[0];
          if (!selected.has(referencedTable)) next.add(referencedTable);
        }
        for (const candidate of schema.tables) {
          if (
            candidate.foreignKeys.some(
              (foreignKey) => foreignKey.references.split(".")[0] === name
            ) &&
            !selected.has(candidate.name)
          ) {
            next.add(candidate.name);
          }
        }
      }
      for (const relatedName of next) selected.add(relatedName);
      frontier = [...next];
    }
  }

  const tables = schema.tables.filter((table) => selected.has(table.name));
  return tables.map(formatAssistantTable).join("\n");
}

function formatAssistantTable(table: AssistantTable): string {
  const relations = table.foreignKeys
    .map((foreignKey) => `${table.name}.${foreignKey.column} -> ${foreignKey.references}`)
    .join("; ");
  const rules = table.verifiedRules.length ? ` Reglas verificadas: ${table.verifiedRules.join(" ")}` : "";
  return `- ${table.name}(${table.columns.join(", ")}) [${table.description}] Granularidad: ${table.granularity}.${relations ? ` Relaciones: ${relations}.` : ""}${rules}`;
}
