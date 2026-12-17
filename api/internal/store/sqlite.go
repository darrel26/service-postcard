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

	return &Store{db: db}, nil
}

func (s *Store) Close() error {
	if s == nil || s.db == nil {
		return nil
	}
	return s.db.Close()
}

func (s *Store) CreatePostcard(ctx context.Context, p *Postcard) error {
	if p.CreatedAt.IsZero() {
		p.CreatedAt = time.Now().UTC()
	}
	_, err := s.db.ExecContext(
		ctx,
		`INSERT INTO postcards (id, slug, mode, theme_json, content_json, photo_url, host_token_hash, created_at)
		 VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
		p.ID,
		p.Slug,
		p.Mode,
		string(p.ThemeJSON),
		string(p.ContentJSON),
		p.PhotoURL,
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
		`SELECT id, slug, mode, theme_json, content_json, photo_url, host_token_hash, created_at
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
