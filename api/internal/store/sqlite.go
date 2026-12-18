package store

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"strings"
	"time"

	_ "modernc.org/sqlite"
)

const schemaSQL = `
CREATE TABLE IF NOT EXISTS postcards (
	id TEXT PRIMARY KEY,
	slug TEXT NOT NULL UNIQUE,
	mode TEXT NOT NULL CHECK (mode IN ('personal', 'group')),
	theme_json TEXT NOT NULL,
	content_json TEXT NOT NULL,
	photo_url TEXT NOT NULL DEFAULT '',
	owner_user_id TEXT NOT NULL DEFAULT '',
	host_token_hash TEXT NOT NULL,
	created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_postcards_slug ON postcards(slug);

CREATE TABLE IF NOT EXISTS rsvps (
	id TEXT PRIMARY KEY,
	postcard_id TEXT NOT NULL,
	guest_name TEXT NOT NULL,
	status TEXT NOT NULL CHECK (status IN ('going', 'maybe', 'declined')),
	note TEXT NOT NULL DEFAULT '',
	created_at TEXT NOT NULL,
	FOREIGN KEY (postcard_id) REFERENCES postcards(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_rsvps_postcard_id ON rsvps(postcard_id, created_at DESC);

CREATE TABLE IF NOT EXISTS fonts (
	id TEXT PRIMARY KEY,
	slug TEXT NOT NULL UNIQUE,
	name TEXT NOT NULL,
	source TEXT NOT NULL CHECK (source IN ('google', 'woff2')),
	css_family TEXT NOT NULL,
	google_weights_json TEXT NOT NULL DEFAULT '[]',
	file_url TEXT NOT NULL DEFAULT '',
	status TEXT NOT NULL DEFAULT 'published' CHECK (status IN ('draft', 'published', 'archived')),
	sort_order INTEGER NOT NULL DEFAULT 0,
	created_at TEXT NOT NULL,
	updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS sticker_packs (
	id TEXT PRIMARY KEY,
	slug TEXT NOT NULL UNIQUE,
	name TEXT NOT NULL,
	description TEXT NOT NULL DEFAULT '',
	cover_url TEXT NOT NULL DEFAULT '',
	status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published', 'archived')),
	sort_order INTEGER NOT NULL DEFAULT 0,
	created_at TEXT NOT NULL,
	updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS stickers (
	id TEXT PRIMARY KEY,
	pack_id TEXT NOT NULL,
	label TEXT NOT NULL,
	image_url TEXT NOT NULL,
	width INTEGER NOT NULL DEFAULT 0,
	height INTEGER NOT NULL DEFAULT 0,
	default_scale REAL NOT NULL DEFAULT 1.0,
	default_tilt_deg REAL NOT NULL DEFAULT 0,
	sort_order INTEGER NOT NULL DEFAULT 0,
	created_at TEXT NOT NULL,
	FOREIGN KEY (pack_id) REFERENCES sticker_packs(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_stickers_pack_id ON stickers(pack_id, sort_order ASC);

CREATE TABLE IF NOT EXISTS theme_worlds (
	id TEXT PRIMARY KEY,
	slug TEXT NOT NULL UNIQUE,
	name TEXT NOT NULL,
	tagline TEXT NOT NULL DEFAULT '',
	status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published', 'archived')),
	sort_order INTEGER NOT NULL DEFAULT 0,
	config_json TEXT NOT NULL,
	created_at TEXT NOT NULL,
	updated_at TEXT NOT NULL
);
`

type Store struct {
	db *sql.DB
}

// Open opens a SQLite database at dsn (e.g. "./data/postcards.db" or ":memory:") and runs migrations.
func Open(ctx context.Context, dsn string) (*Store, error) {
	if dsn == "" {
		dsn = "./data/postcards.db"
	}

	if dsn != ":memory:" && !strings.HasPrefix(dsn, "file:") {
		dir := filepath.Dir(dsn)
		if dir != "" && dir != "." {
			if err := os.MkdirAll(dir, 0o755); err != nil {
				return nil, fmt.Errorf("create db directory: %w", err)
			}
		}
	}

	db, err := sql.Open("sqlite", dsn)
	if err != nil {
		return nil, fmt.Errorf("open sqlite db: %w", err)
	}

	// SQLite handles concurrent writers best with a single connection in WAL mode.
	db.SetMaxOpenConns(1)

	if _, err := db.ExecContext(ctx, "PRAGMA foreign_keys = ON;"); err != nil {
		_ = db.Close()
		return nil, fmt.Errorf("enable foreign_keys pragma: %w", err)
	}
	if dsn != ":memory:" {
		if _, err := db.ExecContext(ctx, "PRAGMA journal_mode = WAL;"); err != nil {
			_ = db.Close()
			return nil, fmt.Errorf("enable WAL pragma: %w", err)
		}
	}

	if _, err := db.ExecContext(ctx, schemaSQL); err != nil {
		_ = db.Close()
		return nil, fmt.Errorf("run schema migrations: %w", err)
	}

	st := &Store{db: db}
	if err := st.migratePostcardOwnerColumn(ctx); err != nil {
		_ = db.Close()
		return nil, fmt.Errorf("migrate owner_user_id column: %w", err)
	}
	if err := st.seedDefaultCatalog(ctx); err != nil {
		_ = db.Close()
		return nil, fmt.Errorf("seed default catalog: %w", err)
	}

	return st, nil
}

