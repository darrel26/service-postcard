# auth-rbac Specification

## Purpose

Enforces Clerk-backed authentication and role-based access control across the frontend and backend for the admin, partyholder, and anonymous attender personas.

## Requirements

### Requirement: Three-Persona Role-Based Access Control
The system SHALL enforce role-based access across three personas: `admin` (full access to the entire application including backoffice routes and all postcards), `partyholder` (any signed-in user able to create postcards and manage their own postcards), and anonymous `attender` (public access to view published postcards and submit RSVPs).

#### Scenario: Anonymous visitor redirected when accessing protected studio routes
- **WHEN** an unauthenticated visitor navigates to `/create`, `/dashboard`, or `/admin`
- **THEN** the system redirects them to the sign-in flow and does not grant access to protected functionality

#### Scenario: Partyholder denied access to admin backoffice
- **WHEN** a signed-in user without the `admin` role navigates to `/admin` or calls `/api/v1/admin/*`
- **THEN** the system denies access with a forbidden error (`403`)

#### Scenario: Admin accesses backoffice and partyholder routes
- **WHEN** a signed-in user with the `admin` role accesses `/admin`, `/create`, `/dashboard`, or any `/api/v1/admin/*` endpoint
- **THEN** the system grants full access to backoffice management and all postcard operations

#### Scenario: Attender views postcard and submits RSVP without signing in
- **WHEN** an unauthenticated attender opens `/p/{slug}` and submits an RSVP
- **THEN** the system serves the postcard and records the RSVP without requiring authentication

### Requirement: Stateless Backend JWT Verification
The backend API SHALL verify bearer session JWTs locally against the configured Clerk JWKS endpoint, extract the authenticated subject (`sub`) and role claim, and reject missing, expired, or invalidly signed tokens on protected endpoints with `401 Unauthorized`.

#### Scenario: Protected API rejects invalid bearer token
- **WHEN** a client calls `POST /api/v1/postcards` or `/api/v1/admin/*` with a missing, malformed, or expired bearer token
- **THEN** the backend rejects the request with `401 Unauthorized` before executing handler logic

#### Scenario: Backend authorizes admin mutation with valid admin JWT
- **WHEN** a client calls `/api/v1/admin/*` with a valid Clerk JWT whose role claim is `admin`
- **THEN** the backend authenticates the request and executes the admin operation
