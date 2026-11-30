# Password recovery

- [x] Add a password recovery link and email request screen.
- [x] Add a public recovery-link page with password confirmation and expired-link handling.
- [x] Verify validation and the visible recovery screens on desktop and mobile.

- [x] Publish and check the published login, recovery request, and invalid-link handling on desktop and mobile.
- [ ] Confirm receipt of the recovery email and password change — waiting for the account holder to check their mailbox and use the link.

Verification: password validation tests pass. The published login returned HTTP 200 and showed the recovery link. A real recovery request for the administrator account returned HTTP 200 with neutral confirmation; mobile layout and invalid-link protection passed with no browser errors. Actual email delivery and the password change remain unverified pending the account holder's confirmation.