func (s *Store) Close() error {
	if s == nil || s.db == nil {
		return nil
	}
	return s.db.Close()
}

func (s *Store) migratePostcardOwnerColumn(ctx context.Context) error {
	rows, err := s.db.QueryContext(ctx, "PRAGMA table_info(postcards);")
	if err != nil {
		return fmt.Errorf("inspect postcards columns: %w", err)
	}
	defer rows.Close()

	hasOwner := false
	for rows.Next() {
		var (
			cid       int
			name      string
			colType   string
			notNull   int
			dfltValue sql.NullString
			pk        int
		)
		if err := rows.Scan(&cid, &name, &colType, &notNull, &dfltValue, &pk); err != nil {
			return fmt.Errorf("scan table_info: %w", err)
		}
		if name == "owner_user_id" {
			hasOwner = true
		}
	}
	if err := rows.Err(); err != nil {
		return fmt.Errorf("iterate table_info: %w", err)
	}

	if !hasOwner {
		if _, err := s.db.ExecContext(ctx, `ALTER TABLE postcards ADD COLUMN owner_user_id TEXT NOT NULL DEFAULT '';`); err != nil {
			return fmt.Errorf("add owner_user_id column: %w", err)
		}
	}
	if _, err := s.db.ExecContext(ctx, `CREATE INDEX IF NOT EXISTS idx_postcards_owner_user_id ON postcards(owner_user_id, created_at DESC);`); err != nil {
		return fmt.Errorf("create owner index: %w", err)
	}
	return nil
}

