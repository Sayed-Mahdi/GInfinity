# Backup and restore

Everything StalkMoney stores (financial records, receipt images, vault documents, audit log) lives
in one PostgreSQL database, so a database backup covers all customer data.

## Backups

1. **Use a managed PostgreSQL with point-in-time recovery (PITR)** turned on (most providers keep
   7–35 days). This is the primary backup: it can restore to any minute, e.g. just before a bad
   deployment.
2. **Keep an independent daily logical backup** in different storage (another account or region),
   so a provider or account problem can't take out both copies:

   ```bash
   pg_dump --format=custom --no-owner --no-privileges --file=ginfinity-$(date +%F).dump "$DATABASE_URL"
   ```

   Store it encrypted (the storage's server-side encryption, or encrypt the file), restrict access
   to the platform owner, and keep e.g. 30 daily + 12 monthly copies.
3. **Retention vs deletion requests:** when a customer deletes their account, their data stays in
   backups until those backups expire. State this retention period in the privacy policy.

## Restoring

**Never restore over the live database.** Restore into a new database, check it, then switch
`DATABASE_URL`:

```bash
createdb ginfinity_restored
```

```bash
pg_restore --no-owner --no-privileges --exit-on-error --dbname=postgresql://.../ginfinity_restored ginfinity-YYYY-MM-DD.dump
```

```bash
DATABASE_URL=postgresql://.../ginfinity_restored alembic current
```

Then point the backend's `DATABASE_URL` at the restored database and restart it. If the restored
backup is older than the current code, run `alembic upgrade head` on it first.

## Restore drill (do this before launch, then every quarter)

`scripts/ops/restore_drill.py` backs up a database, restores it into a **new** scratch database,
and proves the copy is complete (row count and content checksum of every table, migration
version). It only reads the source, refuses to use an existing database name, and drops the scratch
copy afterwards:

```bash
python scripts/ops/restore_drill.py --source "$DATABASE_URL" --scratch ginfinity_restore_drill
```

Record the date and result below.

| Date | Database | Result |
|---|---|---|
| 2026-11-27 | Throwaway test database (43 tables, 104 rows, migration 20261127_0023) | PASS: identical copy; the API served identical balances from the restored copy |
