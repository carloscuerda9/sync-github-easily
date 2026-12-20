import { useEffect, useMemo, useState } from "react";
import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from "recharts";
import { supabase } from "@/integrations/supabase/client";
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from "@/components/ui/chart";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { toast } from "sonner";

export interface CargaJugador {
  nombre_normalizado: string;
  nombre: string;
  convocatorias: number;
  partidos: number;
  titularidades: number;
  minutos_total: number;
  minutos_28d: number;
  puntos: number;
  salidas_lesion: number;
}

interface PartidoJugador {
  etiqueta: string;
  minutos: number;
}

const totalConfig = { minutos_total: { label: "Minutos", color: "var(--primary)" } } satisfies ChartConfig;
const recienteConfig = { minutos_28d: { label: "Minutos (28 días)", color: "var(--accent)" } } satisfies ChartConfig;
const partidoConfig = { minutos: { label: "Minutos", color: "var(--primary)" } } satisfies ChartConfig;

function fechaCorta(iso: string) {
  const [, m, d] = iso.split("-");
  return `${d ?? ""}/${m ?? ""}`;
}

function BarrasJugadores({
  data,
  dataKey,
  config,
}: {
  data: CargaJugador[];
  dataKey: "minutos_total" | "minutos_28d";
  config: ChartConfig;
}) {
  return (
    <ChartContainer config={config} className="aspect-auto w-full" style={{ height: Math.max(160, data.length * 26 + 40) }}>
      <BarChart data={data} layout="vertical" margin={{ left: 8, right: 16 }}>
        <CartesianGrid horizontal={false} />
        <XAxis type="number" allowDecimals={false} />
        <YAxis
          type="category"
          dataKey="nombre"
          width={130}
          interval={0}
          tickLine={false}
          tick={{ fontSize: 10 }}
          tickFormatter={(v: string) => (v.length > 20 ? `${v.slice(0, 19)}…` : v)}
        />
        <ChartTooltip content={<ChartTooltipContent />} />
        <Bar dataKey={dataKey} fill={`var(--color-${dataKey})`} radius={4} />
      </BarChart>
    </ChartContainer>
  );
}

