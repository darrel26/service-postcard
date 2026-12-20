# Spec Delta

## MODIFIED Requirements

### Requirement: Idempotent Schema Initialization and Starter Catalog Seeding
On startup, the persistence layer SHALL idempotently create all six relational tables (`postcards`, `rsvps`, `fonts`, `sticker_packs`, `stickers`, `theme_worlds`), their indexes, and foreign-key cascades, SHALL idempotently ensure the `postcards` table includes the Living Photo columns (`video_url`, `video_download_url`, and `living_photo_mode` with a check constraint allowing `''`, `'video'`, or `'fallback'`), and SHALL seed default fonts and starter theme worlds without overwriting existing rows or failing on repeated startups.

#### Scenario: Fresh database receives schema and starter catalog
- **WHEN** the store opens against an empty PostgreSQL schema
- **THEN** all six tables (including Living Photo columns on `postcards`) and indexes are created and the default fonts and starter theme worlds are seeded

#### Scenario: Existing database upgrades idempotently without data loss
- **WHEN** the store opens against an existing PostgreSQL schema whose `postcards` table predates Living Photo columns
- **THEN** schema initialization adds `video_url`, `video_download_url`, and `living_photo_mode` with empty-string defaults without errors and preserves all existing postcards and catalog rows

#### Scenario: Repeated startup preserves existing records
- **WHEN** the store opens against a PostgreSQL schema that already contains postcards (with or without Living Photo URLs) and customized catalog rows
- **THEN** schema initialization and seeding succeed without errors and existing records remain intact
