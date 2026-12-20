package store

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"net/url"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/stdlib"
)

const (
	defaultDBMaxOpenConns    = 10
	defaultDBMaxIdleConns    = 5
	defaultDBConnMaxLifetime = 30 * time.Minute
	defaultDBConnMaxIdleTime = 5 * time.Minute
	defaultDBPingTimeout     = 10 * time.Second
)

var schemaStatements = []string{
	`CREATE TABLE IF NOT EXISTS postcards (
		id TEXT PRIMARY KEY,
		slug TEXT NOT NULL UNIQUE,
		mode TEXT NOT NULL CHECK (mode IN ('personal', 'group')),
		theme_json TEXT NOT NULL,
		content_json TEXT NOT NULL,
		photo_url TEXT NOT NULL DEFAULT '',
		video_url TEXT NOT NULL DEFAULT '',
		video_download_url TEXT NOT NULL DEFAULT '',
		living_photo_mode TEXT NOT NULL DEFAULT '' CHECK (living_photo_mode IN ('', 'video', 'fallback')),
		owner_user_id TEXT NOT NULL DEFAULT '',
		host_token_hash TEXT NOT NULL,
		created_at TEXT NOT NULL
	)`,
	`ALTER TABLE postcards ADD COLUMN IF NOT EXISTS video_url TEXT NOT NULL DEFAULT ''`,
	`ALTER TABLE postcards ADD COLUMN IF NOT EXISTS video_download_url TEXT NOT NULL DEFAULT ''`,
	`ALTER TABLE postcards ADD COLUMN IF NOT EXISTS living_photo_mode TEXT NOT NULL DEFAULT '' CHECK (living_photo_mode IN ('', 'video', 'fallback'))`,
	`CREATE INDEX IF NOT EXISTS idx_postcards_slug ON postcards(slug)`,
	`CREATE INDEX IF NOT EXISTS idx_postcards_owner_user_id ON postcards(owner_user_id, created_at DESC)`,
	`CREATE TABLE IF NOT EXISTS rsvps (
		id TEXT PRIMARY KEY,
		postcard_id TEXT NOT NULL REFERENCES postcards(id) ON DELETE CASCADE,
		guest_name TEXT NOT NULL,
		status TEXT NOT NULL CHECK (status IN ('going', 'maybe', 'declined')),
		note TEXT NOT NULL DEFAULT '',
		edit_token_hash TEXT NOT NULL DEFAULT '',
		created_at TEXT NOT NULL
	)`,
	`ALTER TABLE rsvps ADD COLUMN IF NOT EXISTS edit_token_hash TEXT NOT NULL DEFAULT ''`,
	`CREATE INDEX IF NOT EXISTS idx_rsvps_postcard_id ON rsvps(postcard_id, created_at DESC)`,
	`CREATE TABLE IF NOT EXISTS fonts (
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
	)`,
	`CREATE TABLE IF NOT EXISTS sticker_packs (
		id TEXT PRIMARY KEY,
		slug TEXT NOT NULL UNIQUE,
		name TEXT NOT NULL,
		description TEXT NOT NULL DEFAULT '',
		cover_url TEXT NOT NULL DEFAULT '',
		status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published', 'archived')),
		sort_order INTEGER NOT NULL DEFAULT 0,
		created_at TEXT NOT NULL,
		updated_at TEXT NOT NULL
	)`,
	`CREATE TABLE IF NOT EXISTS stickers (
		id TEXT PRIMARY KEY,
		pack_id TEXT NOT NULL REFERENCES sticker_packs(id) ON DELETE CASCADE,
		label TEXT NOT NULL,
		image_url TEXT NOT NULL,
		width INTEGER NOT NULL DEFAULT 0,
		height INTEGER NOT NULL DEFAULT 0,
		default_scale DOUBLE PRECISION NOT NULL DEFAULT 1.0,
		default_tilt_deg DOUBLE PRECISION NOT NULL DEFAULT 0,
		sort_order INTEGER NOT NULL DEFAULT 0,
		created_at TEXT NOT NULL
	)`,
	`CREATE INDEX IF NOT EXISTS idx_stickers_pack_id ON stickers(pack_id, sort_order ASC)`,
	`CREATE TABLE IF NOT EXISTS theme_worlds (
		id TEXT PRIMARY KEY,
		slug TEXT NOT NULL UNIQUE,
		name TEXT NOT NULL,
		tagline TEXT NOT NULL DEFAULT '',
		status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published', 'archived')),
		sort_order INTEGER NOT NULL DEFAULT 0,
		config_json TEXT NOT NULL,
		created_at TEXT NOT NULL,
		updated_at TEXT NOT NULL
	)`,
	`ALTER TABLE postcards ENABLE ROW LEVEL SECURITY`,
	`ALTER TABLE rsvps ENABLE ROW LEVEL SECURITY`,
	`ALTER TABLE fonts ENABLE ROW LEVEL SECURITY`,
	`ALTER TABLE sticker_packs ENABLE ROW LEVEL SECURITY`,
	`ALTER TABLE stickers ENABLE ROW LEVEL SECURITY`,
	`ALTER TABLE theme_worlds ENABLE ROW LEVEL SECURITY`,
}

