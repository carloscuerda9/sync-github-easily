export function historialHastaFecha(
  filas: { fecha: string; rival: string; minutos: number }[],
  fecha: string,
) {
  let acumulados = 0;
  return filas.filter((f) => f.fecha <= fecha).sort((a, b) => a.fecha.localeCompare(b.fecha)).map((f) => {
    acumulados += f.minutos;
    return { ...f, acumulados };
  });
}