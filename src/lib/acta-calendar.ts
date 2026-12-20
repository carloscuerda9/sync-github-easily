export function porcentajeMinutos(minutos: number, partidosEquipo: number) {
  return partidosEquipo > 0 ? Math.round((minutos / (80 * partidosEquipo)) * 1000) / 10 : 0;
}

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