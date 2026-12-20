CREATE TABLE public.acta_players (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  match_id uuid NOT NULL REFERENCES public.matches(id) ON DELETE CASCADE,
  club_id uuid NOT NULL REFERENCES public.clubs(id) ON DELETE CASCADE,
  player_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  dorsal smallint NOT NULL CHECK (dorsal BETWEEN 0 AND 99),
  nombre_raw text NOT NULL,
  nombre_normalizado text NOT NULL,
  titular boolean NOT NULL DEFAULT false,
  categoria text,
  minutos_jugados integer NOT NULL DEFAULT 0 CHECK (minutos_jugados BETWEEN 0 AND 200),
  entro_min smallint,
  salio_min smallint,
  tramos jsonb NOT NULL DEFAULT '[]'::jsonb,
  motivo_salida text,
  minutos_amarilla smallint NOT NULL DEFAULT 0,
  roja boolean NOT NULL DEFAULT false,
  puntos integer NOT NULL DEFAULT 0,
  ensayos integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (match_id, dorsal)
);

CREATE INDEX acta_players_club_nombre_idx ON public.acta_players (club_id, nombre_normalizado);
CREATE INDEX acta_players_player_id_idx ON public.acta_players (player_id);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.acta_players TO authenticated;
GRANT ALL ON public.acta_players TO service_role;

ALTER TABLE public.acta_players ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Owner full access acta_players" ON public.acta_players
  FOR ALL TO authenticated
  USING ((select public.is_owner((select auth.uid()))))
  WITH CHECK ((select public.is_owner((select auth.uid()))));

CREATE VIEW public.acta_player_load WITH (security_invoker = true) AS
SELECT
  ap.club_id,
  ap.nombre_normalizado,
  max(ap.nombre_raw) AS nombre,
  count(*)::int AS convocatorias,
  (count(*) FILTER (WHERE ap.minutos_jugados > 0))::int AS partidos,
  (count(*) FILTER (WHERE ap.titular))::int AS titularidades,
  coalesce(sum(ap.minutos_jugados), 0)::int AS minutos_total,
  coalesce(sum(ap.minutos_jugados) FILTER (WHERE m.fecha >= current_date - 27), 0)::int AS minutos_28d,
  (count(*) FILTER (WHERE m.fecha >= current_date - 27 AND ap.minutos_jugados > 0))::int AS partidos_28d,
  coalesce(sum(ap.puntos), 0)::int AS puntos,
  coalesce(sum(ap.ensayos), 0)::int AS ensayos,
  (count(*) FILTER (WHERE ap.motivo_salida ILIKE '%lesi%'))::int AS salidas_lesion,
  max(m.fecha) AS ultimo_partido
FROM public.acta_players ap
JOIN public.matches m ON m.id = ap.match_id
GROUP BY ap.club_id, ap.nombre_normalizado;

GRANT SELECT ON public.acta_player_load TO authenticated;
GRANT SELECT ON public.acta_player_load TO service_role;