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
import { historialHastaFecha, porcentajeMinutos } from "@/lib/acta-calendar";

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
  porcentual = false,
}: {
  data: CargaJugador[];
  dataKey: "minutos_total" | "minutos_28d";
  config: ChartConfig;
  porcentual?: boolean;
}) {
  return (
    <ChartContainer config={porcentual ? { [dataKey]: { label: "Porcentaje", color: config[dataKey]?.color ?? "var(--primary)" } } : config} className="aspect-auto w-full" style={{ height: Math.max(160, data.length * 26 + 40) }}>
      <BarChart data={data} layout="vertical" margin={{ left: 8, right: 16 }}>
        <CartesianGrid horizontal={false} />
        <XAxis type="number" allowDecimals={false} domain={porcentual ? [0, 100] : [0, "auto"]} tickFormatter={(v: number) => porcentual ? `${v}%` : `${v}`} />
        <YAxis
          type="category"
          dataKey="nombre"
          width={130}
          interval={0}
          tickLine={false}
          tick={{ fontSize: 10 }}
          tickFormatter={(v: string) => (v.length > 20 ? `${v.slice(0, 19)}…` : v)}
        />
        <ChartTooltip content={<ChartTooltipContent formatter={(value) => `${value}${porcentual ? " %" : " min"}`} />} />
        <Bar dataKey={dataKey} fill={`var(--color-${dataKey})`} radius={4} />
      </BarChart>
    </ChartContainer>
  );
}

