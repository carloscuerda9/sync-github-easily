CREATE FUNCTION public.acta_load_at_date(p_club_id uuid, p_fecha date, p_match_id uuid)
RETURNS TABLE(nombre_normalizado text, nombre text, convocatorias integer, partidos integer, titularidades integer, minutos_total integer, minutos_28d integer, puntos integer, salidas_lesion integer, minutos_partido integer)
LANGUAGE sql STABLE SECURITY INVOKER SET search_path = public AS $$
 SELECT ap.nombre_normalizado, max(ap.nombre_raw), count(*)::int,
 (count(*) FILTER (WHERE ap.minutos_jugados > 0))::int,
 (count(*) FILTER (WHERE ap.titular))::int,
 coalesce(sum(ap.minutos_jugados),0)::int,
 coalesce(sum(ap.minutos_jugados) FILTER (WHERE m.fecha >= p_fecha - 27),0)::int,
 coalesce(sum(ap.puntos),0)::int,
 (count(*) FILTER (WHERE ap.motivo_salida ILIKE '%lesi%'))::int,
 coalesce(sum(ap.minutos_jugados) FILTER (WHERE ap.match_id = p_match_id),0)::int
 FROM public.acta_players ap JOIN public.matches m ON m.id = ap.match_id
 WHERE ap.club_id = p_club_id AND m.fecha <= p_fecha
 GROUP BY ap.nombre_normalizado
 ORDER BY sum(ap.minutos_jugados) DESC, ap.nombre_normalizado;
$$;
REVOKE ALL ON FUNCTION public.acta_load_at_date(uuid,date,uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.acta_load_at_date(uuid,date,uuid) TO authenticated;