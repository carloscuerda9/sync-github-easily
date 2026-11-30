import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState, type FormEvent } from "react";
import { supabase } from "@/integrations/supabase/client";
import { validateRecoveryPassword } from "@/lib/password-recovery";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Logo } from "@/components/Logo";
import { toast } from "sonner";

export const Route = createFileRoute("/reset-password")({
  head: () => ({ meta: [
    { title: "Nueva contraseña | We Fix You" },
    { name: "description", content: "Establece una nueva contraseña para tu cuenta We Fix You." },
    { property: "og:title", content: "Nueva contraseña | We Fix You" },
    { property: "og:description", content: "Restablece tu contraseña de We Fix You de forma segura." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
  component: ResetPasswordPage,
});

function ResetPasswordPage() {
  const [state, setState] = useState<"checking" | "invalid" | "ready" | "done">("checking");
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    const hash = new URLSearchParams(window.location.hash.slice(1));
    const recoveryLink = hash.get("type") === "recovery";
    async function verifyRecovery() {
      try {
        const { data, error: authError } = await supabase.auth.getUser();
        if (active) setState(!authError && data.user ? "ready" : "invalid");
      } catch {
        if (active) setState("invalid");
      }
    }
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "PASSWORD_RECOVERY" && session) {
        // Run outside the auth callback to avoid blocking the auth client's lock.
        setTimeout(() => { if (active) void verifyRecovery(); }, 0);
      }
    });
    if (recoveryLink) void verifyRecovery();
    else setState("invalid");
    return () => { active = false; subscription.unsubscribe(); };
  }, []);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (loading || state !== "ready") return;
    const validationError = validateRecoveryPassword(password, confirmation);
    if (validationError) { setError(validationError); return; }
    setError("");
    setLoading(true);
    try {
      const { error: updateError } = await supabase.auth.updateUser({ password });
      if (updateError) {
        setError("No se pudo cambiar la contraseña. Comprueba que sea distinta de la anterior o solicita un nuevo enlace.");
        return;
      }
      setPassword("");
      setConfirmation("");
      setState("done");
      toast.success("Contraseña actualizada.");
      await supabase.auth.signOut({ scope: "local" });
    } catch {
      setError("No se pudo conectar. Comprueba tu conexión y vuelve a intentarlo.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-muted/30 px-4 py-8">
      <div className="w-full max-w-md">
        <div className="mb-8 flex justify-center"><Logo /></div>
        <div className="rounded-lg border border-border bg-card p-6 shadow-sm sm:p-8">
          <h1 className="text-2xl font-bold">Nueva contraseña</h1>
          {state === "checking" && <p className="mt-4" role="status">Comprobando enlace…</p>}
          {state === "invalid" && <div className="mt-4 space-y-4">
            <p role="alert">El enlace no es válido o ha caducado. Solicita uno nuevo para cambiar tu contraseña.</p>
            <Button asChild className="w-full"><Link to="/recuperar-password">Solicitar nuevo enlace</Link></Button>
          </div>}
          {state === "done" && <div className="mt-4 space-y-4">
            <p role="status">Tu contraseña se ha actualizado. Ya puedes iniciar sesión con la nueva.</p>
            <Button asChild className="w-full"><Link to="/login">Iniciar sesión</Link></Button>
          </div>}
          {state === "ready" && <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            <div className="space-y-2">
              <Label htmlFor="new-password">Nueva contraseña</Label>
              <Input id="new-password" type="password" autoComplete="new-password" required minLength={6} value={password} onChange={(event) => setPassword(event.target.value)} disabled={loading} />
              <p className="text-sm text-muted-foreground">Mínimo 6 caracteres.</p>
            </div>
            <div className="space-y-2">
              <Label htmlFor="confirm-password">Repetir contraseña</Label>
              <Input id="confirm-password" type="password" autoComplete="new-password" required minLength={6} value={confirmation} onChange={(event) => setConfirmation(event.target.value)} disabled={loading} />
            </div>
            {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
            <Button type="submit" className="w-full" disabled={loading}>{loading ? "Guardando…" : "Guardar contraseña"}</Button>
          </form>}
        </div>
      </div>
    </main>
  );
}