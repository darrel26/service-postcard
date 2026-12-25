package store

import (
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"fmt"
	"time"

	"github.com/jackc/pgx/v5/pgconn"
)

func isUniqueConstraintErr(err error) bool {
	if err == nil {
		return false
	}
	var pgErr *pgconn.PgError
	return errors.As(err, &pgErr) && pgErr.Code == "23505"
}

// --- Fonts ---

func (s *Store) CreateFont(ctx context.Context, f *Font) error {
	now := time.Now().UTC()
	if f.CreatedAt.IsZero() {
		f.CreatedAt = now
	}
	if f.UpdatedAt.IsZero() {
		f.UpdatedAt = now
	}
	if len(f.GoogleWeights) == 0 {
		f.GoogleWeights = json.RawMessage(`[]`)
	}
	if f.Status == "" {
		f.Status = StatusPublished
	}
	_, err := s.db.ExecContext(
		ctx,
		`INSERT INTO fonts (id, slug, name, source, css_family, google_weights_json, file_url, status, sort_order, created_at, updated_at)
		 VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)`,
		f.ID, f.Slug, f.Name, f.Source, f.CSSFamily, string(f.GoogleWeights), f.FileURL, f.Status, f.SortOrder,
		f.CreatedAt.UTC().Format(time.RFC3339Nano),
		f.UpdatedAt.UTC().Format(time.RFC3339Nano),
	)
	if err != nil {
		if isUniqueConstraintErr(err) {
			return fmt.Errorf("font slug %q: %w", f.Slug, ErrConflict)
		}
		return fmt.Errorf("insert font: %w", err)
	}
	return nil
}

func (s *Store) UpdateFont(ctx context.Context, f *Font) error {
	f.UpdatedAt = time.Now().UTC()
	if len(f.GoogleWeights) == 0 {
		f.GoogleWeights = json.RawMessage(`[]`)
	}
	res, err := s.db.ExecContext(
		ctx,
		`UPDATE fonts
		 SET slug = $1, name = $2, source = $3, css_family = $4, google_weights_json = $5, file_url = $6, status = $7, sort_order = $8, updated_at = $9
		 WHERE id = $10`,
		f.Slug, f.Name, f.Source, f.CSSFamily, string(f.GoogleWeights), f.FileURL, f.Status, f.SortOrder,
		f.UpdatedAt.UTC().Format(time.RFC3339Nano),
		f.ID,
	)
	if err != nil {
		if isUniqueConstraintErr(err) {
			return fmt.Errorf("font slug %q: %w", f.Slug, ErrConflict)
		}
		return fmt.Errorf("update font: %w", err)
	}
	affected, err := res.RowsAffected()
	if err != nil {
		return fmt.Errorf("update font rows affected: %w", err)
	}
	if affected == 0 {
		return ErrNotFound
	}
	return nil
}

func (s *Store) DeleteFont(ctx context.Context, id string) error {
	res, err := s.db.ExecContext(ctx, `DELETE FROM fonts WHERE id = $1`, id)
	if err != nil {
		return fmt.Errorf("delete font: %w", err)
	}
	affected, err := res.RowsAffected()
	if err != nil {
		return fmt.Errorf("delete font rows affected: %w", err)
	}
	if affected == 0 {
		return ErrNotFound
	}
	return nil
}

func (s *Store) GetFontByID(ctx context.Context, id string) (*Font, error) {
	row := s.db.QueryRowContext(
		ctx,
		`SELECT id, slug, name, source, css_family, google_weights_json, file_url, status, sort_order, created_at, updated_at
		 FROM fonts WHERE id = $1`,
		id,
	)
	return scanFontRow(row)
}

