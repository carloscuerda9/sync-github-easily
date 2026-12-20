/** Prefer a club with existing actas over the first alphabetically sorted club. */
export function clubInicialActas(clubs: { id: string }[], clubConActa: string | null) {
  return clubs.find((club) => club.id === clubConActa)?.id ?? clubs[0]?.id ?? "";
}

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