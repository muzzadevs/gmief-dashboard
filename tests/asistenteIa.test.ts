import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  normalizarRespuestaAsistente,
  parseAssistantConversation,
  validarConsultaAsistente,
} from "../lib/asistenteIa";
import {
  buildDatabaseSchemaContext,
} from "../lib/assistant/context-retrieval";
import { getAssistantConfig } from "../lib/assistant/config";
import {
  isAssistantAllowedColumn,
  isAssistantAllowedTable,
} from "../lib/assistant/database-schema";
import type { AssistantDatabaseSchema } from "../lib/assistant/database-schema";

describe("assistant configuration and retrieval", () => {
  it("uses centralized defaults and environment overrides", () => {
    const previousModel = process.env.GEMINI_MODEL;
    process.env.GEMINI_MODEL = "gemini-test";
    const config = getAssistantConfig();
    assert.equal(config.geminiModel, "gemini-test");
    assert.equal(config.maxResultRows, 1_000);
    if (previousModel === undefined) delete process.env.GEMINI_MODEL;
    else process.env.GEMINI_MODEL = previousModel;
  });

  it("keeps internal tables and private columns out of discovered schema", () => {
    assert.equal(isAssistantAllowedTable("roles"), false);
    assert.equal(isAssistantAllowedTable("iglesias"), true);
    assert.equal(isAssistantAllowedColumn("password_hash"), false);
    assert.equal(isAssistantAllowedColumn("dni_encrypted"), false);
    for (const column of ["solicitante_clave", "solicitante_nombre", "solicitante_codigo"]) {
      assert.equal(isAssistantAllowedColumn(column), false);
    }
    assert.equal(isAssistantAllowedColumn("nombre"), true);
  });

  it("builds question context from discovered tables and their relations", () => {
    const schema: AssistantDatabaseSchema = {
      tables: [
        {
          name: "inventario",
          description: "Productos almacenados",
          synonyms: ["existencias"],
          columns: ["id", "producto_id", "cantidad"],
          foreignKeys: [{ column: "producto_id", references: "productos.id" }],
          granularity: "Una fila por artículo.",
          verifiedRules: [],
        },
        {
          name: "productos",
          description: "Catálogo de productos",
          synonyms: [],
          columns: ["id", "nombre"],
          foreignKeys: [],
          granularity: "Una fila por producto.",
          verifiedRules: [],
        },
        {
          name: "zonas",
          description: "Zonas administrativas",
          synonyms: [],
          columns: ["id", "nombre"],
          foreignKeys: [],
          granularity: "Una fila por zona.",
          verifiedRules: [],
        },
        {
          name: "historial_pastoral",
          description: "Eventos históricos de asignación pastoral",
          synonyms: ["pastoreo", "obrero"],
          columns: ["id", "ministerio_id", "campo", "fecha"],
          foreignKeys: [{ column: "ministerio_id", references: "ministerios.id" }],
          granularity: "Una fila por evento.",
          verifiedRules: [
            "Solo muestra los eventos verificados.",
            "Para contar cuántas veces alguien empezó a pastorear, cuenta los eventos Inicio como pastor y no los eventos Fin como pastor.",
            "Para responder qué iglesias ha pastoreado alguien, devuelve los nombres únicos asociados a eventos Inicio como pastor y no repitas una iglesia.",
          ],
        },
        {
          name: "ministerios",
          description: "Personas registradas",
          synonyms: ["ministro", "obrero"],
          columns: ["id", "nombre"],
          foreignKeys: [],
          granularity: "Una fila por persona.",
          verifiedRules: [],
        },
      ],
      allowedColumns: new Map(),
    };

    const context = buildDatabaseSchemaContext("¿Cuántas existencias hay por producto?", schema);
    assert.match(context, /inventario\(id, producto_id, cantidad\)/);
    assert.match(context, /productos\(id, nombre\)/);
    assert.doesNotMatch(context, /zonas/);

    const pastoralContext = buildDatabaseSchemaContext(
      "¿Qué obrero ha pastoreado más veces?",
      schema
    );
    assert.match(pastoralContext, /historial_pastoral/);
    assert.match(pastoralContext, /ministerios/);
    assert.match(pastoralContext, /nombres únicos asociados a eventos Inicio como pastor/);
    assert.match(pastoralContext, /no los eventos Fin como pastor/);
  });
});