func (s *Store) ListFonts(ctx context.Context, publishedOnly bool) ([]Font, error) {
	query := `SELECT id, slug, name, source, css_family, google_weights_json, file_url, status, sort_order, created_at, updated_at FROM fonts`
	if publishedOnly {
		query += ` WHERE status = 'published'`
	}
	query += ` ORDER BY sort_order ASC, created_at ASC`

	rows, err := s.db.QueryContext(ctx, query)
	if err != nil {
		return nil, fmt.Errorf("list fonts: %w", err)
	}
	defer rows.Close()

	out := make([]Font, 0)
	for rows.Next() {
		f, err := scanFontRow(rows)
		if err != nil {
			return nil, err
		}
		out = append(out, *f)
	}
	if err := rows.Err(); err != nil {
		return nil, fmt.Errorf("iterate fonts: %w", err)
	}
	return out, nil
}

type rowScanner interface {
	Scan(dest ...any) error
}

func scanFontRow(row rowScanner) (*Font, error) {
	var (
		f          Font
		weightsStr string
		createdStr string
		updatedStr string
	)
	err := row.Scan(
		&f.ID, &f.Slug, &f.Name, &f.Source, &f.CSSFamily,
		&weightsStr, &f.FileURL, &f.Status, &f.SortOrder, &createdStr, &updatedStr,
	)
	if errors.Is(err, sql.ErrNoRows) {
		return nil, ErrNotFound
	}
	if err != nil {
		return nil, fmt.Errorf("scan font: %w", err)
	}
	f.GoogleWeights = json.RawMessage(weightsStr)
	if f.CreatedAt, err = time.Parse(time.RFC3339Nano, createdStr); err != nil {
		return nil, fmt.Errorf("parse font created_at: %w", err)
	}
	if f.UpdatedAt, err = time.Parse(time.RFC3339Nano, updatedStr); err != nil {
		return nil, fmt.Errorf("parse font updated_at: %w", err)
	}
	return &f, nil
}

// --- Sticker Packs & Stickers ---

