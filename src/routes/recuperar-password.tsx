import { createFileRoute, Link } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Logo } from "@/components/Logo";
import { toast } from "sonner";

export const Route = createFileRoute("/recuperar-password")({
  head: () => ({ meta: [
    { title: "Recuperar contraseña | We Fix You" },
    { name: "description", content: "Recupera el acceso a tu cuenta We Fix You por correo electrónico." },
    { property: "og:title", content: "Recuperar contraseña | We Fix You" },
    { property: "og:description", content: "Solicita un enlace para recuperar tu cuenta We Fix You." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
  component: ForgotPasswordPage,
});

function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (loading) return;
    setLoading(true);
    setError("");
    try {
      const { error: requestError } = await supabase.auth.resetPasswordForEmail(email.trim(), {
        redirectTo: `${window.location.origin}/reset-password`,
      });
      if (requestError) {
        const message = requestError.status === 429
          ? "Has solicitado demasiados enlaces. Espera unos minutos y vuelve a intentarlo."
          : "No se pudo solicitar el enlace. Inténtalo de nuevo en unos minutos.";
        setError(message);
        toast.error(message);
        return;
      }
      setSent(true);
      toast.success("Solicitud enviada. Revisa tu correo.");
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
          <h1 className="text-2xl font-bold">Recuperar contraseña</h1>
          {sent ? (
            <div className="mt-4 space-y-3" role="status">
              <p>Si existe una cuenta con ese email, recibirás un enlace para cambiar la contraseña.</p>
              <p className="text-sm text-muted-foreground">Revisa también la carpeta de spam. Si no llega, comprueba que el email esté bien escrito.</p>
              <Button variant="outline" className="w-full" onClick={() => setSent(false)}>Volver a solicitar</Button>
            </div>
          ) : (
            <>
              <p className="mt-2 text-sm text-muted-foreground">Introduce el email de tu cuenta para recibir un enlace.</p>
              <form onSubmit={handleSubmit} className="mt-6 space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="recovery-email">Email</Label>
                  <Input id="recovery-email" type="email" autoComplete="email" required value={email} onChange={(event) => setEmail(event.target.value)} disabled={loading} />
                </div>
                {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
                <Button type="submit" className="w-full" disabled={loading}>{loading ? "Enviando…" : "Enviar enlace"}</Button>
              </form>
            </>
          )}
          <Button asChild variant="link" className="mt-4 w-full"><Link to="/login">Volver a iniciar sesión</Link></Button>
        </div>
      </div>
    </main>
  );
}