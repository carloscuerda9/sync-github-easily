import { createFileRoute, Navigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { FileUp, Loader2, Trash2, ChevronDown } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth-context";
import { useIsOwner } from "@/lib/owner";
import { leerActa } from "@/lib/actas.functions";
import { clubInicialActas } from "@/lib/acta-calendar";
import {
  calcularLineas,
  equipoDelClub,
  normalizeName,
  DURACION_PARTIDO,
  type ActaExtraida,
  type LineaActa,
} from "@/lib/acta";
import { ActaCharts } from "@/components/ActaCharts";
import { ListSkeleton } from "@/components/ListSkeleton";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/admin/actas")({
  head: () => ({ meta: [
    { title: "Actas — We Fix You" },
    { name: "description", content: "Actas compartidas del club, calendario de partidos y cargas de los jugadores." },
    { property: "og:title", content: "Actas — We Fix You" },
    { property: "og:description", content: "Actas compartidas del club, calendario de partidos y cargas de los jugadores." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
    { name: "robots", content: "noindex" },
  ] }),
  component: AdminActas,
});

const MAX_BYTES = 6 * 1024 * 1024;

interface ClubRow { id: string; name: string }
interface MatchRow {
  id: string;
  fecha: string;
  rival: string;
  competicion: string | null;
  local_visitante: string | null;
  resultado_favor: number | null;
  resultado_contra: number | null;
  acta_ref: string | null;
}
interface JugadorGuardado {
  dorsal: number;
  nombre_raw: string;
  titular: boolean;
  minutos_jugados: number;
  motivo_salida: string | null;
}
interface Borrador {
  acta: ActaExtraida;
  equipo: number;
  fecha: string;
  competicion: string;
  lineas: LineaActa[];
}

function fechaLarga(iso: string) {
  const [y, m, d] = iso.split("-");
  return `${d ?? ""}/${m ?? ""}/${y ?? ""}`;
}

function archivoABase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("read"));
    reader.onload = () => {
      const url = String(reader.result);
      resolve(url.slice(url.indexOf(",") + 1));
    };
    reader.readAsDataURL(file);
  });
}

/** Un jugador por dorsal: el acta no debería repetirlos, pero la base de datos no lo admite. */
function lineasDe(acta: ActaExtraida, equipo: number): LineaActa[] {
  const e = acta.equipos[equipo];
  if (!e) return [];
  const vistos = new Set<number>();
  return calcularLineas(e).filter((l) => {
    if (vistos.has(l.dorsal) || l.dorsal < 0 || l.dorsal > 99) return false;
    vistos.add(l.dorsal);
    return true;
  });
}

