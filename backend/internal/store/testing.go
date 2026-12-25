package store

import (
	"context"
	"crypto/rand"
	"encoding/hex"
	"fmt"
	"os"
	"path/filepath"
	"sort"
	"strings"
	"testing"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/stdlib"
)

const defaultTestDatabaseURL = "postgres://postgres:postgres@127.0.0.1:54322/postgres?sslmode=disable"

// OpenTest creates an isolated temporary schema in Supabase (`supabase start` or
// TEST_DATABASE_URL), applies the canonical SQL migrations from
// supabase-db/service-postcard/migrations/, and drops the schema on cleanup.
func OpenTest(t *testing.T) *Store {
	t.Helper()
	st, _, _ := openTestWithSchema(t)
	return st
}

func openTestWithSchema(t *testing.T) (*Store, string, string) {
	t.Helper()

	explicitDSN := strings.TrimSpace(os.Getenv("TEST_DATABASE_URL"))
	dsn := explicitDSN
	if dsn == "" {
		dsn = defaultTestDatabaseURL
	}

	connCfg, err := pgx.ParseConfig(dsn)
	if err != nil {
		t.Fatalf("parse TEST_DATABASE_URL: %v", err)
	}
	connCfg.DefaultQueryExecMode = pgx.QueryExecModeSimpleProtocol

	adminDB := stdlib.OpenDB(*connCfg)
	ctx := context.Background()
	if err := adminDB.PingContext(ctx); err != nil {
		_ = adminDB.Close()
		if explicitDSN == "" {
			t.Skipf("skipping Supabase integration test (start Supabase with `supabase start` or set TEST_DATABASE_URL): %v", err)
		}
		t.Fatalf("connect to Supabase PostgreSQL for tests: %v", err)
	}

	var rnd [8]byte
	if _, err := rand.Read(rnd[:]); err != nil {
		_ = adminDB.Close()
		t.Fatalf("generate test schema name: %v", err)
	}
	schema := "test_" + hex.EncodeToString(rnd[:])

	if _, err := adminDB.ExecContext(ctx, fmt.Sprintf("CREATE SCHEMA %s", schema)); err != nil {
		_ = adminDB.Close()
		t.Fatalf("create test schema %s: %v", schema, err)
	}

	st, err := openWithSearchPath(ctx, dsn, schema)
	if err != nil {
		_, _ = adminDB.ExecContext(ctx, fmt.Sprintf("DROP SCHEMA IF EXISTS %s CASCADE", schema))
		_ = adminDB.Close()
		t.Fatalf("open test store in schema %s: %v", schema, err)
	}

	if err := applyTestMigrations(ctx, st); err != nil {
		_ = st.Close()
		_, _ = adminDB.ExecContext(ctx, fmt.Sprintf("DROP SCHEMA IF EXISTS %s CASCADE", schema))
		_ = adminDB.Close()
		t.Fatalf("apply supabase-db migrations in schema %s: %v", schema, err)
	}

	t.Cleanup(func() {
		_ = st.Close()
		_, _ = adminDB.ExecContext(context.Background(), fmt.Sprintf("DROP SCHEMA IF EXISTS %s CASCADE", schema))
		_ = adminDB.Close()
	})

	return st, dsn, schema
}

func applyTestMigrations(ctx context.Context, st *Store) error {
	migrationsDir := findMigrationsDir()
	entries, err := os.ReadDir(migrationsDir)
	if err != nil {
		return fmt.Errorf("read migrations dir %q: %w", migrationsDir, err)
	}
	var files []string
	for _, e := range entries {
		if !e.IsDir() && strings.HasSuffix(e.Name(), ".sql") {
			files = append(files, e.Name())
		}
	}
	sort.Strings(files)
	for _, name := range files {
		sqlBytes, err := os.ReadFile(filepath.Join(migrationsDir, name))
		if err != nil {
			return fmt.Errorf("read migration %s: %w", name, err)
		}
		if _, err := st.db.ExecContext(ctx, string(sqlBytes)); err != nil {
			return fmt.Errorf("exec migration %s: %w", name, err)
		}
	}
	return nil
}

func findMigrationsDir() string {
	dir, err := os.Getwd()
	if err != nil {
		return filepath.Join("..", "..", "..", "supabase-db", "service-postcard", "migrations")
	}
	for {
		candidate := filepath.Join(dir, "supabase-db", "service-postcard", "migrations")
		if info, err := os.Stat(candidate); err == nil && info.IsDir() {
			return candidate
		}
		parent := filepath.Dir(dir)
		if parent == dir {
			return filepath.Join("..", "..", "..", "supabase-db", "service-postcard", "migrations")
		}
		dir = parent
	}
}