type Store struct {
	db *sql.DB
}

// Open connects to PostgreSQL (Supabase or local Postgres), verifies connectivity,
// runs idempotent schema initialization + RLS enablement, and seeds starter catalog rows.
func Open(ctx context.Context, dsn string) (*Store, error) {
	return openWithSearchPath(ctx, dsn, "")
}

func openWithSearchPath(ctx context.Context, dsn, searchPath string) (*Store, error) {
	trimmed := strings.TrimSpace(dsn)
	if trimmed == "" {
		return nil, fmt.Errorf("DATABASE_URL is required and must be a PostgreSQL connection URL")
	}

	parsed, err := url.Parse(trimmed)
	if err != nil || (parsed.Scheme != "postgres" && parsed.Scheme != "postgresql") || parsed.Host == "" {
		return nil, fmt.Errorf("DATABASE_URL must be a valid postgres:// or postgresql:// URL")
	}

	connCfg, err := pgx.ParseConfig(trimmed)
	if err != nil {
		return nil, fmt.Errorf("parse postgres config: %w", err)
	}
	// Simple protocol avoids prepared statement cache issues behind Supabase's Supavisor transaction pooler (:6543).
	connCfg.DefaultQueryExecMode = pgx.QueryExecModeSimpleProtocol
	if searchPath != "" {
		if connCfg.RuntimeParams == nil {
			connCfg.RuntimeParams = make(map[string]string)
		}
		connCfg.RuntimeParams["search_path"] = searchPath
	}

	db := stdlib.OpenDB(*connCfg)
	db.SetMaxOpenConns(defaultDBMaxOpenConns)
	db.SetMaxIdleConns(defaultDBMaxIdleConns)
	db.SetConnMaxLifetime(defaultDBConnMaxLifetime)
	db.SetConnMaxIdleTime(defaultDBConnMaxIdleTime)

	pingCtx, cancel := context.WithTimeout(ctx, defaultDBPingTimeout)
	defer cancel()
	if err := db.PingContext(pingCtx); err != nil {
		_ = db.Close()
		return nil, fmt.Errorf("ping postgres db: %w", err)
	}

	for i, stmt := range schemaStatements {
		if _, err := db.ExecContext(ctx, stmt); err != nil {
			_ = db.Close()
			return nil, fmt.Errorf("run schema statement %d: %w", i+1, err)
		}
	}

	st := &Store{db: db}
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

// PingContext verifies the underlying PostgreSQL connection pool is reachable.
func (s *Store) PingContext(ctx context.Context) (retErr error) {
	ctx, span := startDBSpan(ctx, "Ping")
	defer func() { endDBSpan(span, retErr) }()
	if s == nil || s.db == nil {
		return errors.New("database store is not initialized")
	}
	return s.db.PingContext(ctx)
}

func (s *Store) CreatePostcard(ctx context.Context, p *Postcard) (retErr error) {
	ctx, span := startDBSpan(ctx, "CreatePostcard")
	defer func() { endDBSpan(span, retErr) }()
	if p.CreatedAt.IsZero() {
		p.CreatedAt = time.Now().UTC()
	}
	_, err := s.db.ExecContext(
		ctx,
		`INSERT INTO postcards (id, slug, mode, theme_json, content_json, photo_url, video_url, video_download_url, living_photo_mode, owner_user_id, host_token_hash, created_at)
		 VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)`,
		p.ID,
		p.Slug,
		p.Mode,
		string(p.ThemeJSON),
		string(p.ContentJSON),
		p.PhotoURL,
		p.VideoURL,
		p.VideoDownloadURL,
		p.LivingPhotoMode,
		p.OwnerUserID,
		p.HostTokenHash,
		p.CreatedAt.UTC().Format(time.RFC3339Nano),
	)
	if err != nil {
		return fmt.Errorf("insert postcard: %w", err)
	}
	return nil
}

func (s *Store) GetPostcardBySlug(ctx context.Context, slug string) (_ *Postcard, retErr error) {
	ctx, span := startDBSpan(ctx, "GetPostcardBySlug")
	defer func() { endDBSpan(span, retErr) }()
	row := s.db.QueryRowContext(
		ctx,
		`SELECT id, slug, mode, theme_json, content_json, photo_url, video_url, video_download_url, living_photo_mode, owner_user_id, host_token_hash, created_at
		 FROM postcards WHERE slug = $1`,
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
		&p.VideoURL,
		&p.VideoDownloadURL,
		&p.LivingPhotoMode,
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
	return s.listPostcardsWithSummary(ctx, `WHERE p.owner_user_id = $1`, ownerUserID)
}

func (s *Store) ListAllPostcards(ctx context.Context) ([]PostcardWithSummary, error) {
	return s.listPostcardsWithSummary(ctx, "")
}

func (s *Store) listPostcardsWithSummary(ctx context.Context, whereClause string, args ...any) (_ []PostcardWithSummary, retErr error) {
	ctx, span := startDBSpan(ctx, "ListPostcards")
	defer func() { endDBSpan(span, retErr) }()
	query := `
		SELECT
			p.id, p.slug, p.mode, p.theme_json, p.content_json, p.photo_url, p.video_url, p.video_download_url, p.living_photo_mode, p.owner_user_id, p.host_token_hash, p.created_at,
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
			&item.Postcard.VideoURL,
			&item.Postcard.VideoDownloadURL,
			&item.Postcard.LivingPhotoMode,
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

func (s *Store) UpdatePostcardLivingPhoto(ctx context.Context, slug, mode, videoURL, videoDownloadURL string) (_ *Postcard, retErr error) {
	ctx, span := startDBSpan(ctx, "UpdatePostcardLivingPhoto")
	defer func() { endDBSpan(span, retErr) }()

	res, err := s.db.ExecContext(
		ctx,
		`UPDATE postcards
		 SET living_photo_mode = $1, video_url = $2, video_download_url = $3
		 WHERE slug = $4`,
		mode,
		videoURL,
		videoDownloadURL,
		slug,
	)
	if err != nil {
		return nil, fmt.Errorf("update postcard living photo: %w", err)
	}
	affected, err := res.RowsAffected()
	if err != nil {
		return nil, fmt.Errorf("check updated rows: %w", err)
	}
	if affected == 0 {
		return nil, ErrNotFound
	}
	return s.GetPostcardBySlug(ctx, slug)
}

func (s *Store) CreateRSVP(ctx context.Context, r *RSVP) (retErr error) {
	ctx, span := startDBSpan(ctx, "CreateRSVP")
	defer func() { endDBSpan(span, retErr) }()
	if r.CreatedAt.IsZero() {
		r.CreatedAt = time.Now().UTC()
	}
	_, err := s.db.ExecContext(
		ctx,
		`INSERT INTO rsvps (id, postcard_id, guest_name, status, note, edit_token_hash, created_at)
		 VALUES ($1, $2, $3, $4, $5, $6, $7)`,
		r.ID,
		r.PostcardID,
		r.GuestName,
		r.Status,
		r.Note,
		r.EditTokenHash,
		r.CreatedAt.UTC().Format(time.RFC3339Nano),
	)
	if err != nil {
		return fmt.Errorf("insert rsvp: %w", err)
	}
	return nil
}

func (s *Store) GetRSVPByID(ctx context.Context, id string) (_ *RSVP, retErr error) {
	ctx, span := startDBSpan(ctx, "GetRSVPByID")
	defer func() { endDBSpan(span, retErr) }()
	var (
		r          RSVP
		createdStr string
	)
	err := s.db.QueryRowContext(
		ctx,
		`SELECT id, postcard_id, guest_name, status, note, edit_token_hash, created_at
		 FROM rsvps
		 WHERE id = $1`,
		id,
	).Scan(&r.ID, &r.PostcardID, &r.GuestName, &r.Status, &r.Note, &r.EditTokenHash, &createdStr)
	if errors.Is(err, sql.ErrNoRows) {
		return nil, ErrNotFound
	}
	if err != nil {
		return nil, fmt.Errorf("get rsvp: %w", err)
	}
	parsedTime, err := time.Parse(time.RFC3339Nano, createdStr)
	if err != nil {
		return nil, fmt.Errorf("parse rsvp created_at: %w", err)
	}
	r.CreatedAt = parsedTime
	return &r, nil
}

func (s *Store) UpdateRSVP(ctx context.Context, r *RSVP) (retErr error) {
	ctx, span := startDBSpan(ctx, "UpdateRSVP")
	defer func() { endDBSpan(span, retErr) }()
	res, err := s.db.ExecContext(
		ctx,
		`UPDATE rsvps
		 SET guest_name = $1, status = $2, note = $3
		 WHERE id = $4 AND postcard_id = $5`,
		r.GuestName,
		r.Status,
		r.Note,
		r.ID,
		r.PostcardID,
	)
	if err != nil {
		return fmt.Errorf("update rsvp: %w", err)
	}
	affected, err := res.RowsAffected()
	if err != nil {
		return fmt.Errorf("check updated rsvp rows: %w", err)
	}
	if affected == 0 {
		return ErrNotFound
	}
	return nil
}

func (s *Store) CountRSVPsByPostcardID(ctx context.Context, postcardID string) (_ int, retErr error) {
	ctx, span := startDBSpan(ctx, "CountRSVPs")
	defer func() { endDBSpan(span, retErr) }()
	var count int
	if err := s.db.QueryRowContext(
		ctx,
		`SELECT COUNT(*) FROM rsvps WHERE postcard_id = $1`,
		postcardID,
	).Scan(&count); err != nil {
		return 0, fmt.Errorf("count rsvps: %w", err)
	}
	return count, nil
}

func (s *Store) ListRSVPsByPostcardID(ctx context.Context, postcardID string) (_ []RSVP, retErr error) {
	ctx, span := startDBSpan(ctx, "ListRSVPs")
	defer func() { endDBSpan(span, retErr) }()
	rows, err := s.db.QueryContext(
		ctx,
		`SELECT id, postcard_id, guest_name, status, note, created_at
		 FROM rsvps
		 WHERE postcard_id = $1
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
