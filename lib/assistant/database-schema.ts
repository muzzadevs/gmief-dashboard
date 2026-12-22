import { getAdminTableDefinitions } from "@/lib/adminDynamicTables";
import { prisma } from "@/lib/prisma";
import { SEMANTIC_TABLES } from "./semantic-catalog";

export type AssistantTable = {
  name: string;
  description: string;
  synonyms: readonly string[];
  columns: readonly string[];
  foreignKeys: readonly { column: string; references: string }[];
  granularity: string;
  verifiedRules: readonly string[];
};

export type AssistantDatabaseSchema = {
  tables: AssistantTable[];
  allowedColumns: ReadonlyMap<string, ReadonlySet<string>>;
};

type ForeignKeyRow = {
  tableName: string;
  columnName: string;
  referencedTable: string;
  referencedColumn: string;
};

const PRIVATE_TABLES = new Set([
  "auditoria",
  "observaciones",
  "roles",
  "permisos",
  "modulos",
  "rol_modulo_permisos",
  "rol_cargos",
  "ministerios_historico",
]);

const PRIVATE_COLUMN = /(?:password|hash|token|secret|credential|dni|nie|encrypted|telefono|email|direccion|nacimiento|imagen|blob|observacion|notas|detalles|username|actor|solicitante|motivo_denegacion)/i;

const SEMANTIC_BY_NAME = new Map(SEMANTIC_TABLES.map((table) => [table.name, table]));

let cachedSchema: AssistantDatabaseSchema | null = null;
let cachedAt = 0;
const SCHEMA_CACHE_TTL_MS = 5 * 60_000;

export function isAssistantAllowedTable(name: string): boolean {
  return !PRIVATE_TABLES.has(name.toLowerCase());
}

export function isAssistantAllowedColumn(name: string): boolean {
  return !PRIVATE_COLUMN.test(name);
}

export async function getAssistantDatabaseSchema(): Promise<AssistantDatabaseSchema> {
  if (cachedSchema && Date.now() - cachedAt < SCHEMA_CACHE_TTL_MS) {
    return cachedSchema;
  }

  const [definitions, foreignKeyRows] = await Promise.all([
    getAdminTableDefinitions(),
    prisma.$queryRaw<ForeignKeyRow[]>`
      SELECT
        TABLE_NAME AS tableName,
        COLUMN_NAME AS columnName,
        REFERENCED_TABLE_NAME AS referencedTable,
        REFERENCED_COLUMN_NAME AS referencedColumn
      FROM information_schema.KEY_COLUMN_USAGE
      WHERE TABLE_SCHEMA = DATABASE()
        AND REFERENCED_TABLE_NAME IS NOT NULL
    `,
  ]);
  const allowedTables = new Set(
    definitions
      .map((definition) => definition.key)
      .filter(isAssistantAllowedTable)
  );
  const allowedColumns = new Map<string, ReadonlySet<string>>();
  const tables: AssistantTable[] = [];

  for (const definition of definitions) {
    const name = definition.key;
    if (!allowedTables.has(name)) continue;
    const columns = definition.columns
      .map((column) => column.name)
      .filter(isAssistantAllowedColumn);
    if (columns.length === 0) continue;

    const semantic = SEMANTIC_BY_NAME.get(name);
    const foreignKeys = foreignKeyRows
      .filter((foreignKey) => foreignKey.tableName === name)
      .filter(
        (foreignKey) =>
          columns.includes(foreignKey.columnName) &&
          allowedTables.has(foreignKey.referencedTable)
      )
      .map((foreignKey) => ({
        column: foreignKey.columnName,
        references: `${foreignKey.referencedTable}.${foreignKey.referencedColumn}`,
      }));

    allowedColumns.set(name, new Set(columns));
    tables.push({
      name,
      description: semantic?.description ?? definition.label,
      synonyms: semantic?.synonyms ?? [],
      columns,
      foreignKeys,
      granularity: semantic?.granularity ?? "Granularidad no documentada; una fila representa un registro.",
      verifiedRules: semantic?.verifiedRules ?? [],
    });
  }

  const pastoralHistory = SEMANTIC_BY_NAME.get("historial_pastoral");
  if (pastoralHistory) {
    allowedColumns.set(pastoralHistory.name, new Set(pastoralHistory.columns));
    tables.push({
      ...pastoralHistory,
      foreignKeys: pastoralHistory.foreignKeys ?? [],
    });
  }

  cachedSchema = { tables, allowedColumns };
  cachedAt = Date.now();
  return cachedSchema;
}

export function clearAssistantDatabaseSchemaCache(): void {
  cachedSchema = null;
  cachedAt = 0;
}
