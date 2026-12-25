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

type Store struct {
	db *sql.DB
}

// Open connects to Supabase PostgreSQL and verifies connectivity.
// Schema migrations and catalog seeds live exclusively in supabase-db/service-postcard/migrations/ (ADR-0003).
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
	connCfg.Tracer = &otelQueryTracer{}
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

	return &Store{db: db}, nil
}

func (s *Store) Close() error {
	if s == nil || s.db == nil {
		return nil
	}
	return s.db.Close()
}

// PingContext verifies the underlying PostgreSQL connection pool is reachable.
func (s *Store) PingContext(ctx context.Context) error {
	if s == nil || s.db == nil {
		return errors.New("database store is not initialized")
	}
	return s.db.PingContext(ctx)
}

func (s *Store) CreatePostcard(ctx context.Context, p *Postcard) error {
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

func (s *Store) GetPostcardBySlug(ctx context.Context, slug string) (*Postcard, error) {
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

func (s *Store) listPostcardsWithSummary(ctx context.Context, whereClause string, args ...any) ([]PostcardWithSummary, error) {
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

func (s *Store) UpdatePostcardLivingPhoto(ctx context.Context, slug, mode, videoURL, videoDownloadURL string) (*Postcard, error) {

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

func (s *Store) CreateRSVP(ctx context.Context, r *RSVP) error {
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

func (s *Store) GetRSVPByID(ctx context.Context, id string) (*RSVP, error) {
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

func (s *Store) UpdateRSVP(ctx context.Context, r *RSVP) error {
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

func (s *Store) CountRSVPsByPostcardID(ctx context.Context, postcardID string) (int, error) {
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

func (s *Store) ListRSVPsByPostcardID(ctx context.Context, postcardID string) ([]RSVP, error) {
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
