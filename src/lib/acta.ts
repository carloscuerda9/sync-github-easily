/** Lectura de actas de partido: tipos y cálculo de minutos. Sin dependencias de servidor. */

export interface ActaJugador {
  dorsal: number;
  nombre: string;
  titular: boolean;
  categoria: string | null;
}
export interface ActaReemplazo {
  sale: number;
  entra: number;
  minuto: number;
  motivo: string;
}
export interface ActaAnotacion {
  dorsal: number;
  minuto: number;
  tipo: string;
}
export interface ActaExpulsion {
  dorsal: number;
  minuto: number;
  tipo: "temporal" | "definitiva";
}
export interface ActaEquipo {
  nombre: string;
  puntos: number | null;
  jugadores: ActaJugador[];
  reemplazos: ActaReemplazo[];
  anotaciones: ActaAnotacion[];
  expulsiones: ActaExpulsion[];
}
export interface ActaExtraida {
  competicion: string | null;
  fecha: string | null;
  codigo: string | null;
  lugar: string | null;
  equipos: ActaEquipo[];
}

export interface LineaActa {
  dorsal: number;
  nombre: string;
  titular: boolean;
  categoria: string | null;
  minutos: number;
  entro_min: number | null;
  salio_min: number | null;
  tramos: [number, number][];
  motivo_salida: string | null;
  minutos_amarilla: number;
  roja: boolean;
  puntos: number;
  ensayos: number;
}

export const DURACION_PARTIDO = 80;
const MINUTOS_AMARILLA = 10;

/** Igual que public.normalize_name en la base de datos. */
export function normalizeName(txt: string): string {
  return txt
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, " ")
    .trim();
}

/** Puntos de rugby según el tipo de anotación del acta. */
export function puntosDeAnotacion(tipo: string): number {
  const t = normalizeName(tipo);
  if (t.includes("ENSAYO DE CASTIGO")) return 7;
  if (t.includes("CONVERSION") || t.includes("TRANSFORMACION")) return 2;
  if (t.includes("CASTIGO") || t.includes("DROP")) return 3;
  if (t.includes("ENSAYO")) return 5;
  return 0;
}

function esEnsayo(tipo: string): boolean {
  const t = normalizeName(tipo);
  return t.includes("ENSAYO") && !t.includes("CONVERSION") && !t.includes("TRANSFORMACION");
}

/**
 * Calcula los minutos de cada jugador a partir de los reemplazos del acta.
 * Los titulares empiezan en el minuto 0; cada reemplazo cierra el tramo del que sale
 * y abre el del que entra (un jugador puede volver a entrar, p. ej. tras un cambio por sangre).
 * Una expulsión temporal resta 10 minutos; una definitiva termina su partido.
 */
export function calcularLineas(equipo: ActaEquipo, duracion: number = DURACION_PARTIDO): LineaActa[] {
  const clamp = (m: number) => Math.max(0, Math.min(duracion, Math.round(m)));
  const abiertos = new Map<number, number>();
  const tramos = new Map<number, [number, number][]>();
  const motivo = new Map<number, string | null>();

  for (const j of equipo.jugadores) {
    tramos.set(j.dorsal, []);
    if (j.titular) abiertos.set(j.dorsal, 0);
  }

  const cerrar = (dorsal: number, minuto: number, razon: string | null) => {
    const inicio = abiertos.get(dorsal);
    if (inicio === undefined) return;
    abiertos.delete(dorsal);
    tramos.get(dorsal)?.push([inicio, minuto]);
    motivo.set(dorsal, razon);
  };

  type Evento = { minuto: number; orden: number; run: () => void };
  const eventos: Evento[] = [];
  equipo.reemplazos.forEach((r, i) => {
    const minuto = clamp(r.minuto);
    eventos.push({
      minuto,
      orden: i,
      run: () => {
        cerrar(r.sale, minuto, r.motivo || null);
        if (tramos.has(r.entra) && !abiertos.has(r.entra)) {
          abiertos.set(r.entra, minuto);
          motivo.set(r.entra, null);
        }
      },
    });
  });
  equipo.expulsiones.forEach((e, i) => {
    if (e.tipo !== "definitiva") return;
    const minuto = clamp(e.minuto);
    eventos.push({ minuto, orden: 1000 + i, run: () => cerrar(e.dorsal, minuto, "Expulsión definitiva") });
  });
  eventos.sort((a, b) => a.minuto - b.minuto || a.orden - b.orden);
  for (const ev of eventos) ev.run();
  for (const dorsal of [...abiertos.keys()]) {
    const inicio = abiertos.get(dorsal) ?? 0;
    tramos.get(dorsal)?.push([inicio, duracion]);
    abiertos.delete(dorsal);
  }

  return equipo.jugadores.map((j) => {
    const mios = (tramos.get(j.dorsal) ?? []).filter(([a, b]) => b >= a);
    const enCampo = mios.reduce((s, [a, b]) => s + (b - a), 0);
    const amarilla = equipo.expulsiones
      .filter((e) => e.dorsal === j.dorsal && e.tipo === "temporal")
      .reduce((s, e) => s + Math.min(MINUTOS_AMARILLA, duracion - clamp(e.minuto)), 0);
    const ultimo = mios[mios.length - 1];
    const primero = mios[0];
    const anot = equipo.anotaciones.filter((a) => a.dorsal === j.dorsal);
    const salio = ultimo && ultimo[1] < duracion ? ultimo[1] : null;
    return {
      dorsal: j.dorsal,
      nombre: j.nombre,
      titular: j.titular,
      categoria: j.categoria,
      minutos: Math.max(0, enCampo - amarilla),
      entro_min: primero ? primero[0] : null,
      salio_min: salio,
      tramos: mios,
      motivo_salida: salio !== null ? (motivo.get(j.dorsal) ?? null) : null,
      minutos_amarilla: amarilla,
      roja: equipo.expulsiones.some((e) => e.dorsal === j.dorsal && e.tipo === "definitiva"),
      puntos: anot.reduce((s, a) => s + puntosDeAnotacion(a.tipo), 0),
      ensayos: anot.filter((a) => esEnsayo(a.tipo)).length,
    };
  });
}

/** Índice del equipo del acta que corresponde al club (por nombre), o 0 si no se reconoce. */
export function equipoDelClub(equipos: ActaEquipo[], clubName: string): number {
  const palabras = normalizeName(clubName).split(" ").filter((p) => p.length > 2);
  let mejor = 0;
  let mejorPuntos = 0;
  equipos.forEach((e, i) => {
    const nombre = ` ${normalizeName(e.nombre)} `;
    const aciertos = palabras.filter((p) => nombre.includes(` ${p} `)).length;
    if (aciertos > mejorPuntos) {
      mejor = i;
      mejorPuntos = aciertos;
    }
  });
  return mejor;
}
