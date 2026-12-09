export type SemanticTable = {
  name: string;
  description: string;
  synonyms: readonly string[];
  columns: readonly string[];
  primaryKey?: string;
  foreignKeys?: readonly { column: string; references: string }[];
  granularity: string;
  verifiedRules: readonly string[];
};

export const SEMANTIC_TABLES: readonly SemanticTable[] = [
  {
    name: "ministerios",
    description: "Personas registradas como ministerios o candidatos y su pertenencia actual.",
    synonyms: ["ministerio", "ministerios", "persona", "candidato", "pastor", "miembro"],
    columns: ["id", "nombre", "apellidos", "alias", "iglesia_id", "estado_id", "tipo", "activo"],
    primaryKey: "id",
    foreignKeys: [
      { column: "iglesia_id", references: "iglesias.id" },
      { column: "estado_id", references: "estados.id" },
    ],
    granularity: "Una fila por registro de ministerio o candidato.",
    verifiedRules: [
      "Los nombres pueden estar separados en nombre y apellidos.",
      "El tipo distingue registros, pero los nombres exactos admitidos son los almacenados en tipo.",
    ],
  },
  {
    name: "iglesias",
    description: "Iglesias locales, ubicación geográfica y pertenencia zonal.",
    synonyms: ["iglesia", "iglesias", "templo", "congregación"],
    columns: ["id", "nombre", "municipio", "provincia", "zona_id", "subzona_id", "activo"],
    primaryKey: "id",
    foreignKeys: [
      { column: "zona_id", references: "zonas.id" },
      { column: "subzona_id", references: "subzonas.id" },
    ],
    granularity: "Una fila por iglesia.",
    verifiedRules: ["zona_id identifica la zona a la que pertenece la iglesia."],
  },
  {
    name: "zonas",
    description: "Zonas administrativas de la organización.",
    synonyms: ["zona", "zonas", "demarcación"],
    columns: ["id", "nombre", "codigo", "activo"],
    primaryKey: "id",
    granularity: "Una fila por zona.",
    verifiedRules: [],
  },
  {
    name: "subzonas",
    description: "Subzonas pertenecientes a una zona.",
    synonyms: ["subzona", "subzonas"],
    columns: ["id", "nombre", "zona_id", "activo"],
    primaryKey: "id",
    foreignKeys: [{ column: "zona_id", references: "zonas.id" }],
    granularity: "Una fila por subzona.",
    verifiedRules: [],
  },
  {
    name: "estados",
    description: "Estados de registro asociados a los ministerios.",
    synonyms: ["estado", "estados", "situación"],
    columns: ["id", "nombre"],
    primaryKey: "id",
    granularity: "Una fila por estado.",
    verifiedRules: [],
  },
  {
    name: "cargos",
    description: "Cargos ministeriales disponibles.",
    synonyms: ["cargo", "cargos", "responsabilidad"],
    columns: ["id", "cargo"],
    primaryKey: "id",
    granularity: "Una fila por cargo.",
    verifiedRules: [],
  },
  {
    name: "ministerio_cargo",
    description: "Asignaciones actuales entre ministerios y cargos.",
    synonyms: ["cargo ministerial", "asignación", "ministerio cargo"],
    columns: ["ministerio_id", "cargo_id"],
    foreignKeys: [
      { column: "ministerio_id", references: "ministerios.id" },
      { column: "cargo_id", references: "cargos.id" },
    ],
    granularity: "Una relación por ministerio y cargo.",
    verifiedRules: [],
  },
  {
    name: "candidato_detalle",
    description: "Fechas del proceso de candidatura de un ministerio.",
    synonyms: ["candidato", "candidatura", "fechas candidato"],
    columns: ["ministerio_id", "fecha_inicio", "fecha_candidato_local", "fecha_candidato_nacional"],
    foreignKeys: [{ column: "ministerio_id", references: "ministerios.id" }],
    granularity: "Una fila por ministerio candidato.",
    verifiedRules: [],
  },
  {
    name: "pastores_iglesia",
    description: "Asignación actual de un pastor a una iglesia.",
    synonyms: ["pastor actual", "pastor", "asignación pastoral"],
    columns: ["iglesia_id", "ministerio_id"],
    foreignKeys: [
      { column: "iglesia_id", references: "iglesias.id" },
      { column: "ministerio_id", references: "ministerios.id" },
    ],
    granularity: "Una asignación actual por iglesia y ministro.",
    verifiedRules: [],
  },
  {
    name: "historial_pastoral",
    description: "Vista segura de inicio y fin de asignaciones pastorales.",
    synonyms: [
      "historial pastoral",
      "histórico pastoral",
      "inicio como pastor",
      "fin como pastor",
      "pastoreado",
      "pastorear",
      "obrero",
      "obreros",
      "pastor",
      "pastores",
      "más veces",
    ],
    columns: ["id", "ministerio_id", "campo", "valor_anterior", "valor_nuevo", "fecha"],
    foreignKeys: [{ column: "ministerio_id", references: "ministerios.id" }],
    granularity: "Una fila por evento pastoral registrado.",
    verifiedRules: [
      "Solo expone los eventos Inicio como pastor y Fin como pastor.",
      "La fecha indica cuándo se registró el evento; no confirma por sí sola la duración efectiva.",
      "La iglesia puede aparecer en valor_anterior o valor_nuevo.",
      "Para contar cuántas veces alguien empezó a pastorear, cuenta los eventos Inicio como pastor y no los eventos Fin como pastor.",
      "Para responder qué iglesias ha pastoreado alguien, devuelve los nombres únicos asociados a eventos Inicio como pastor y no repitas una iglesia.",
      "No describas por separado los eventos de inicio y fin salvo que la persona lo pregunte.",
    ],
  },
  {
    name: "solicitudes_credencial",
    description: "Solicitudes generales de expedición de credenciales.",
    synonyms: ["solicitud", "solicitudes", "credencial", "credenciales", "expedición"],
    columns: ["id", "fecha", "estado"],
    primaryKey: "id",
    granularity: "Una fila por solicitud de credenciales.",
    verifiedRules: ["No existen criterios empresariales adicionales definidos en el código actual."],
  },
  {
    name: "solicitud_credencial_items",
    description: "Ministerios incluidos en una solicitud de credenciales.",
    synonyms: ["items credencial", "ministerios solicitados", "credencial expedida"],
    columns: ["solicitud_id", "ministerio_id", "expedida", "fecha_expedicion"],
    foreignKeys: [
      { column: "solicitud_id", references: "solicitudes_credencial.id" },
      { column: "ministerio_id", references: "ministerios.id" },
    ],
    granularity: "Una fila por ministerio dentro de una solicitud.",
    verifiedRules: ["expedida indica si la credencial ya fue expedida."],
  },
];
