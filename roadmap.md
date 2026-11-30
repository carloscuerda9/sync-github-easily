# Password recovery

- [x] Add a password recovery link and email request screen.
- [x] Add a public recovery-link page with password confirmation and expired-link handling.
- [x] Verify validation and the visible recovery screens on desktop and mobile.

Verification: password validation tests pass; login navigation and invalid-link protection work without browser errors. Request confirmation was checked with an intercepted response, not a real email. Email delivery and a real recovery-link password change remain unverified because no mailbox-accessible recovery link was supplied.