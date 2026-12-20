import { describe, expect, it } from "vitest";
import { clubInicialActas, historialHastaFecha, porcentajeMinutos } from "../src/lib/acta-calendar";

describe("club inicial de las actas compartidas", () => {
  it("muestra el club con actas en vez del primer club vacío", () => {
    expect(clubInicialActas([{ id: "vacio" }, { id: "liceo" }], "liceo")).toBe("liceo");
  });
  it("permite empezar cuando aún no hay actas", () => {
    expect(clubInicialActas([{ id: "liceo" }], null)).toBe("liceo");
    expect(clubInicialActas([], null)).toBe("");
  });
});

describe("porcentaje sobre todos los partidos del equipo", () => {
  it("40 de 80 minutos son el 50 %", () => {
    expect(porcentajeMinutos(40, 1)).toBe(50);
  });
  it("cuenta los partidos sin convocatoria en el acumulado", () => {
    expect(porcentajeMinutos(80, 2)).toBe(50);
    expect(porcentajeMinutos(49, 2)).toBe(30.6);
  });
  it("sin partidos o sin minutos devuelve cero", () => {
    expect(porcentajeMinutos(0, 2)).toBe(0);
    expect(porcentajeMinutos(0, 0)).toBe(0);
  });
});

describe("cargas hasta la fecha del acta", () => {
  it("incluye el partido elegido y excluye los posteriores", () => {
    expect(historialHastaFecha([
      { fecha: "2026-12-26", rival: "Posterior", minutos: 80 },
      { fecha: "2026-12-19", rival: "Elegido", minutos: 49 },
      { fecha: "2026-12-12", rival: "Anterior", minutos: 31 },
    ], "2026-12-19")).toEqual([
      { fecha: "2026-12-12", rival: "Anterior", minutos: 31, acumulados: 31 },
      { fecha: "2026-12-19", rival: "Elegido", minutos: 49, acumulados: 80 },
    ]);
  });
  it("incluye todos los partidos de la misma fecha sin añadir minutos por no jugar", () => {
    expect(historialHastaFecha([
      { fecha: "2026-12-19", rival: "Uno", minutos: 20 },
      { fecha: "2026-12-19", rival: "Dos", minutos: 0 },
    ], "2026-12-19").map((f) => f.acumulados)).toEqual([20, 20]);
    expect(historialHastaFecha([], "2026-12-19")).toEqual([]);
  });
});