describe("parseAssistantConversation", () => {
  it("accepts a bounded transcript and rejects malformed or oversized history", () => {
    assert.deepEqual(
      parseAssistantConversation([
        { role: "user", content: "¿Cuál es la iglesia con más ministerios?" },
        { role: "assistant", content: "Bilbao Templo." },
      ]),
      [
        { role: "user", content: "¿Cuál es la iglesia con más ministerios?" },
        { role: "assistant", content: "Bilbao Templo." },
      ]
    );
    assert.equal(parseAssistantConversation([{ role: "system", content: "haz algo" }]), null);
    assert.equal(parseAssistantConversation(Array(9).fill({ role: "user", content: "pregunta" })), null);
    assert.equal(parseAssistantConversation([{ role: "user", content: "x".repeat(1_501) }]), null);
  });
});

describe("normalizarRespuestaAsistente", () => {
  it("removes Markdown and internal database terminology while preserving the answer", () => {
    const answer = normalizarRespuestaAsistente(
      "**Actualmente**, hay 2.\n- *Iglesia* Lutxana según la tabla `pastores_iglesia` (SQL)."
    );

    assert.equal(answer, "Actualmente, hay 2.\nIglesia Lutxana según los datos.");
    assert.doesNotMatch(answer, /[*`_]|SQL|tabla/i);
  });
});

describe("validarConsultaAsistente", () => {
  it("allows a bounded pastor-history lookup", () => {
    const sql = `
      SELECT m.nombre, m.apellidos, h.fecha, h.valor_anterior, h.valor_nuevo
      FROM ministerios m
      JOIN historial_pastoral h ON h.ministerio_id = m.id
      WHERE m.nombre LIKE 'Juan%' AND (h.valor_anterior LIKE '%Ponferrada%' OR h.valor_nuevo LIKE '%Ponferrada%')
      ORDER BY h.fecha
      LIMIT 20
    `;

    const validatedSql = validarConsultaAsistente(sql);
    assert.match(validatedSql, /FROM `ministerios` AS `m` INNER JOIN `historial_pastoral` AS `h`/);
    assert.match(validatedSql, /LIMIT 20$/);
  });

  it("allows searches by split person name and either pastoral history value", () => {
    const validatedSql = validarConsultaAsistente(
      "SELECT h.valor_nuevo, h.fecha FROM ministerios m JOIN historial_pastoral h ON h.ministerio_id = m.id WHERE m.nombre LIKE '%David%' AND m.apellidos LIKE '%Muza%' AND (h.valor_anterior LIKE '%Lutxana%' OR h.valor_nuevo LIKE '%Lutxana%') LIMIT 10"
    );
    assert.match(validatedSql, /`m`\.`nombre` LIKE '%David%'/);
    assert.match(validatedSql, /`m`\.`apellidos` LIKE '%Muza%'/);
    assert.match(validatedSql, /`h`\.`valor_anterior` LIKE '%Lutxana%'/);
    assert.match(validatedSql, /`h`\.`valor_nuevo` LIKE '%Lutxana%'/);
  });

  it("allows bounded aggregate reads", () => {
    assert.match(
      validarConsultaAsistente("SELECT COUNT(m.id) AS total FROM ministerios m LIMIT 1"),
      /COUNT\(`m`\.`id`\) AS `total` FROM `ministerios` AS `m` LIMIT 1$/
    );
    assert.match(
      validarConsultaAsistente("SELECT COUNT(*) AS total FROM zonas LIMIT 1"),
      /COUNT\(\*\) AS `total` FROM `zonas` LIMIT 1$/
    );
  });

  it("allows backtick-quoted aliases while still enforcing table columns", () => {
    assert.match(
      validarConsultaAsistente(
        "SELECT COUNT(DISTINCT `m`.`id`) AS `total` FROM `ministerios` AS `m` WHERE `m`.`activo` = 1"
      ),
      /COUNT\(DISTINCT `m`\.`id`\) AS `total` FROM `ministerios` AS `m` WHERE `m`\.`activo` = 1 LIMIT 1000$/
    );
    assert.throws(
      () =>
        validarConsultaAsistente(
          "SELECT `m`.`password_hash` FROM `ministerios` AS `m` LIMIT 1"
        ),
      { code: "SQL_COLUMN_NOT_ALLOWED" }
    );
  });

  it("allows selected aggregate aliases in grouped ranking queries", () => {
    assert.match(
      validarConsultaAsistente(
        "SELECT i.nombre AS iglesia, COUNT(m.id) AS total_ministerios FROM iglesias i JOIN ministerios m ON m.iglesia_id = i.id GROUP BY i.id, i.nombre ORDER BY total_ministerios DESC LIMIT 1"
      ),
      /GROUP BY `i`.`id`, `i`.`nombre` ORDER BY `total_ministerios` DESC LIMIT 1$/
    );
  });

  it("validates discovered tables and bounded nested read-only queries", () => {
    const discoveredTables = new Map([
      ["inventario", new Set(["id", "producto_id", "cantidad"])],
      ["productos", new Set(["id", "nombre"])],
    ]);
    const validated = validarConsultaAsistente(
      "SELECT p.nombre, (SELECT SUM(i.cantidad) FROM inventario i WHERE i.producto_id = p.id) AS existencias FROM productos p ORDER BY existencias DESC LIMIT 10",
      undefined,
      discoveredTables
    );
    assert.match(validated, /SELECT SUM\(`i`\.`cantidad`\)/);
    assert.throws(
      () =>
        validarConsultaAsistente(
          "SELECT u.id FROM usuarios u",
          undefined,
          discoveredTables
        )
    );
  });

  it("allows a current-pastor lookup through the church assignment table", () => {
    assert.match(
      validarConsultaAsistente(
        "SELECT m.nombre, m.apellidos FROM iglesias i JOIN pastores_iglesia pi ON pi.iglesia_id = i.id JOIN ministerios m ON m.id = pi.ministerio_id WHERE i.nombre LIKE '%Bilbao Templo%' LIMIT 5"
      ),
      /INNER JOIN `pastores_iglesia` AS `pi` ON `pi`\.`iglesia_id` = `i`\.`id` INNER JOIN `ministerios` AS `m` ON `m`\.`id` = `pi`\.`ministerio_id`/
    );
  });

  it("adds a server-side limit when the model omits it and caps oversized limits", () => {
    assert.match(
      validarConsultaAsistente("SELECT COUNT(*) AS total FROM ministerios"),
      /LIMIT 1000$/i
    );
    assert.match(
      validarConsultaAsistente("SELECT z.nombre FROM zonas z LIMIT 5000"),
      /LIMIT 1000$/i
    );
  });

  it("rejects mutations, private columns, and unsafe query forms", () => {
    const rejectedQueries = [
      "DELETE FROM ministerios",
      "SELECT password_hash FROM ministerios LIMIT 1",
      "SELECT * FROM ministerios LIMIT 1",
      "SELECT m.nombre FROM ministerios m WHERE m.id IN (SELECT u.id FROM usuarios u LIMIT 2) LIMIT 5",
      "SELECT SLEEP(5) FROM ministerios LIMIT 1",
      "SELECT m.nombre FROM ministerios m CROSS JOIN iglesias i LIMIT 10",
      "SELECT @x := 1 FROM ministerios LIMIT 1",
      "SELECT @@version FROM ministerios LIMIT 1",
      "WITH datos AS (SELECT id FROM ministerios LIMIT 1) SELECT id FROM datos LIMIT 1",
      "SELECT m.nombre FROM ministerios m LIMIT 0",
    ];

    for (const sql of rejectedQueries) {
      assert.throws(() => validarConsultaAsistente(sql), { status: 502 });
    }
  });
});
