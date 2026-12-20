import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { ActaExtraida } from "./acta";
import { extraerActa } from "./acta-extract.server";

const input = z.object({
  // PDF en base64 (empieza por "%PDF"), máximo ~6 MB de archivo.
  fileBase64: z.string().min(100).max(8_500_000).regex(/^JVBERi[A-Za-z0-9+/]+=*$/),
  filename: z.string().trim().min(1).max(200),
});

type Resultado = { ok: true; acta: ActaExtraida } | { ok: false; error: string };

/** Lee un acta de partido en PDF. Solo la cuenta propietaria. */
export const leerActa = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => input.parse(d))
  .handler(async ({ data, context }): Promise<Resultado> => {
    const { data: owner, error } = await context.supabase.rpc("is_owner", { _user_id: context.userId });
    if (error || !owner) throw new Error("No autorizado");

    try {
      const acta = await extraerActa(data.fileBase64, data.filename);
      if (!acta) return { ok: false, error: "No se ha podido leer el acta. Comprueba que el PDF es un acta de partido." };
      return { ok: true, acta };
    } catch (e) {
      console.error("leerActa failed", e instanceof Error ? e.message : e);
      return { ok: false, error: "No se ha podido leer el acta ahora mismo. Inténtalo de nuevo en unos minutos." };
    }
  });