export function ActaCharts({ clubId, carga }: { clubId: string; carga: CargaJugador[] }) {
  const [jugador, setJugador] = useState<string>("");
  const [partidos, setPartidos] = useState<PartidoJugador[]>([]);

  const reciente = useMemo(
    () => carga.filter((c) => c.minutos_28d > 0).sort((a, b) => b.minutos_28d - a.minutos_28d),
    [carga],
  );

  useEffect(() => {
    if (!jugador) {
      setPartidos([]);
      return;
    }
    let cancelado = false;
    (async () => {
      const { data, error } = await supabase
        .from("acta_players")
        .select("minutos_jugados, matches(fecha, rival)")
        .eq("club_id", clubId)
        .eq("nombre_normalizado", jugador)
        .limit(200);
      if (cancelado) return;
      if (error) {
        toast.error("No se han podido cargar los partidos del jugador");
        return;
      }
      const filas = (data ?? [])
        .map((r) => ({ fecha: r.matches?.fecha ?? "", rival: r.matches?.rival ?? "", minutos: r.minutos_jugados }))
        .sort((a, b) => a.fecha.localeCompare(b.fecha));
      setPartidos(filas.map((f) => ({ etiqueta: `${fechaCorta(f.fecha)} ${f.rival}`.trim(), minutos: f.minutos })));
    })();
    return () => {
      cancelado = true;
    };
  }, [jugador, clubId]);

  if (carga.length === 0) {
    return (
      <p className="rounded-xl border border-dashed border-border p-8 text-center text-sm text-muted-foreground">
        Sube la primera acta para ver los gráficos.
      </p>
    );
  }

  return (
    <div className="space-y-6">
      <section className="rounded-xl border border-border bg-card p-4">
        <h2 className="font-semibold">Minutos jugados por jugador</h2>
        <p className="mb-3 text-xs text-muted-foreground">Total acumulado en todas las actas subidas.</p>
        <BarrasJugadores data={carga} dataKey="minutos_total" config={totalConfig} />
      </section>

      <section className="rounded-xl border border-border bg-card p-4">
        <h2 className="font-semibold">Carga reciente</h2>
        <p className="mb-3 text-xs text-muted-foreground">Minutos de partido en los últimos 28 días.</p>
        {reciente.length === 0 ? (
          <p className="py-6 text-center text-sm text-muted-foreground">No hay partidos en los últimos 28 días.</p>
        ) : (
          <BarrasJugadores data={reciente} dataKey="minutos_28d" config={recienteConfig} />
        )}
      </section>

      <section className="rounded-xl border border-border bg-card p-4">
        <h2 className="font-semibold">Minutos partido a partido</h2>
        <div className="my-3 max-w-sm">
          <Select value={jugador} onValueChange={setJugador}>
            <SelectTrigger aria-label="Jugador">
              <SelectValue placeholder="Elige un jugador" />
            </SelectTrigger>
            <SelectContent>
              {[...carga]
                .sort((a, b) => a.nombre.localeCompare(b.nombre))
                .map((c) => (
                  <SelectItem key={c.nombre_normalizado} value={c.nombre_normalizado}>
                    {c.nombre}
                  </SelectItem>
                ))}
            </SelectContent>
          </Select>
        </div>
        {jugador && partidos.length > 0 && (
          <ChartContainer config={partidoConfig} className="aspect-auto h-56 w-full">
            <BarChart data={partidos} margin={{ left: -16, right: 8 }}>
              <CartesianGrid vertical={false} />
              <XAxis dataKey="etiqueta" tickLine={false} tick={{ fontSize: 10 }} />
              <YAxis allowDecimals={false} domain={[0, 80]} />
              <ChartTooltip content={<ChartTooltipContent />} />
              <Bar dataKey="minutos" fill="var(--color-minutos)" radius={4} />
            </BarChart>
          </ChartContainer>
        )}
      </section>

      <section className="rounded-xl border border-border bg-card p-4">
        <h2 className="mb-3 font-semibold">Resumen por jugador</h2>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[560px] text-sm">
            <thead>
              <tr className="border-b border-border text-left text-xs text-muted-foreground">
                <th className="py-2 pr-2 font-medium">Jugador</th>
                <th className="px-2 py-2 text-right font-medium">Partidos</th>
                <th className="px-2 py-2 text-right font-medium">Titular</th>
                <th className="px-2 py-2 text-right font-medium">Minutos</th>
                <th className="px-2 py-2 text-right font-medium">Media</th>
                <th className="px-2 py-2 text-right font-medium">28 días</th>
                <th className="px-2 py-2 text-right font-medium">Puntos</th>
                <th className="py-2 pl-2 text-right font-medium">Salió lesionado</th>
              </tr>
            </thead>
            <tbody>
              {carga.map((c) => (
                <tr key={c.nombre_normalizado} className="border-b border-border/60 last:border-0">
                  <td className="py-2 pr-2">{c.nombre}</td>
                  <td className="px-2 py-2 text-right tabular-nums">{c.partidos}</td>
                  <td className="px-2 py-2 text-right tabular-nums">{c.titularidades}</td>
                  <td className="px-2 py-2 text-right font-medium tabular-nums">{c.minutos_total}</td>
                  <td className="px-2 py-2 text-right tabular-nums">
                    {c.partidos > 0 ? Math.round(c.minutos_total / c.partidos) : 0}
                  </td>
                  <td className="px-2 py-2 text-right tabular-nums">{c.minutos_28d}</td>
                  <td className="px-2 py-2 text-right tabular-nums">{c.puntos}</td>
                  <td className="py-2 pl-2 text-right tabular-nums">{c.salidas_lesion}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
