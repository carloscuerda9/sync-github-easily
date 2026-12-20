import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { canDeleteAccount } from "@/lib/admin-permissions";

export const deleteUser = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { userId: string }) => {
    if (!input?.userId || typeof input.userId !== "string") {
      throw new Error("userId requerido");
    }
    return input;
  })
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;

    // Verify the caller is a superadmin
    const { data: isAdmin, error: roleError } = await supabase.rpc("has_role", {
      _user_id: userId,
      _role: "superadmin",
    });
    if (roleError) throw new Error(roleError.message);
    if (!isAdmin) throw new Error("No autorizado");

    if (data.userId === userId) {
      throw new Error("No puedes eliminar tu propia cuenta");
    }

    // The owner account can never be deleted by anyone else
    const { data: targetOwner, error: ownerError } = await supabase.rpc("is_owner", { _user_id: data.userId });
    if (ownerError) throw new Error("No se han podido verificar los permisos de la cuenta");
    if (!canDeleteAccount(userId, data.userId, targetOwner === true)) {
      throw new Error("No autorizado");
    }

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin.auth.admin.deleteUser(data.userId);
    if (error) throw new Error(error.message);

    return { success: true };
  });