func (s *Store) CreateStickerPack(ctx context.Context, p *StickerPack) error {
	now := time.Now().UTC()
	if p.CreatedAt.IsZero() {
		p.CreatedAt = now
	}
	if p.UpdatedAt.IsZero() {
		p.UpdatedAt = now
	}
	if p.Status == "" {
		p.Status = StatusDraft
	}
	_, err := s.db.ExecContext(
		ctx,
		`INSERT INTO sticker_packs (id, slug, name, description, cover_url, status, sort_order, created_at, updated_at)
		 VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
		p.ID, p.Slug, p.Name, p.Description, p.CoverURL, p.Status, p.SortOrder,
		p.CreatedAt.UTC().Format(time.RFC3339Nano),
		p.UpdatedAt.UTC().Format(time.RFC3339Nano),
	)
	if err != nil {
		if isUniqueConstraintErr(err) {
			return fmt.Errorf("sticker pack slug %q: %w", p.Slug, ErrConflict)
		}
		return fmt.Errorf("insert sticker pack: %w", err)
	}
	if p.Stickers == nil {
		p.Stickers = make([]Sticker, 0)
	}
	return nil
}

func (s *Store) UpdateStickerPack(ctx context.Context, p *StickerPack) error {
	p.UpdatedAt = time.Now().UTC()
	res, err := s.db.ExecContext(
		ctx,
		`UPDATE sticker_packs
		 SET slug = $1, name = $2, description = $3, cover_url = $4, status = $5, sort_order = $6, updated_at = $7
		 WHERE id = $8`,
		p.Slug, p.Name, p.Description, p.CoverURL, p.Status, p.SortOrder,
		p.UpdatedAt.UTC().Format(time.RFC3339Nano),
		p.ID,
	)
	if err != nil {
		if isUniqueConstraintErr(err) {
			return fmt.Errorf("sticker pack slug %q: %w", p.Slug, ErrConflict)
		}
		return fmt.Errorf("update sticker pack: %w", err)
	}
	affected, err := res.RowsAffected()
	if err != nil {
		return fmt.Errorf("update sticker pack rows affected: %w", err)
	}
	if affected == 0 {
		return ErrNotFound
	}
	return nil
}

func (s *Store) DeleteStickerPack(ctx context.Context, id string) error {
	res, err := s.db.ExecContext(ctx, `DELETE FROM sticker_packs WHERE id = $1`, id)
	if err != nil {
		return fmt.Errorf("delete sticker pack: %w", err)
	}
	affected, err := res.RowsAffected()
	if err != nil {
		return fmt.Errorf("delete sticker pack rows affected: %w", err)
	}
	if affected == 0 {
		return ErrNotFound
	}
	return nil
}

func (s *Store) GetStickerPackByID(ctx context.Context, id string) (*StickerPack, error) {
	row := s.db.QueryRowContext(
		ctx,
		`SELECT id, slug, name, description, cover_url, status, sort_order, created_at, updated_at
		 FROM sticker_packs WHERE id = $1`,
		id,
	)
	pack, err := scanStickerPackRow(row)
	if err != nil {
		return nil, err
	}
	stickers, err := s.ListStickersByPackID(ctx, pack.ID)
	if err != nil {
		return nil, err
	}
	pack.Stickers = stickers
	return pack, nil
}

func (s *Store) ListStickerPacks(ctx context.Context, publishedOnly bool) ([]StickerPack, error) {
	query := `SELECT id, slug, name, description, cover_url, status, sort_order, created_at, updated_at FROM sticker_packs`
	if publishedOnly {
		query += ` WHERE status = 'published'`
	}
	query += ` ORDER BY sort_order ASC, created_at ASC`

	rows, err := s.db.QueryContext(ctx, query)
	if err != nil {
		return nil, fmt.Errorf("list sticker packs: %w", err)
	}
	defer rows.Close()

	packs := make([]StickerPack, 0)
	for rows.Next() {
		p, err := scanStickerPackRow(rows)
		if err != nil {
			return nil, err
		}
		packs = append(packs, *p)
	}
	if err := rows.Err(); err != nil {
		return nil, fmt.Errorf("iterate sticker packs: %w", err)
	}

	for i := range packs {
		stickers, err := s.ListStickersByPackID(ctx, packs[i].ID)
		if err != nil {
			return nil, err
		}
		packs[i].Stickers = stickers
	}
	return packs, nil
}

func scanStickerPackRow(row rowScanner) (*StickerPack, error) {
	var (
		p          StickerPack
		createdStr string
		updatedStr string
	)
	err := row.Scan(
		&p.ID, &p.Slug, &p.Name, &p.Description, &p.CoverURL, &p.Status, &p.SortOrder, &createdStr, &updatedStr,
	)
	if errors.Is(err, sql.ErrNoRows) {
		return nil, ErrNotFound
	}
	if err != nil {
		return nil, fmt.Errorf("scan sticker pack: %w", err)
	}
	if p.CreatedAt, err = time.Parse(time.RFC3339Nano, createdStr); err != nil {
		return nil, fmt.Errorf("parse sticker pack created_at: %w", err)
	}
	if p.UpdatedAt, err = time.Parse(time.RFC3339Nano, updatedStr); err != nil {
		return nil, fmt.Errorf("parse sticker pack updated_at: %w", err)
	}
	p.Stickers = make([]Sticker, 0)
	return &p, nil
}

func (s *Store) CreateSticker(ctx context.Context, st *Sticker) error {
	if st.CreatedAt.IsZero() {
		st.CreatedAt = time.Now().UTC()
	}
	if st.DefaultScale <= 0 {
		st.DefaultScale = 1.0
	}
	_, err := s.db.ExecContext(
		ctx,
		`INSERT INTO stickers (id, pack_id, label, image_url, width, height, default_scale, default_tilt_deg, sort_order, created_at)
		 VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
		st.ID, st.PackID, st.Label, st.ImageURL, st.Width, st.Height, st.DefaultScale, st.DefaultTiltDeg, st.SortOrder,
		st.CreatedAt.UTC().Format(time.RFC3339Nano),
	)
	if err != nil {
		return fmt.Errorf("insert sticker: %w", err)
	}
	return nil
}

