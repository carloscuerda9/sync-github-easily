/** Turns a sign-up error from the auth service into a Spanish message that says what to correct. */
export interface SignupErrorContext {
  creatingClub: boolean;
  clubCode: string;
}

export function signupErrorMessage(rawMessage: string, ctx: SignupErrorContext): string {
  const lower = rawMessage.toLowerCase();
  if (lower.includes("already")) return "Este email ya está registrado. Prueba a iniciar sesión.";
  if (lower.includes("weak") || lower.includes("easy to guess") || lower.includes("pwned")) {
    return "Esa contraseña es demasiado común o fácil de adivinar. Elige otra distinta, mejor mezclando letras, números y algún símbolo.";
  }
  if (lower.includes("password")) return "La contraseña debe tener al menos 6 caracteres.";
  if (lower.includes("invalid") && lower.includes("email")) return "El email no es válido. Revisa que esté bien escrito.";
  if (lower.includes("rate limit") || lower.includes("too many")) {
    return "Demasiados intentos seguidos. Espera un minuto y vuelve a intentarlo.";
  }
  if (rawMessage.includes("Código")) return rawMessage;
  if (lower.includes("database error saving new user")) {
    return ctx.creatingClub
      ? "No hemos podido crear tu club. Revisa el nombre del club e inténtalo de nuevo."
      : `No hemos podido completar el registro con el código ${ctx.clubCode}. Comprueba que sea correcto y que no tenga espacios.`;
  }
  if (lower.includes("club")) return "Error con el código de club. Comprueba que es correcto.";
  if (lower.includes("fetch") || lower.includes("network")) {
    return "No hemos podido conectar. Revisa tu conexión e inténtalo de nuevo.";
  }
  return "No hemos podido crear la cuenta. Inténtalo de nuevo en unos minutos.";
}
