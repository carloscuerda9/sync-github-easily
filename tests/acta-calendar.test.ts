import { describe, expect, it } from "vitest";
import { historialHastaFecha } from "../src/lib/acta-calendar";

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