export function ActaCharts({ clubId, matches }: { clubId: string; matches: { id: string; fecha: string; rival: string }[] }) {
  const [jugador, setJugador] = useState<string>("");
  const [porcentual, setPorcentual] = useState(false);
  const [partidos, setPartidos] = useState<PartidoJugador[]>([]);
  const [seleccion, setSeleccion] = useState(matches[0]?.id ?? "");
  const elegido = matches.find((m) => m.id === seleccion) ?? matches[0];
  const [carga, setCarga] = useState<(CargaJugador & { minutos_partido: number })[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorCarga, setErrorCarga] = useState(false);
  const [intento, setIntento] = useState(0);
  const [mes, setMes] = useState(() => elegido ? parseISO(elegido.fecha) : new Date());
  const hastaFecha = matches.filter((m) => m.fecha <= (elegido?.fecha ?? ""));
  const inicio28 = elegido ? format(new Date(parseISO(elegido.fecha).getTime() - 27 * 86400000), "yyyy-MM-dd") : "";
  const numero28 = hastaFecha.filter((m) => m.fecha >= inicio28).length;
  const valor = (minutos: number, numero: number) => porcentual ? porcentajeMinutos(minutos, numero) : minutos;
  const texto = (minutos: number, numero: number) => `${valor(minutos, numero)}${porcentual ? " %" : ""}`;
  const datosCarga = carga.map((c) => ({ ...c, minutos_total: valor(c.minutos_total, hastaFecha.length), minutos_28d: valor(c.minutos_28d, numero28) }));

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
    () => datosCarga.filter((c) => c.minutos_28d > 0).sort((a, b) => b.minutos_28d - a.minutos_28d),
    [carga, porcentual, numero28],
  );

  useEffect(() => {
    if (!jugador) {
      setPartidos([]);
      return;
    }
    let cancelado = false;
    setPartidos([]);
    (async () => {
      const filas: { matchId: string; fecha: string; rival: string; minutos: number }[] = [];
      for (let offset = 0; ; ) {
        const { data, error } = await supabase
        .from("acta_players")
        .select("id,match_id,minutos_jugados, matches!inner(fecha, rival)")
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
        filas.push(...data.map((r) => ({ matchId: r.match_id, fecha: r.matches?.fecha ?? "", rival: r.matches?.rival ?? "", minutos: r.minutos_jugados })));
        offset += data.length;
      }
      const equipo = matches.map((m) => ({ fecha: m.fecha, rival: m.rival, minutos: filas.filter((f) => f.matchId === m.id).reduce((s, f) => s + f.minutos, 0) }));
      setPartidos(historialHastaFecha(equipo, elegido?.fecha ?? "").map((f, i) => ({ etiqueta: `${fechaCorta(f.fecha)} ${f.rival}`.trim(), minutos: porcentual ? porcentajeMinutos(f.minutos, 1) : f.minutos, acumulados: porcentual ? porcentajeMinutos(f.acumulados, i + 1) : f.acumulados })));
    })();
    return () => {
      cancelado = true;
    };
  }, [jugador, clubId, elegido?.fecha, porcentual, matches]);

  if (matches.length === 0) {
    return (
      <p className="rounded-xl border border-dashed border-border p-8 text-center text-sm text-muted-foreground">
        Sube la primera acta para ver los gráficos.
      </p>
    );
  }

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-border bg-card p-4">
        <div className="flex flex-wrap gap-2" role="group" aria-label="Formato de cargas">
          <Button variant={!porcentual ? "default" : "outline"} aria-pressed={!porcentual} onClick={() => setPorcentual(false)}>Totales (minutos)</Button>
          <Button variant={porcentual ? "default" : "outline"} aria-pressed={porcentual} onClick={() => setPorcentual(true)}>Porcentajes (%)</Button>
        </div>
        <p className="mt-2 text-xs text-muted-foreground">{porcentual ? `100 % = 80 minutos por partido del equipo con acta. Acumulado: ${hastaFecha.length} partidos (${hastaFecha.length * 80} min); últimos 28 días: ${numero28} partidos (${numero28 * 80} min). Se cuentan también los partidos sin convocatoria.` : "Los gráficos y las columnas de carga muestran minutos jugados."}</p>
      </div>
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
        <p className="mb-3 text-xs text-muted-foreground">{porcentual ? "Porcentaje sobre 80 minutos" : "Minutos jugados"} contra {elegido?.rival}, solo en este partido.</p>
        <BarrasJugadores porcentual={porcentual} data={carga.filter((c) => c.convocatorias > 0 && c.minutos_partido > 0).map((c) => ({ ...c, minutos_total: valor(c.minutos_partido, 1) })).sort((a, b) => b.minutos_total - a.minutos_total)} dataKey="minutos_total" config={totalConfig} />
      </section>
      <section className="rounded-xl border border-border bg-card p-4">
        <h2 className="font-semibold">Carga acumulada hasta la fecha seleccionada</h2>
        <p className="mb-3 text-xs text-muted-foreground">{porcentual ? "Porcentaje de los minutos posibles del equipo" : "Total de minutos en las actas"} hasta {elegido?.fecha}, inclusive.</p>
        <BarrasJugadores porcentual={porcentual} data={datosCarga} dataKey="minutos_total" config={totalConfig} />
      </section>

      <section className="rounded-xl border border-border bg-card p-4">
        <h2 className="font-semibold">Carga reciente</h2>
        <p className="mb-3 text-xs text-muted-foreground">{porcentual ? "Porcentaje de los minutos posibles del equipo" : "Minutos"} en los 28 días que terminan en {elegido?.fecha}, inclusive.</p>
        {reciente.length === 0 ? (
          <p className="py-6 text-center text-sm text-muted-foreground">No hay partidos en los últimos 28 días.</p>
        ) : (
          <BarrasJugadores porcentual={porcentual} data={reciente} dataKey="minutos_28d" config={recienteConfig} />
        )}
      </section>

      <section className="rounded-xl border border-border bg-card p-4">
        <h2 className="font-semibold">{porcentual ? "Porcentajes partido a partido" : "Minutos partido a partido"}</h2>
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
              <YAxis allowDecimals={false} domain={porcentual ? [0, 100] : [0, "auto"]} tickFormatter={(v: number) => porcentual ? `${v}%` : `${v}`} />
              <ChartTooltip content={<ChartTooltipContent formatter={(value) => `${value}${porcentual ? " %" : " min"}`} />} />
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
                <th className="px-2 py-2 text-right font-medium">{porcentual ? "Acumulado (%)" : "Minutos"}</th>
                <th className="px-2 py-2 text-right font-medium">Este partido</th>
                <th className="px-2 py-2 text-right font-medium">Media (min)</th>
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
                  <td className="px-2 py-2 text-right font-medium tabular-nums">{texto(c.minutos_total, hastaFecha.length)}</td>
                  <td className="px-2 py-2 text-right tabular-nums">{texto(c.minutos_partido, 1)}</td>
                  <td className="px-2 py-2 text-right tabular-nums">
                    {c.partidos > 0 ? Math.round(c.minutos_total / c.partidos) : 0}
                  </td>
                  <td className="px-2 py-2 text-right tabular-nums">{texto(c.minutos_28d, numero28)}</td>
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
