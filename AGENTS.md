# Architecture rules

- Resolve full-platform owner access through the protected `platform_owners` membership table and `is_owner` RPC in both UI and server checks, never email comparisons, so shared administration stays consistent with RLS.

- Keep password recovery in public `/recuperar-password` and `/reset-password` routes using Cloud Auth; validate a recovery session before offering password updates, so signed-in password changes cannot be confused with recovery.
- Keep password confirmation validation in a browser-safe helper with focused tests, so recovery rules can be checked without sending email.- Match reports (actas) are read from PDF by an AI call in `src/lib/acta-extract.server.ts` that returns raw events only; minutes and points are computed by the pure, tested helpers in `src/lib/acta.ts`, so the numbers never depend on the model's arithmetic.
- Acta line-ups live in `acta_players` keyed by raw/normalized name with a nullable `player_id`, owner-only; charts read the `acta_player_load` view, so linking names to accounts later needs no data rewrite.
