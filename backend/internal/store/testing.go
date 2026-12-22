package store

import (
	"context"
	"crypto/rand"
	"encoding/hex"
	"fmt"
	"os"
	"strings"
	"testing"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/stdlib"
)

const defaultTestDatabaseURL = "postgres://postgres:postgres@127.0.0.1:54322/postgres?sslmode=disable"

// OpenTest creates an isolated temporary PostgreSQL schema for a test, initializes Store
// inside that schema, and registers t.Cleanup to close the store and drop the schema.
// Set TEST_DATABASE_URL to point at a local Supabase (`supabase start`) or Docker Postgres instance.
func OpenTest(t *testing.T) *Store {
	t.Helper()
	st, _, _ := openTestWithSchema(t)
	return st
}

func openTestWithSchema(t *testing.T) (*Store, string, string) {
	t.Helper()

	dsn := strings.TrimSpace(os.Getenv("TEST_DATABASE_URL"))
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
		t.Fatalf("connect to PostgreSQL for tests (set TEST_DATABASE_URL or start local Supabase/Docker Postgres): %v", err)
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

	t.Cleanup(func() {
		_ = st.Close()
		_, _ = adminDB.ExecContext(context.Background(), fmt.Sprintf("DROP SCHEMA IF EXISTS %s CASCADE", schema))
		_ = adminDB.Close()
	})

	return st, dsn, schema
}
