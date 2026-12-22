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

func (s *Store) ListFonts(ctx context.Context, publishedOnly bool) (_ []Font, retErr error) {
	ctx, span := startDBSpan(ctx, "ListFonts")
	defer func() { endDBSpan(span, retErr) }()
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

func (s *Store) ListStickerPacks(ctx context.Context, publishedOnly bool) (_ []StickerPack, retErr error) {
	ctx, span := startDBSpan(ctx, "ListStickerPacks")
	defer func() { endDBSpan(span, retErr) }()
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

func (s *Store) GetThemeWorldBySlug(ctx context.Context, slug string) (_ *ThemeWorld, retErr error) {
	ctx, span := startDBSpan(ctx, "GetThemeWorldBySlug")
	defer func() { endDBSpan(span, retErr) }()
	row := s.db.QueryRowContext(
		ctx,
		`SELECT id, slug, name, tagline, status, sort_order, config_json, created_at, updated_at
		 FROM theme_worlds WHERE slug = $1`,
		slug,
	)
	return scanThemeWorldRow(row)
}

func (s *Store) ListThemeWorlds(ctx context.Context, publishedOnly bool) (_ []ThemeWorld, retErr error) {
	ctx, span := startDBSpan(ctx, "ListThemeWorlds")
	defer func() { endDBSpan(span, retErr) }()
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

func (s *Store) seedDefaultCatalog(ctx context.Context) error {
	now := time.Now().UTC().Format(time.RFC3339Nano)

	var fontCount int
	if err := s.db.QueryRowContext(ctx, `SELECT COUNT(*) FROM fonts`).Scan(&fontCount); err != nil {
		return fmt.Errorf("count fonts: %w", err)
	}
	if fontCount == 0 {
		defaultFonts := []Font{
			{
				ID:            "font-serif-editorial",
				Slug:          "serif-editorial",
				Name:          "Editorial Serif",
				Source:        FontSourceGoogle,
				CSSFamily:     "Playfair Display",
				GoogleWeights: json.RawMessage(`[400,600,700]`),
				Status:        StatusPublished,
				SortOrder:     1,
			},
			{
				ID:            "font-handwritten-note",
				Slug:          "handwritten-note",
				Name:          "Handwritten Note",
				Source:        FontSourceGoogle,
				CSSFamily:     "Caveat",
				GoogleWeights: json.RawMessage(`[400,600,700]`),
				Status:        StatusPublished,
				SortOrder:     2,
			},
			{
				ID:            "font-typewriter-postal",
				Slug:          "typewriter-postal",
				Name:          "Postal Typewriter",
				Source:        FontSourceGoogle,
				CSSFamily:     "Special Elite",
				GoogleWeights: json.RawMessage(`[400]`),
				Status:        StatusPublished,
				SortOrder:     3,
			},
			{
				ID:            "font-modern-clean",
				Slug:          "modern-clean",
				Name:          "Modern Clean",
				Source:        FontSourceGoogle,
				CSSFamily:     "Plus Jakarta Sans",
				GoogleWeights: json.RawMessage(`[400,500,600,700]`),
				Status:        StatusPublished,
				SortOrder:     4,
			},
		}
		for _, f := range defaultFonts {
			if _, err := s.db.ExecContext(
				ctx,
				`INSERT INTO fonts (id, slug, name, source, css_family, google_weights_json, file_url, status, sort_order, created_at, updated_at)
				 VALUES ($1, $2, $3, $4, $5, $6, '', $7, $8, $9, $10)
				 ON CONFLICT DO NOTHING`,
				f.ID, f.Slug, f.Name, f.Source, f.CSSFamily, string(f.GoogleWeights), f.Status, f.SortOrder, now, now,
			); err != nil {
				return fmt.Errorf("seed font %s: %w", f.Slug, err)
			}
		}
	}

	var themeCount int
	if err := s.db.QueryRowContext(ctx, `SELECT COUNT(*) FROM theme_worlds`).Scan(&themeCount); err != nil {
		return fmt.Errorf("count theme worlds: %w", err)
	}
	if themeCount == 0 {
		starterThemes := defaultStarterThemeWorlds()
		for _, tw := range starterThemes {
			if _, err := s.db.ExecContext(
				ctx,
				`INSERT INTO theme_worlds (id, slug, name, tagline, status, sort_order, config_json, created_at, updated_at)
				 VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
				 ON CONFLICT DO NOTHING`,
				tw.ID, tw.Slug, tw.Name, tw.Tagline, tw.Status, tw.SortOrder, string(tw.Config), now, now,
			); err != nil {
				return fmt.Errorf("seed theme world %s: %w", tw.Slug, err)
			}
		}
	}

	return nil
}

func defaultStarterThemeWorlds() []ThemeWorld {
	return []ThemeWorld{
		{
			ID:        "theme-vintage-air-mail",
			Slug:      "vintage-air-mail",
			Name:      "Vintage Air Mail",
			Tagline:   "Striped postal edges, typewriter notes, and crisp stamps",
			Status:    StatusPublished,
			SortOrder: 1,
			Config: json.RawMessage(`{
				"surface":{"deskBg":"#efe7da","cardBg":"#fcf9f2","cardBorder":"#d9ccb8","textPrimary":"#2b2119","textMuted":"#6c5b4b","accentColor":"#a8382b","isDark":false},
				"envelope":{"bodyBg":"#f8f4ea","flapBg":"#efe7d6","borderColor":"#c8baa0","sealBg":"#a8382b","sealText":"#fdf7ef","stripeBorder":true},
				"layoutConfig":{"frameShape":"rect","innerBorder":"dashed","photoPlacement":"center","textureOpacity":0.12},
				"fontSlug":"typewriter-postal",
				"featuredPackSlugs":[],
				"labels":{"airMail":"PAR AVION","correspondence":"POST CARD","stampLabel":"STAMP","frontBadge":"AIR MAIL"},
				"ambientEffect":{"kind":"none"},
				"audio":{"kind":"none"},
				"motionMood":"crisp"
			}`),
		},
		{
			ID:        "theme-scrapbook-washi",
			Slug:      "scrapbook-washi",
			Name:      "Scrapbook Washi",
			Tagline:   "Warm kraft stationery taped together with playful keepsakes",
			Status:    StatusPublished,
			SortOrder: 2,
			Config: json.RawMessage(`{
				"surface":{"deskBg":"#e8dcc9","cardBg":"#f5ead6","cardBorder":"#c8b08e","textPrimary":"#2f2419","textMuted":"#6d5841","accentColor":"#b85d38","isDark":false},
				"envelope":{"bodyBg":"#d6b88d","flapBg":"#c9a777","borderColor":"#a8875a","sealBg":"#8a4227","sealText":"#fff5ea","stripeBorder":false},
				"layoutConfig":{"frameShape":"rect","innerBorder":"dashed","photoPlacement":"split","textureOpacity":0.14},
				"fontSlug":"handwritten-note",
				"featuredPackSlugs":[],
				"labels":{"airMail":"KEEPSAKE","correspondence":"SCRAPBOOK NOTE","stampLabel":"TAPE","frontBadge":"HANDMADE"},
				"ambientEffect":{"kind":"none"},
				"audio":{"kind":"none"},
				"motionMood":"playful"
			}`),
		},
		{
			ID:        "theme-midnight-candlelight",
			Slug:      "midnight-candlelight",
			Name:      "Midnight Candlelight",
			Tagline:   "Deep velvet evening stock with gilded wax and gentle motion",
			Status:    StatusPublished,
			SortOrder: 3,
			Config: json.RawMessage(`{
				"surface":{"deskBg":"#151722","cardBg":"#1f2233","cardBorder":"#453d56","textPrimary":"#f7efe0","textMuted":"#c3b7a6","accentColor":"#d9a95c","isDark":true},
				"envelope":{"bodyBg":"#25293f","flapBg":"#1d2033","borderColor":"#5b4f6e","sealBg":"#c99643","sealText":"#1b1610","stripeBorder":false},
				"layoutConfig":{"frameShape":"arch","innerBorder":"double","photoPlacement":"center","textureOpacity":0.15},
				"fontSlug":"serif-editorial",
				"featuredPackSlugs":[],
				"labels":{"airMail":"SOIRÉE","correspondence":"EVENING INVITATION","stampLabel":"RSVP","frontBadge":"AFTER DARK"},
				"ambientEffect":{"kind":"soft-glow","color":"#d9a95c","intensity":0.35},
				"audio":{"kind":"none"},
				"motionMood":"gentle"
			}`),
		},
		{
			ID:        "theme-window-seat-polaroid",
			Slug:      "window-seat-polaroid",
			Name:      "Window Seat Polaroid",
			Tagline:   "Snapshot matte framing with sky linen and bouncy stickers",
			Status:    StatusPublished,
			SortOrder: 4,
			Config: json.RawMessage(`{
				"surface":{"deskBg":"#e4ebf0","cardBg":"#ffffff","cardBorder":"#d4dce2","textPrimary":"#1f2933","textMuted":"#5c6b78","accentColor":"#2f6b8a","isDark":false},
				"envelope":{"bodyBg":"#dce7ef","flapBg":"#cddbe6","borderColor":"#acc2d3","sealBg":"#2f6b8a","sealText":"#f5fbff","stripeBorder":false},
				"layoutConfig":{"frameShape":"polaroid","innerBorder":"none","photoPlacement":"center","textureOpacity":0.08},
				"fontSlug":"handwritten-note",
				"featuredPackSlugs":[],
				"labels":{"airMail":"SNAPSHOT","correspondence":"POSTCARD NOTE","stampLabel":"STAMP","frontBadge":"WINDOW SEAT"},
				"ambientEffect":{"kind":"none"},
				"audio":{"kind":"none"},
				"motionMood":"playful"
			}`),
		},
		{
			ID:        "theme-botanical-pressed",
			Slug:      "botanical-pressed",
			Name:      "Botanical Pressed",
			Tagline:   "Cotton rag paper, sage deckle envelope, and pressed foliage",
			Status:    StatusPublished,
			SortOrder: 5,
			Config: json.RawMessage(`{
				"surface":{"deskBg":"#e6ece4","cardBg":"#fafbf8","cardBorder":"#c4d1bf","textPrimary":"#223026","textMuted":"#566a5c","accentColor":"#486b4e","isDark":false},
				"envelope":{"bodyBg":"#d5e0d1","flapBg":"#c5d3bf","borderColor":"#a3b69c","sealBg":"#486b4e","sealText":"#f7faf6","stripeBorder":false},
				"layoutConfig":{"frameShape":"rect","innerBorder":"botanical","photoPlacement":"center","textureOpacity":0.1},
				"fontSlug":"serif-editorial",
				"featuredPackSlugs":[],
				"labels":{"airMail":"BOTANICAL","correspondence":"GARDEN NOTE","stampLabel":"PRESSED","frontBadge":"FLORA"},
				"ambientEffect":{"kind":"none"},
				"audio":{"kind":"none"},
				"motionMood":"gentle"
			}`),
		},
		{
			ID:        "theme-minimalist-editorial",
			Slug:      "minimalist-editorial",
			Name:      "Minimalist Editorial",
			Tagline:   "Gallery ivory stock with crisp typography and clean geometry",
			Status:    StatusPublished,
			SortOrder: 6,
			Config: json.RawMessage(`{
				"surface":{"deskBg":"#f0eee9","cardBg":"#fffdf9","cardBorder":"#dad4c8","textPrimary":"#1a1917","textMuted":"#66625b","accentColor":"#1a1917","isDark":false},
				"envelope":{"bodyBg":"#f6f3ec","flapBg":"#ece7dc","borderColor":"#d3ccc0","sealBg":"#242220","sealText":"#faf8f4","stripeBorder":false},
				"layoutConfig":{"frameShape":"editorial","innerBorder":"none","photoPlacement":"split","textureOpacity":0.06},
				"fontSlug":"modern-clean",
				"featuredPackSlugs":[],
				"labels":{"airMail":"EDITION","correspondence":"CORRESPONDENCE","stampLabel":"POST","frontBadge":"NO. 01"},
				"ambientEffect":{"kind":"none"},
				"audio":{"kind":"none"},
				"motionMood":"crisp"
			}`),
		},
	}
}