func (s *Store) CreatePostcard(ctx context.Context, p *Postcard) error {
	if p.CreatedAt.IsZero() {
		p.CreatedAt = time.Now().UTC()
	}
	_, err := s.db.ExecContext(
		ctx,
		`INSERT INTO postcards (id, slug, mode, theme_json, content_json, photo_url, owner_user_id, host_token_hash, created_at)
		 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
		p.ID,
		p.Slug,
		p.Mode,
		string(p.ThemeJSON),
		string(p.ContentJSON),
		p.PhotoURL,
		p.OwnerUserID,
		p.HostTokenHash,
		p.CreatedAt.UTC().Format(time.RFC3339Nano),
	)
	if err != nil {
		return fmt.Errorf("insert postcard: %w", err)
	}
	return nil
}

func (s *Store) GetPostcardBySlug(ctx context.Context, slug string) (*Postcard, error) {
	row := s.db.QueryRowContext(
		ctx,
		`SELECT id, slug, mode, theme_json, content_json, photo_url, owner_user_id, host_token_hash, created_at
		 FROM postcards WHERE slug = ?`,
		slug,
	)

	var (
		p          Postcard
		themeStr   string
		contentStr string
		createdStr string
	)
	err := row.Scan(
		&p.ID,
		&p.Slug,
		&p.Mode,
		&themeStr,
		&contentStr,
		&p.PhotoURL,
		&p.OwnerUserID,
		&p.HostTokenHash,
		&createdStr,
	)
	if errors.Is(err, sql.ErrNoRows) {
		return nil, ErrNotFound
	}
	if err != nil {
		return nil, fmt.Errorf("get postcard by slug: %w", err)
	}

	p.ThemeJSON = []byte(themeStr)
	p.ContentJSON = []byte(contentStr)
	parsedTime, err := time.Parse(time.RFC3339Nano, createdStr)
	if err != nil {
		return nil, fmt.Errorf("parse postcard created_at: %w", err)
	}
	p.CreatedAt = parsedTime
	return &p, nil
}

func (s *Store) ListPostcardsByOwner(ctx context.Context, ownerUserID string) ([]PostcardWithSummary, error) {
	return s.listPostcardsWithSummary(ctx, `WHERE p.owner_user_id = ?`, ownerUserID)
}

func (s *Store) ListAllPostcards(ctx context.Context) ([]PostcardWithSummary, error) {
	return s.listPostcardsWithSummary(ctx, "")
}

func (s *Store) listPostcardsWithSummary(ctx context.Context, whereClause string, args ...any) ([]PostcardWithSummary, error) {
	query := `
		SELECT
			p.id, p.slug, p.mode, p.theme_json, p.content_json, p.photo_url, p.owner_user_id, p.host_token_hash, p.created_at,
			COUNT(r.id) AS total_count,
			COALESCE(SUM(CASE WHEN r.status = 'going' THEN 1 ELSE 0 END), 0) AS going_count,
			COALESCE(SUM(CASE WHEN r.status = 'maybe' THEN 1 ELSE 0 END), 0) AS maybe_count,
			COALESCE(SUM(CASE WHEN r.status = 'declined' THEN 1 ELSE 0 END), 0) AS declined_count
		FROM postcards p
		LEFT JOIN rsvps r ON r.postcard_id = p.id
		` + whereClause + `
		GROUP BY p.id
		ORDER BY p.created_at DESC`

	rows, err := s.db.QueryContext(ctx, query, args...)
	if err != nil {
		return nil, fmt.Errorf("list postcards: %w", err)
	}
	defer rows.Close()

	out := make([]PostcardWithSummary, 0)
	for rows.Next() {
		var (
			item       PostcardWithSummary
			themeStr   string
			contentStr string
			createdStr string
		)
		if err := rows.Scan(
			&item.Postcard.ID,
			&item.Postcard.Slug,
			&item.Postcard.Mode,
			&themeStr,
			&contentStr,
			&item.Postcard.PhotoURL,
			&item.Postcard.OwnerUserID,
			&item.Postcard.HostTokenHash,
			&createdStr,
			&item.Summary.Total,
			&item.Summary.Going,
			&item.Summary.Maybe,
			&item.Summary.Declined,
		); err != nil {
			return nil, fmt.Errorf("scan postcard summary: %w", err)
		}
		item.Postcard.ThemeJSON = []byte(themeStr)
		item.Postcard.ContentJSON = []byte(contentStr)
		parsedTime, err := time.Parse(time.RFC3339Nano, createdStr)
		if err != nil {
			return nil, fmt.Errorf("parse postcard created_at: %w", err)
		}
		item.Postcard.CreatedAt = parsedTime
		out = append(out, item)
	}
	if err := rows.Err(); err != nil {
		return nil, fmt.Errorf("iterate postcards: %w", err)
	}
	return out, nil
}

func (s *Store) CreateRSVP(ctx context.Context, r *RSVP) error {
	if r.CreatedAt.IsZero() {
		r.CreatedAt = time.Now().UTC()
	}
	_, err := s.db.ExecContext(
		ctx,
		`INSERT INTO rsvps (id, postcard_id, guest_name, status, note, created_at)
		 VALUES (?, ?, ?, ?, ?, ?)`,
		r.ID,
		r.PostcardID,
		r.GuestName,
		r.Status,
		r.Note,
		r.CreatedAt.UTC().Format(time.RFC3339Nano),
	)
	if err != nil {
		return fmt.Errorf("insert rsvp: %w", err)
	}
	return nil
}

func (s *Store) ListRSVPsByPostcardID(ctx context.Context, postcardID string) ([]RSVP, error) {
	rows, err := s.db.QueryContext(
		ctx,
		`SELECT id, postcard_id, guest_name, status, note, created_at
		 FROM rsvps
		 WHERE postcard_id = ?
		 ORDER BY created_at DESC`,
		postcardID,
	)
	if err != nil {
		return nil, fmt.Errorf("list rsvps: %w", err)
	}
	defer rows.Close()

	rsvps := make([]RSVP, 0)
	for rows.Next() {
		var (
			r          RSVP
			createdStr string
		)
		if err := rows.Scan(&r.ID, &r.PostcardID, &r.GuestName, &r.Status, &r.Note, &createdStr); err != nil {
			return nil, fmt.Errorf("scan rsvp: %w", err)
		}
		parsedTime, err := time.Parse(time.RFC3339Nano, createdStr)
		if err != nil {
			return nil, fmt.Errorf("parse rsvp created_at: %w", err)
		}
		r.CreatedAt = parsedTime
		rsvps = append(rsvps, r)
	}
	if err := rows.Err(); err != nil {
		return nil, fmt.Errorf("iterate rsvps: %w", err)
	}
	return rsvps, nil
}
