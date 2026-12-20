import { describe, expect, it } from "vitest";
import { calcularLineas, equipoDelClub, normalizeName, puntosDeAnotacion, type ActaEquipo } from "../src/lib/acta";

const jugadores = (n: number) =>
  Array.from({ length: n }, (_, i) => ({ dorsal: i + 1, nombre: `J${i + 1}`, titular: i < 15, categoria: null }));

const equipo = (over: Partial<ActaEquipo>): ActaEquipo => ({
  nombre: "Equipo",
  puntos: null,
  jugadores: jugadores(23),
  reemplazos: [],
  anotaciones: [],
  expulsiones: [],
  ...over,
});

const de = (lineas: ReturnType<typeof calcularLineas>, dorsal: number) => {
  const l = lineas.find((x) => x.dorsal === dorsal);
  if (!l) throw new Error("dorsal no encontrado");
  return l;
};

describe("minutos jugados a partir del acta", () => {
  it("un titular sin cambios juega los 80 minutos y un suplente sin entrar juega 0", () => {
    const l = calcularLineas(equipo({}));
    expect(de(l, 1).minutos).toBe(80);
    expect(de(l, 16).minutos).toBe(0);
    expect(de(l, 16).entro_min).toBeNull();
  });

  it("un reemplazo en el minuto 49 reparte 49 y 31 minutos", () => {
    const l = calcularLineas(equipo({ reemplazos: [{ sale: 2, entra: 17, minuto: 49, motivo: "Reemplazo Táctico" }] }));
    expect(de(l, 2).minutos).toBe(49);
    expect(de(l, 2).salio_min).toBe(49);
    expect(de(l, 2).motivo_salida).toBe("Reemplazo Táctico");
    expect(de(l, 17).minutos).toBe(31);
    expect(de(l, 17).entro_min).toBe(49);
  });

  it("un cambio por sangre con vuelta suma todos los tramos", () => {
    const l = calcularLineas(
      equipo({
        reemplazos: [
          { sale: 12, entra: 23, minuto: 33, motivo: "Reemplazo por Sangre" },
          { sale: 23, entra: 12, minuto: 37, motivo: "Reemplazo por Lesión" },
          { sale: 13, entra: 23, minuto: 62, motivo: "Reemplazo Táctico" },
        ],
      }),
    );
    expect(de(l, 12).minutos).toBe(76);
    expect(de(l, 12).salio_min).toBeNull();
    expect(de(l, 23).minutos).toBe(22);
    expect(de(l, 13).minutos).toBe(62);
  });

  it("una expulsión temporal resta 10 minutos y una definitiva termina el partido", () => {
    const l = calcularLineas(
      equipo({
        expulsiones: [
          { dorsal: 4, minuto: 20, tipo: "temporal" },
          { dorsal: 5, minuto: 60, tipo: "definitiva" },
        ],
      }),
    );
    expect(de(l, 4).minutos).toBe(70);
    expect(de(l, 5).minutos).toBe(60);
    expect(de(l, 5).roja).toBe(true);
  });
});

describe("puntos y nombres", () => {
  it("valora cada anotación: ensayo 5, conversión 2, castigo 3, drop 3", () => {
    expect(puntosDeAnotacion("Ensayo")).toBe(5);
    expect(puntosDeAnotacion("Conversion de ensayo")).toBe(2);
    expect(puntosDeAnotacion("Puntapie de Castigo a palos")).toBe(3);
    expect(puntosDeAnotacion("Drop")).toBe(3);
  });

  it("normaliza nombres con tildes y signos", () => {
    expect(normalizeName("Muñoz-Rojas,  Gonzalo")).toBe("MUNOZ ROJAS GONZALO");
  });

  it("reconoce el equipo del club por su nombre", () => {
    const equipos = [equipo({ nombre: "COMPLUTENSE CISNEROS" }), equipo({ nombre: "INVERSUS LICEO FRANCES" })];
    expect(equipoDelClub(equipos, "Liceo Frances")).toBe(1);
  });
});
