# Main Administrator factory reset

The factory reset is an exceptional destructive operation available only to the original Main Administrator.

## Security

- The Main Administrator is the first administrator created during first-run setup. The identity is persisted in `user_roles.is_primary`; it is not inferred from the current login name or renderer navigation.
- Before reset is available, the Main Administrator must enroll a six-digit PIN after re-entering the account password.
- The PIN is stored only as a salted PBKDF2 password hash using the existing password-hashing implementation.
- PIN and password failures share a persisted per-account rate limit: five failed checks within a 15-minute window trigger a 15-minute lockout.
- The reset request independently checks the authenticated session, ADMINISTRATOR role, Main Administrator marker, current password, PIN, and exact phrase `RESET POMAS` on the backend.
- The renderer never receives the PIN hash and cannot authorize or perform the reset itself.

## Backup and reset sequence

1. Verify the Main Administrator credentials and confirmation phrase.
2. Create a fresh SQLite snapshot through the existing `VACUUM INTO` backup service.
3. Validate the snapshot before touching application records.
4. In one Spring-managed SQLite transaction, defer foreign-key checks, temporarily remove application triggers that enforce append-only history, clear application tables, verify foreign-key integrity, and restore the original trigger definitions.
5. Preserve `flyway_schema_history`, `app_metadata`, the database file, and all table/index/trigger definitions.
6. Clear all user sessions and account/security rows as part of the application data wipe.
7. Expire the current session cookie and return the application to first-run setup.

If backup creation or validation fails, the destructive transaction is never started. If the clearing transaction fails, SQLite rolls it back. Do not test this against a real farm database.

## Verification

Run:

```sh
cd backend
mvn test -Dtest=FactoryResetServiceTest
mvn test
```

The focused test verifies that a validated backup is required, application data is cleared, migration metadata remains, and append-only triggers are restored. The manual acceptance drill must use a disposable database and verify first-run setup after reset.
