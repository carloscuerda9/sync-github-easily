export function validateRecoveryPassword(password: string, confirmation: string): string | null {
  if (password.length < 6) return "La contraseña debe tener al menos 6 caracteres.";
  if (password !== confirmation) return "Las contraseñas no coinciden.";
  return null;
}

/** Says why the auth service refused a new password, so the user knows what to change. */
export function recoveryErrorMessage(rawMessage: string): string {
  const lower = rawMessage.toLowerCase();
  if (lower.includes("weak") || lower.includes("easy to guess") || lower.includes("pwned")) {
    return "Esa contraseña es demasiado común o fácil de adivinar. Elige otra distinta, mejor mezclando letras, números y algún símbolo.";
  }
  if (lower.includes("different from the old")) return "La nueva contraseña debe ser distinta de la anterior.";
  if (lower.includes("at least")) return "La contraseña debe tener al menos 6 caracteres.";
  return "No se pudo cambiar la contraseña. Solicita un nuevo enlace e inténtalo otra vez.";
}