func (s *Store) UpdateSticker(ctx context.Context, st *Sticker) error {
	if st.DefaultScale <= 0 {
		st.DefaultScale = 1.0
	}
	res, err := s.db.ExecContext(
		ctx,
		`UPDATE stickers
		 SET label = $1, image_url = $2, width = $3, height = $4, default_scale = $5, default_tilt_deg = $6, sort_order = $7
		 WHERE id = $8`,
		st.Label, st.ImageURL, st.Width, st.Height, st.DefaultScale, st.DefaultTiltDeg, st.SortOrder, st.ID,
	)
	if err != nil {
		return fmt.Errorf("update sticker: %w", err)
	}
	affected, err := res.RowsAffected()
	if err != nil {
		return fmt.Errorf("update sticker rows affected: %w", err)
	}
	if affected == 0 {
		return ErrNotFound
	}
	return nil
}

func (s *Store) DeleteSticker(ctx context.Context, id string) error {
	res, err := s.db.ExecContext(ctx, `DELETE FROM stickers WHERE id = $1`, id)
	if err != nil {
		return fmt.Errorf("delete sticker: %w", err)
	}
	affected, err := res.RowsAffected()
	if err != nil {
		return fmt.Errorf("delete sticker rows affected: %w", err)
	}
	if affected == 0 {
		return ErrNotFound
	}
	return nil
}

func (s *Store) ListStickersByPackID(ctx context.Context, packID string) ([]Sticker, error) {
	rows, err := s.db.QueryContext(
		ctx,
		`SELECT id, pack_id, label, image_url, width, height, default_scale, default_tilt_deg, sort_order, created_at
		 FROM stickers
		 WHERE pack_id = $1
		 ORDER BY sort_order ASC, created_at ASC`,
		packID,
	)
	if err != nil {
		return nil, fmt.Errorf("list stickers: %w", err)
	}
	defer rows.Close()

	out := make([]Sticker, 0)
	for rows.Next() {
		var (
			st         Sticker
			createdStr string
		)
		if err := rows.Scan(
			&st.ID, &st.PackID, &st.Label, &st.ImageURL, &st.Width, &st.Height,
			&st.DefaultScale, &st.DefaultTiltDeg, &st.SortOrder, &createdStr,
		); err != nil {
			return nil, fmt.Errorf("scan sticker: %w", err)
		}
		parsed, err := time.Parse(time.RFC3339Nano, createdStr)
		if err != nil {
			return nil, fmt.Errorf("parse sticker created_at: %w", err)
		}
		st.CreatedAt = parsed
		out = append(out, st)
	}
	if err := rows.Err(); err != nil {
		return nil, fmt.Errorf("iterate stickers: %w", err)
	}
	return out, nil
}

// --- Theme Worlds ---

