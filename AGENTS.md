# Architecture rules

- Keep password recovery in public `/recuperar-password` and `/reset-password` routes using Cloud Auth; validate a recovery session before offering password updates, so signed-in password changes cannot be confused with recovery.
- Keep password confirmation validation in a browser-safe helper with focused tests, so recovery rules can be checked without sending email.