function AdminActas() {
  const isOwner = useIsOwner();
  const { profile, loading: authLoading } = useAuth();
  const leer = useServerFn(leerActa);
  const fileRef = useRef<HTMLInputElement>(null);
  const cargaVersion = useRef(0);

  const [clubs, setClubs] = useState<ClubRow[]>([]);
  const [clubId, setClubId] = useState("");
  const [matches, setMatches] = useState<MatchRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [leyendo, setLeyendo] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const [borrador, setBorrador] = useState<Borrador | null>(null);
  const [abierto, setAbierto] = useState<string | null>(null);
  const [jugadores, setJugadores] = useState<JugadorGuardado[]>([]);
  const [aBorrar, setABorrar] = useState<MatchRow | null>(null);

  const club = useMemo(() => clubs.find((c) => c.id === clubId) ?? null, [clubs, clubId]);

  useEffect(() => {
    if (!isOwner) return;
    (async () => {
      const [{ data, error }, ultima] = await Promise.all([
        supabase.from("clubs").select("id,name").order("name"),
        supabase.from("matches").select("club_id,acta_players!inner(id)")
          .limit(1, { referencedTable: "acta_players" })
          .order("fecha", { ascending: false }).order("id").limit(1),
      ]);
      if (error || ultima.error) toast.error("No se han podido cargar los clubes con actas");
      const lista = (data ?? []) as ClubRow[];
      setClubs(lista);
      const inicial = clubInicialActas(lista, ultima.data?.[0]?.club_id ?? null);
      if (inicial) setClubId(inicial);
      else setLoading(false);
    })();
  }, [isOwner]);

  const cargar = useCallback(async () => {
    if (!clubId) return;
    const version = ++cargaVersion.current;
    setLoading(true);
    setMatches([]);
    const lista: MatchRow[] = [];
    for (let offset = 0; ; ) {
      const { data, error } = await supabase
        .from("matches")
        .select("id,fecha,rival,competicion,local_visitante,resultado_favor,resultado_contra,acta_ref,acta_players!inner(id)")
        .eq("club_id", clubId)
        .limit(1, { referencedTable: "acta_players" })
        .order("fecha", { ascending: false })
        .order("id")
        .range(offset, offset + 199);
      if (version !== cargaVersion.current) return;
      if (error) {
        setLoading(false);
        toast.error("No se han podido cargar las actas");
        return;
      }
      if (!data?.length) break;
      lista.push(...data.map(({ acta_players: _omit, ...rest }) => rest));
      offset += data.length;
    }
    setMatches(lista);
    setLoading(false);
  }, [clubId]);

  useEffect(() => {
    void cargar();
  }, [cargar]);

  if (authLoading) return <ListSkeleton rows={4} />;
  if (!isOwner) return <Navigate to="/admin/facturas" />;

  const onFile = async (file: File | undefined) => {
    if (!file) return;
    if (file.type !== "application/pdf" && !file.name.toLowerCase().endsWith(".pdf")) {
      toast.error("El acta tiene que ser un PDF");
      return;
    }
    if (file.size > MAX_BYTES) {
      toast.error("El PDF es demasiado grande (máximo 6 MB)");
      return;
    }
    setLeyendo(true);
    try {
      const fileBase64 = await archivoABase64(file);
      const res = await leer({ data: { fileBase64, filename: file.name.slice(0, 200) } });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      const equipo = equipoDelClub(res.acta.equipos, club?.name ?? "");
      setBorrador({
        acta: res.acta,
        equipo,
        fecha: res.acta.fecha ?? "",
        competicion: res.acta.competicion ?? "",
        lineas: lineasDe(res.acta, equipo),
      });
    } catch {
      toast.error("No se ha podido leer el acta. Inténtalo de nuevo.");
    } finally {
      setLeyendo(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  const guardar = async () => {
    if (!borrador || !clubId || !profile) return;
    const propio = borrador.acta.equipos[borrador.equipo];
    const rival = borrador.acta.equipos[borrador.equipo === 0 ? 1 : 0];
    if (!propio || !rival) return;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(borrador.fecha)) {
      toast.error("Indica la fecha del partido");
      return;
    }
    if (borrador.lineas.length === 0) {
      toast.error("El acta no tiene jugadores");
      return;
    }
    setGuardando(true);
    try {
      const codigo = borrador.acta.codigo?.trim() || null;
      const rivalNombre = rival.nombre.trim().slice(0, 200) || "Rival";
      // Un partido ya registrado por el cuerpo técnico se reutiliza; solo se rechaza si ya tiene acta.
      let repetida = supabase.from("matches").select("id").eq("club_id", clubId);
      repetida = codigo ? repetida.eq("acta_ref", codigo) : repetida.eq("fecha", borrador.fecha).eq("rival", rivalNombre);
      const dup = await repetida.order("id").limit(1);
      if (dup.error) throw dup.error;
      const existente = dup.data?.[0] ?? null;
      if (existente) {
        const ya = await supabase.from("acta_players").select("id", { count: "exact", head: true }).eq("match_id", existente.id);
        if (ya.error) throw ya.error;
        if ((ya.count ?? 0) > 0) {
          toast.error("Esta acta ya está guardada. Bórrala primero si quieres volver a subirla.");
          return;
        }
      }

      const { data: match, error } = existente
        ? { data: existente, error: null }
        : await supabase
        .from("matches")
        .insert({
          club_id: clubId,
          fecha: borrador.fecha,
          rival: rivalNombre,
          competicion: borrador.competicion.trim().slice(0, 200) || null,
          local_visitante: borrador.equipo === 0 ? "local" : "visitante",
          resultado_favor: propio.puntos !== null && propio.puntos >= 0 ? propio.puntos : null,
          resultado_contra: rival.puntos !== null && rival.puntos >= 0 ? rival.puntos : null,
          acta_ref: codigo,
          duracion_min: DURACION_PARTIDO,
          created_by: profile.id,
        })
        .select("id")
        .single();
      if (error || !match) throw error ?? new Error("insert");

      const filas = borrador.lineas.map((l) => ({
        match_id: match.id,
        club_id: clubId,
        dorsal: l.dorsal,
        nombre_raw: l.nombre.trim().slice(0, 200) || `Dorsal ${l.dorsal}`,
        nombre_normalizado: normalizeName(l.nombre) || `DORSAL ${l.dorsal}`,
        titular: l.titular,
        categoria: l.categoria,
        minutos_jugados: Math.max(0, Math.min(200, Math.round(l.minutos))),
        entro_min: l.entro_min,
        salio_min: l.salio_min,
        tramos: l.tramos,
        motivo_salida: l.motivo_salida,
        minutos_amarilla: l.minutos_amarilla,
        roja: l.roja,
        puntos: l.puntos,
        ensayos: l.ensayos,
      }));
      const ins = await supabase.from("acta_players").insert(filas);
      if (ins.error) {
        if (!existente) await supabase.from("matches").delete().eq("id", match.id);
        throw ins.error;
      }
      toast.success("Acta guardada");
      setBorrador(null);
      await cargar();
    } catch {
      toast.error("No se ha podido guardar el acta");
    } finally {
      setGuardando(false);
    }
  };

  const abrir = async (id: string) => {
    if (abierto === id) {
      setAbierto(null);
      return;
    }
    setAbierto(id);
    setJugadores([]);
    const { data, error } = await supabase
      .from("acta_players")
      .select("dorsal,nombre_raw,titular,minutos_jugados,motivo_salida")
      .eq("match_id", id)
      .order("dorsal");
    if (error) toast.error("No se han podido cargar los jugadores");
    setJugadores((data ?? []) as JugadorGuardado[]);
  };

  const borrar = async () => {
    if (!aBorrar) return;
    // Se borran los datos del acta; el partido solo si no tiene minutos registrados por el cuerpo técnico.
    const id = aBorrar.id;
    setABorrar(null);
    const del = await supabase.from("acta_players").delete().eq("match_id", id);
    const otros = del.error ? null : await supabase.from("match_minutes").select("id", { count: "exact", head: true }).eq("match_id", id);
    const error =
      del.error ?? otros?.error ?? ((otros?.count ?? 0) === 0 ? (await supabase.from("matches").delete().eq("id", id)).error : null);
    if (error) {
      toast.error("No se ha podido borrar el acta");
      return;
    }
    toast.success("Acta borrada");
    await cargar();
  };

  const setMinutos = (dorsal: number, valor: string) => {
    const n = Math.max(0, Math.min(200, Number.parseInt(valor, 10) || 0));
    setBorrador((b) => (b ? { ...b, lineas: b.lineas.map((l) => (l.dorsal === dorsal ? { ...l, minutos: n } : l)) } : b));
  };

  return (
    <div className="mx-auto max-w-5xl">
      <div className="mb-6 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3">
        <div className="min-w-0">
          <h1 className="truncate text-2xl font-bold">Actas</h1>
          <p className="text-sm text-muted-foreground">Sube el acta del partido en PDF y se calculan los minutos de cada jugador.</p>
        </div>
        <div className="shrink-0">
          <input
            ref={fileRef}
            type="file"
            accept="application/pdf,.pdf"
            className="sr-only"
            aria-label="Archivo del acta en PDF"
            onChange={(e) => void onFile(e.target.files?.[0])}
          />
          <Button onClick={() => fileRef.current?.click()} disabled={leyendo || !clubId}>
            {leyendo ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <FileUp className="mr-2 h-4 w-4" />}
            {leyendo ? "Leyendo acta…" : "Subir acta"}
          </Button>
        </div>
      </div>

      {clubs.length > 1 && (
        <div className="mb-4 max-w-xs">
          <Label className="mb-1 block text-xs">Club</Label>
          <Select value={clubId} onValueChange={(v) => { setClubId(v); setBorrador(null); setAbierto(null); }}>
            <SelectTrigger aria-label="Club"><SelectValue /></SelectTrigger>
            <SelectContent>
              {clubs.map((c) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
      )}

      {leyendo && (
        <p className="mb-4 rounded-xl border border-border bg-card p-4 text-sm text-muted-foreground" role="status">
          Leyendo el acta. Puede tardar hasta medio minuto.
        </p>
      )}

      {borrador && (
        <section className="mb-6 rounded-xl border-2 border-primary/40 bg-card p-4" aria-label="Revisar acta">
          <h2 className="font-semibold">Revisa el acta antes de guardarla</h2>
          <p className="mb-4 text-sm text-muted-foreground">
            {borrador.acta.equipos.map((e) => `${e.nombre} ${e.puntos ?? "–"}`).join("  ·  ")}
            {borrador.acta.codigo ? `  ·  ${borrador.acta.codigo}` : ""}
          </p>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <Label htmlFor="acta-fecha" className="mb-1 block text-xs">Fecha</Label>
              <Input id="acta-fecha" type="date" value={borrador.fecha} onChange={(e) => setBorrador({ ...borrador, fecha: e.target.value })} />
            </div>
            <div>
              <Label htmlFor="acta-comp" className="mb-1 block text-xs">Competición</Label>
              <Input id="acta-comp" value={borrador.competicion} maxLength={200} onChange={(e) => setBorrador({ ...borrador, competicion: e.target.value })} />
            </div>
          </div>

          <div className="mt-4">
            <p className="mb-1 text-xs font-medium">Mi equipo</p>
            <div className="grid gap-2 sm:grid-cols-2">
              {borrador.acta.equipos.map((e, i) => (
                <button
                  key={i}
                  type="button"
                  aria-pressed={borrador.equipo === i}
                  onClick={() => setBorrador({ ...borrador, equipo: i, lineas: lineasDe(borrador.acta, i) })}
                  className={cn(
                    "min-h-11 rounded-lg border px-3 py-2 text-left text-sm font-medium transition-colors",
                    borrador.equipo === i ? "border-primary bg-primary/10 text-primary" : "border-border hover:bg-muted",
                  )}
                >
                  {e.nombre}
                </button>
              ))}
            </div>
          </div>

          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[420px] text-sm">
              <thead>
                <tr className="border-b border-border text-left text-xs text-muted-foreground">
                  <th className="py-2 pr-2 font-medium">Nº</th>
                  <th className="px-2 py-2 font-medium">Jugador</th>
                  <th className="px-2 py-2 font-medium">Rol</th>
                  <th className="py-2 pl-2 text-right font-medium">Minutos</th>
                </tr>
              </thead>
              <tbody>
                {borrador.lineas.map((l) => (
                  <tr key={l.dorsal} className="border-b border-border/60 last:border-0">
                    <td className="py-1.5 pr-2 tabular-nums">{l.dorsal}</td>
                    <td className="px-2 py-1.5">{l.nombre}</td>
                    <td className="px-2 py-1.5 text-muted-foreground">{l.titular ? "Titular" : "Suplente"}</td>
                    <td className="py-1.5 pl-2 text-right">
                      <Input
                        type="number"
                        inputMode="numeric"
                        min={0}
                        max={200}
                        value={l.minutos}
                        aria-label={`Minutos del dorsal ${l.dorsal}`}
                        onChange={(e) => setMinutos(l.dorsal, e.target.value)}
                        className="ml-auto h-9 w-20 text-right"
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="mt-4 flex flex-wrap justify-end gap-2">
            <Button variant="outline" onClick={() => setBorrador(null)} disabled={guardando}>Descartar</Button>
            <Button onClick={() => void guardar()} disabled={guardando}>
              {guardando && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Guardar acta
            </Button>
          </div>
        </section>
      )}

      {loading ? (
        <ListSkeleton rows={4} />
      ) : (
        <Tabs defaultValue="actas">
          <TabsList className="mb-4">
            <TabsTrigger value="actas">Actas</TabsTrigger>
            <TabsTrigger value="graficos">Gráficos</TabsTrigger>
          </TabsList>

          <TabsContent value="actas" className="space-y-3">
            {matches.length === 0 && (
              <p className="rounded-xl border border-dashed border-border p-8 text-center text-sm text-muted-foreground">
                Todavía no hay actas en {club?.name ?? "este club"}. Selecciona otro club o pulsa «Subir acta» para añadir la primera.
              </p>
            )}
            {matches.map((m) => (
              <div key={m.id} className="rounded-xl border border-border bg-card">
                <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 p-4">
                  <button type="button" onClick={() => void abrir(m.id)} aria-expanded={abierto === m.id} className="min-w-0 text-left">
                    <p className="truncate font-medium">
                      {m.local_visitante === "visitante" ? "en " : "vs "}{m.rival}
                      {m.resultado_favor !== null && m.resultado_contra !== null && (
                        <span className="ml-2 tabular-nums text-primary">{m.resultado_favor}–{m.resultado_contra}</span>
                      )}
                    </p>
                    <p className="truncate text-xs text-muted-foreground">
                      {fechaLarga(m.fecha)}{m.competicion ? ` · ${m.competicion}` : ""}{m.acta_ref ? ` · ${m.acta_ref}` : ""}
                    </p>
                  </button>
                  <div className="flex shrink-0 items-center">
                    <Button variant="ghost" size="icon" onClick={() => setABorrar(m)} aria-label={`Borrar acta contra ${m.rival}`}>
                      <Trash2 className="h-4 w-4 text-destructive" />
                    </Button>
                    <Button variant="ghost" size="icon" onClick={() => void abrir(m.id)} aria-label="Ver jugadores">
                      <ChevronDown className={cn("h-4 w-4 transition-transform", abierto === m.id && "rotate-180")} />
                    </Button>
                  </div>
                </div>
                {abierto === m.id && (
                  <div className="border-t border-border px-4 py-3">
                    {jugadores.length === 0 ? (
                      <p className="text-sm text-muted-foreground">Este partido no tiene jugadores del acta.</p>
                    ) : (
                      <ul className="divide-y divide-border/60 text-sm">
                        {jugadores.map((j) => (
                          <li key={j.dorsal} className="grid grid-cols-[2rem_minmax(0,1fr)_auto] items-center gap-2 py-1.5">
                            <span className="tabular-nums text-muted-foreground">{j.dorsal}</span>
                            <span className="min-w-0">
                              <span className="block truncate">{j.nombre_raw}</span>
                              <span className="block truncate text-xs text-muted-foreground">
                                {j.titular ? "Titular" : "Suplente"}{j.motivo_salida ? ` · ${j.motivo_salida}` : ""}
                              </span>
                            </span>
                            <span className="font-medium tabular-nums">{j.minutos_jugados}′</span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                )}
              </div>
            ))}
          </TabsContent>

          <TabsContent value="graficos">
            <ActaCharts key={clubId} clubId={clubId} matches={matches} />
          </TabsContent>
        </Tabs>
      )}

      <AlertDialog open={aBorrar !== null} onOpenChange={(o) => { if (!o) setABorrar(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>¿Borrar esta acta?</AlertDialogTitle>
            <AlertDialogDescription>
              Se borrarán los datos del acta contra {aBorrar?.rival} y los minutos de sus jugadores. No se puede deshacer.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={() => void borrar()}>Borrar</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