func (s *Store) CreateThemeWorld(ctx context.Context, tw *ThemeWorld) error {
	now := time.Now().UTC()
	if tw.CreatedAt.IsZero() {
		tw.CreatedAt = now
	}
	if tw.UpdatedAt.IsZero() {
		tw.UpdatedAt = now
	}
	if tw.Status == "" {
		tw.Status = StatusDraft
	}
	if len(tw.Config) == 0 {
		tw.Config = json.RawMessage(`{}`)
	}
	_, err := s.db.ExecContext(
		ctx,
		`INSERT INTO theme_worlds (id, slug, name, tagline, status, sort_order, config_json, created_at, updated_at)
		 VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
		tw.ID, tw.Slug, tw.Name, tw.Tagline, tw.Status, tw.SortOrder, string(tw.Config),
		tw.CreatedAt.UTC().Format(time.RFC3339Nano),
		tw.UpdatedAt.UTC().Format(time.RFC3339Nano),
	)
	if err != nil {
		if isUniqueConstraintErr(err) {
			return fmt.Errorf("theme world slug %q: %w", tw.Slug, ErrConflict)
		}
		return fmt.Errorf("insert theme world: %w", err)
	}
	return nil
}

func (s *Store) UpdateThemeWorld(ctx context.Context, tw *ThemeWorld) error {
	tw.UpdatedAt = time.Now().UTC()
	if len(tw.Config) == 0 {
		tw.Config = json.RawMessage(`{}`)
	}
	res, err := s.db.ExecContext(
		ctx,
		`UPDATE theme_worlds
		 SET slug = $1, name = $2, tagline = $3, status = $4, sort_order = $5, config_json = $6, updated_at = $7
		 WHERE id = $8`,
		tw.Slug, tw.Name, tw.Tagline, tw.Status, tw.SortOrder, string(tw.Config),
		tw.UpdatedAt.UTC().Format(time.RFC3339Nano),
		tw.ID,
	)
	if err != nil {
		if isUniqueConstraintErr(err) {
			return fmt.Errorf("theme world slug %q: %w", tw.Slug, ErrConflict)
		}
		return fmt.Errorf("update theme world: %w", err)
	}
	affected, err := res.RowsAffected()
	if err != nil {
		return fmt.Errorf("update theme world rows affected: %w", err)
	}
	if affected == 0 {
		return ErrNotFound
	}
	return nil
}

func (s *Store) DeleteThemeWorld(ctx context.Context, id string) error {
	res, err := s.db.ExecContext(ctx, `DELETE FROM theme_worlds WHERE id = $1`, id)
	if err != nil {
		return fmt.Errorf("delete theme world: %w", err)
	}
	affected, err := res.RowsAffected()
	if err != nil {
		return fmt.Errorf("delete theme world rows affected: %w", err)
	}
	if affected == 0 {
		return ErrNotFound
	}
	return nil
}

func (s *Store) GetThemeWorldByID(ctx context.Context, id string) (*ThemeWorld, error) {
	row := s.db.QueryRowContext(
		ctx,
		`SELECT id, slug, name, tagline, status, sort_order, config_json, created_at, updated_at
		 FROM theme_worlds WHERE id = $1`,
		id,
	)
	return scanThemeWorldRow(row)
}

func (s *Store) GetThemeWorldBySlug(ctx context.Context, slug string) (*ThemeWorld, error) {
	row := s.db.QueryRowContext(
		ctx,
		`SELECT id, slug, name, tagline, status, sort_order, config_json, created_at, updated_at
		 FROM theme_worlds WHERE slug = $1`,
		slug,
	)
	return scanThemeWorldRow(row)
}

func (s *Store) ListThemeWorlds(ctx context.Context, publishedOnly bool) ([]ThemeWorld, error) {
	query := `SELECT id, slug, name, tagline, status, sort_order, config_json, created_at, updated_at FROM theme_worlds`
	if publishedOnly {
		query += ` WHERE status = 'published'`
	}
	query += ` ORDER BY sort_order ASC, created_at ASC`

	rows, err := s.db.QueryContext(ctx, query)
	if err != nil {
		return nil, fmt.Errorf("list theme worlds: %w", err)
	}
	defer rows.Close()

	out := make([]ThemeWorld, 0)
	for rows.Next() {
		tw, err := scanThemeWorldRow(rows)
		if err != nil {
			return nil, err
		}
		out = append(out, *tw)
	}
	if err := rows.Err(); err != nil {
		return nil, fmt.Errorf("iterate theme worlds: %w", err)
	}
	return out, nil
}

func scanThemeWorldRow(row rowScanner) (*ThemeWorld, error) {
	var (
		tw         ThemeWorld
		configStr  string
		createdStr string
		updatedStr string
	)
	err := row.Scan(
		&tw.ID, &tw.Slug, &tw.Name, &tw.Tagline, &tw.Status, &tw.SortOrder, &configStr, &createdStr, &updatedStr,
	)
	if errors.Is(err, sql.ErrNoRows) {
		return nil, ErrNotFound
	}
	if err != nil {
		return nil, fmt.Errorf("scan theme world: %w", err)
	}
	tw.Config = json.RawMessage(configStr)
	if tw.CreatedAt, err = time.Parse(time.RFC3339Nano, createdStr); err != nil {
		return nil, fmt.Errorf("parse theme world created_at: %w", err)
	}
	if tw.UpdatedAt, err = time.Parse(time.RFC3339Nano, updatedStr); err != nil {
		return nil, fmt.Errorf("parse theme world updated_at: %w", err)
	}
	return &tw, nil
}

// --- Idempotent Default Seeding ---


