import { useEffect, useMemo, useState } from "react";
import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from "recharts";
import { supabase } from "@/integrations/supabase/client";
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from "@/components/ui/chart";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { toast } from "sonner";
import { format, parseISO } from "date-fns";
import { es } from "date-fns/locale";
import { Calendar } from "@/components/ui/calendar";
import { Button } from "@/components/ui/button";
import { historialHastaFecha } from "@/lib/acta-calendar";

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
  acumulados: number;
}

const totalConfig = { minutos_total: { label: "Minutos", color: "var(--primary)" } } satisfies ChartConfig;
const recienteConfig = { minutos_28d: { label: "Minutos (28 días)", color: "var(--accent)" } } satisfies ChartConfig;
const partidoConfig = {
  minutos: { label: "Minutos del partido", color: "var(--primary)" },
  acumulados: { label: "Acumulados", color: "var(--accent)" },
} satisfies ChartConfig;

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

export function ActaCharts({ clubId, matches }: { clubId: string; matches: { id: string; fecha: string; rival: string }[] }) {
  const [jugador, setJugador] = useState<string>("");
  const [partidos, setPartidos] = useState<PartidoJugador[]>([]);
  const [seleccion, setSeleccion] = useState(matches[0]?.id ?? "");
  const elegido = matches.find((m) => m.id === seleccion) ?? matches[0];
  const [carga, setCarga] = useState<(CargaJugador & { minutos_partido: number })[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorCarga, setErrorCarga] = useState(false);
  const [intento, setIntento] = useState(0);
  const [mes, setMes] = useState(() => elegido ? parseISO(elegido.fecha) : new Date());

  useEffect(() => {
    let cancelado = false;
    setLoading(true);
    setErrorCarga(false);
    setCarga([]);
    if (!elegido) { setLoading(false); return; }
    const partido = elegido;
    (async () => {
      const todas: (CargaJugador & { minutos_partido: number })[] = [];
      for (let offset = 0; ; ) {
        const { data, error } = await supabase.rpc("acta_load_at_date", {
          p_club_id: clubId, p_fecha: partido.fecha, p_match_id: partido.id,
        }).range(offset, offset + 499);
        if (cancelado) return;
        if (error) { setErrorCarga(true); setLoading(false); return; }
        if (!data?.length) break;
        todas.push(...data);
        offset += data.length;
      }
      if (!cancelado) { setCarga(todas); setLoading(false); }
    })();
    return () => { cancelado = true; };
  }, [clubId, elegido?.id, elegido?.fecha, intento]);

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
    setPartidos([]);
    (async () => {
      const filas: { fecha: string; rival: string; minutos: number }[] = [];
      for (let offset = 0; ; ) {
        const { data, error } = await supabase
        .from("acta_players")
        .select("id,minutos_jugados, matches!inner(fecha, rival)")
        .eq("club_id", clubId)
        .eq("nombre_normalizado", jugador)
        .lte("matches.fecha", elegido?.fecha ?? "0001-01-01")
        .order("id")
        .range(offset, offset + 499);
      if (cancelado) return;
      if (error) {
        toast.error("No se han podido cargar los partidos del jugador");
        return;
      }
        if (!data?.length) break;
        filas.push(...data.map((r) => ({ fecha: r.matches?.fecha ?? "", rival: r.matches?.rival ?? "", minutos: r.minutos_jugados })));
        offset += data.length;
      }
      setPartidos(historialHastaFecha(filas, elegido?.fecha ?? "").map((f) => ({ etiqueta: `${fechaCorta(f.fecha)} ${f.rival}`.trim(), minutos: f.minutos, acumulados: f.acumulados })));
    })();
    return () => {
      cancelado = true;
    };
  }, [jugador, clubId, elegido?.fecha]);

  if (matches.length === 0) {
    return (
      <p className="rounded-xl border border-dashed border-border p-8 text-center text-sm text-muted-foreground">
        Sube la primera acta para ver los gráficos.
      </p>
    );
  }

  return (
    <div className="space-y-6">
      <section className="rounded-xl border border-border bg-card p-4">
        <h2 className="font-semibold">Calendario de partidos</h2>
        <p className="text-xs text-muted-foreground">Selecciona una fecha con acta. Los acumulados incluyen esa fecha, nunca los partidos posteriores.</p>
        <div className="mt-4 grid gap-4 md:grid-cols-[auto_minmax(0,1fr)]">
          <Calendar mode="single" selected={elegido ? parseISO(elegido.fecha) : undefined}
            month={mes} onMonthChange={setMes}
            onSelect={(fecha) => {
              const partido = matches.find((m) => m.fecha === (fecha ? format(fecha, "yyyy-MM-dd") : ""));
              if (partido) { setSeleccion(partido.id); setJugador(""); }
            }}
            disabled={(fecha) => !matches.some((m) => m.fecha === format(fecha, "yyyy-MM-dd"))}
            modifiers={{ partido: matches.map((m) => parseISO(m.fecha)) }}
            modifiersClassNames={{ partido: "font-bold underline decoration-primary" }}
            className="pointer-events-auto mx-auto rounded-lg border border-border" />
          <div className="min-w-0 space-y-3">
            <Select value={elegido?.id ?? ""} onValueChange={(id) => {
              setSeleccion(id); setJugador("");
              const m = matches.find((partido) => partido.id === id);
              if (m) setMes(parseISO(m.fecha));
            }}>
              <SelectTrigger aria-label="Partido del calendario"><SelectValue placeholder="Elige un partido" /></SelectTrigger>
              <SelectContent>{matches.map((m) => <SelectItem key={m.id} value={m.id}>{format(parseISO(m.fecha), "dd/MM/yyyy")} · {m.rival}</SelectItem>)}</SelectContent>
            </Select>
            {elegido && <p className="text-sm">Partido seleccionado: <strong>{elegido.rival}</strong> · {format(parseISO(elegido.fecha), "d 'de' MMMM 'de' yyyy", { locale: es })}</p>}
            <p className="text-xs text-muted-foreground">Carga = minutos de competición registrados en las actas. No incluye entrenamientos ni mide intensidad física. Si hay varios partidos el mismo día, elige uno en la lista; el acumulado incluye todos los de ese día.</p>
          </div>
        </div>
      </section>
      {loading ? <p role="status">Calculando cargas del partido…</p> : errorCarga ? <div role="alert"><p>No se han podido cargar las cargas.</p><Button variant="outline" onClick={() => setIntento((i) => i + 1)}>Reintentar</Button></div> : <>
      <section className="rounded-xl border border-border bg-card p-4">
        <h2 className="font-semibold">Carga del partido seleccionado</h2>
        <p className="mb-3 text-xs text-muted-foreground">Minutos jugados contra {elegido?.rival}, solo en este partido.</p>
        <BarrasJugadores data={carga.filter((c) => c.convocatorias > 0 && c.minutos_partido > 0).map((c) => ({ ...c, minutos_total: c.minutos_partido })).sort((a, b) => b.minutos_total - a.minutos_total)} dataKey="minutos_total" config={totalConfig} />
      </section>
      <section className="rounded-xl border border-border bg-card p-4">
        <h2 className="font-semibold">Carga acumulada hasta la fecha seleccionada</h2>
        <p className="mb-3 text-xs text-muted-foreground">Total de minutos en las actas hasta {elegido?.fecha}, inclusive.</p>
        <BarrasJugadores data={carga} dataKey="minutos_total" config={totalConfig} />
      </section>

      <section className="rounded-xl border border-border bg-card p-4">
        <h2 className="font-semibold">Carga reciente</h2>
        <p className="mb-3 text-xs text-muted-foreground">Minutos en los 28 días que terminan en {elegido?.fecha}, inclusive.</p>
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
              <YAxis allowDecimals={false} />
              <ChartTooltip content={<ChartTooltipContent />} />
              <Bar dataKey="minutos" fill="var(--color-minutos)" radius={4} />
              <Bar dataKey="acumulados" fill="var(--color-acumulados)" radius={4} />
            </BarChart>
          </ChartContainer>
        )}
      </section>

      <section className="rounded-xl border border-border bg-card p-4">
        <h2 className="mb-3 font-semibold">Resumen por jugador hasta {elegido?.fecha}</h2>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[560px] text-sm">
            <thead>
              <tr className="border-b border-border text-left text-xs text-muted-foreground">
                <th className="py-2 pr-2 font-medium">Jugador</th>
                <th className="px-2 py-2 text-right font-medium">Partidos</th>
                <th className="px-2 py-2 text-right font-medium">Titular</th>
                <th className="px-2 py-2 text-right font-medium">Minutos</th>
                <th className="px-2 py-2 text-right font-medium">Este partido</th>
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
                  <td className="px-2 py-2 text-right tabular-nums">{c.minutos_partido}</td>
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
      </>}
    </div>
  );
}
