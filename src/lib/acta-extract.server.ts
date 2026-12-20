import { streamResponse } from "@lovable.dev/ai-gateway";
import { z } from "zod";
import type { ActaExtraida } from "./acta";

const str = { type: ["string", "null"] } as const;
const int = { type: "integer" } as const;

const equipoSchema = {
  type: "object",
  additionalProperties: false,
  required: ["nombre", "puntos", "jugadores", "reemplazos", "anotaciones", "expulsiones"],
  properties: {
    nombre: { type: "string" },
    puntos: { type: ["integer", "null"] },
    jugadores: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["dorsal", "nombre", "titular", "categoria"],
        properties: { dorsal: int, nombre: { type: "string" }, titular: { type: "boolean" }, categoria: str },
      },
    },
    reemplazos: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["sale", "entra", "minuto", "motivo"],
        properties: { sale: int, entra: int, minuto: int, motivo: { type: "string" } },
      },
    },
    anotaciones: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["dorsal", "minuto", "tipo"],
        properties: { dorsal: int, minuto: int, tipo: { type: "string" } },
      },
    },
    expulsiones: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["dorsal", "minuto", "tipo"],
        properties: { dorsal: int, minuto: int, tipo: { type: "string", enum: ["temporal", "definitiva"] } },
      },
    },
  },
} as const;

const actaSchema = {
  type: "object",
  additionalProperties: false,
  required: ["es_acta", "competicion", "fecha", "codigo", "lugar", "equipos"],
  properties: {
    es_acta: { type: "boolean" },
    competicion: str,
    fecha: str,
    codigo: str,
    lugar: str,
    equipos: { type: "array", items: equipoSchema },
  },
} as const;

const PROMPT = `Eres un lector de actas oficiales de partidos de rugby. Extrae los datos del PDF adjunto tal como aparecen, sin inventar nada.

- es_acta: false si el documento no es un acta de partido (en ese caso deja equipos vacío).
- fecha: en formato AAAA-MM-DD.
- codigo: el código del encuentro (por ejemplo DH_083).
- lugar: el terreno de juego.
- equipos: exactamente dos, primero el local (el de la izquierda) y después el visitante. "puntos" es el marcador final de cada uno.
- jugadores: todos los de cada equipo. Los de la tabla JUGADORES son titulares (titular: true) y los de SUPLENTES no (titular: false). "dorsal" es solo el número (ignora la C de capitán). "nombre" tal cual figura (APELLIDOS, NOMBRE) en una sola línea. "categoria" es la columna Cat.
- reemplazos: cada fila de la tabla REEMPLAZOS del equipo, con el dorsal que sale, el que entra, el minuto y el motivo literal.
- anotaciones: cada fila de MARCADOR del equipo (dorsal, minuto y tipo literal).
- expulsiones: temporales y definitivas de cada equipo.

Cada tabla aparece dos veces, una por equipo, en el mismo orden que los equipos: no mezcles las filas de un equipo con las del otro.`;

const parsed = z.object({
  es_acta: z.boolean(),
  competicion: z.string().nullable(),
  fecha: z.string().nullable(),
  codigo: z.string().nullable(),
  lugar: z.string().nullable(),
  equipos: z.array(
    z.object({
      nombre: z.string(),
      puntos: z.number().int().nullable(),
      jugadores: z.array(z.object({ dorsal: z.number().int(), nombre: z.string(), titular: z.boolean(), categoria: z.string().nullable() })),
      reemplazos: z.array(z.object({ sale: z.number().int(), entra: z.number().int(), minuto: z.number().int(), motivo: z.string() })),
      anotaciones: z.array(z.object({ dorsal: z.number().int(), minuto: z.number().int(), tipo: z.string() })),
      expulsiones: z.array(z.object({ dorsal: z.number().int(), minuto: z.number().int(), tipo: z.enum(["temporal", "definitiva"]) })),
    }),
  ),
});

/** Lee un acta en PDF (base64) y devuelve sus datos, o null si el documento no es un acta legible. */
export async function extraerActa(fileBase64: string, filename: string): Promise<ActaExtraida | null> {
  const stream = await streamResponse({
    model: "openai/gpt-6-astra",
    input: [
      {
        role: "user",
        content: [
          { type: "input_text", text: PROMPT },
          { type: "input_file", filename, file_data: `data:application/pdf;base64,${fileBase64}` },
        ],
      },
    ],
    text: { format: { type: "json_schema", name: "acta_rugby", schema: actaSchema, strict: true } },
  });

  let texto = "";
  for await (const ev of stream) {
    if (ev.type === "response.output_text.delta") texto += ev.delta;
  }

  const result = parsed.safeParse(JSON.parse(texto));
  if (!result.success || !result.data.es_acta || result.data.equipos.length !== 2) return null;
  const { es_acta: _omit, ...acta } = result.data;
  const fecha = acta.fecha && /^\d{4}-\d{2}-\d{2}$/.test(acta.fecha) ? acta.fecha : null;
  return { ...acta, fecha };
}
