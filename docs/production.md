# Production Deployment Guide

[To be written: Free-tier production overview aligned with openspec/design.md]

## 1. Production Architecture

[To be written: ASCII diagram of Vercel Hobby + Go API host + SQLite persistent volume + Cloudflare R2]

## 2. Building Production Artifacts

[To be written: Building static Go binary and Next.js production bundle]

## 3. Hosting Setup

### Frontend (`web/`) — Vercel Hobby

[To be written: Root directory, Bun build settings, env vars]

### Backend (`api/`) — Free-Tier Go Host (Render / Koyeb / Fly.io / Oracle Free)

[To be written: Binary/start command, env vars, CORS, persistent disk mount, cold-start note]

## 4. Database Persistence & Backup Caveats

[To be written: SQLite single-instance + WAL + persistent volume, backup commands, future Turso/libSQL note]

## 5. Pre-Launch Checklist

[To be written: Security, CORS, R2 isolated origin, healthz, smoke test]
