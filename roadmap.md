# Password recovery

- [x] Add a password recovery link and email request screen.
- [x] Add a public recovery-link page with password confirmation and expired-link handling.
- [x] Verify validation and the visible recovery screens on desktop and mobile.

- [x] Publish and check the published login, recovery request, and invalid-link handling on desktop and mobile.
- [ ] Confirm receipt of the recovery email and password change — waiting for the account holder to check their mailbox and use the link.

Verification: password validation tests pass. The published login returned HTTP 200 and showed the recovery link. A real recovery request for the administrator account returned HTTP 200 with neutral confirmation; mobile layout and invalid-link protection passed with no browser errors. Actual email delivery and the password change remain unverified pending the account holder's confirmation.
# Actas

- [x] Corregir la selección inicial de club para mostrar las actas existentes: siete actas visibles con ambas cuentas propietarias, en ordenador y móvil, también tras recargar y cambiar de club.
- [x] Owner-only Actas section: upload PDF, review, save, list, delete.
- [x] Charts: total minutes, last-28-days load, per-match minutes, summary table.
- [x] Match calendar with separate match load and accumulated load through the selected date.
- [ ] Link acta player names to player accounts — waiting for the user to provide the full player list (deferred by the user).

# Clubes

- [x] Pasar la cuenta de Julia Revilla a Liceo Frances (0D233C) y eliminar el club duplicado creado por error.
- [x] Registro de fisios: solo unirse a un club existente con su código; sin «Crear club nuevo».
