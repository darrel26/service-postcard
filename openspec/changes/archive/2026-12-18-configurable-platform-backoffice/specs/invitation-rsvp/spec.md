## MODIFIED Requirements

### Requirement: Token-Authenticated Host Management View
The system SHALL authenticate access to a postcard's host response summary either via a valid Clerk session belonging to the postcard's owner (`owner_user_id`) or an `admin` user, OR via a valid cryptographically random legacy host token whose hash is stored at creation time, and SHALL deny access when neither valid credential is provided.

#### Scenario: Signed-in partyholder views responses for their own postcard
- **WHEN** the signed-in partyholder who created a postcard opens `/manage/{slug}` or calls `GET /api/v1/postcards/{slug}/manage` with their Clerk session
- **THEN** the system displays the response summary and individual guest notes without requiring a query token

#### Scenario: Admin views responses for any postcard
- **WHEN** a signed-in user with the `admin` role opens `/manage/{slug}` for any postcard
- **THEN** the system displays that postcard's response summary and guest notes

#### Scenario: Legacy host views responses with a valid management link
- **WHEN** a host opens a legacy management URL containing the valid host token
- **THEN** the system displays the response summary and individual guest notes for that postcard

#### Scenario: Unauthorized access by another user or with an invalid token
- **WHEN** a requester who is neither the owner nor an admin accesses the host management endpoint without a valid host token
- **THEN** the system returns an unauthorized or forbidden error and exposes no RSVP data

## ADDED Requirements

### Requirement: Partyholder Invitations Dashboard
The system SHALL provide a signed-in dashboard (`/dashboard` and `GET /api/v1/me/postcards`) listing the partyholder's created postcards (or all postcards for an admin) with share links, management links, and RSVP summary counts.

#### Scenario: Partyholder views their created invitations
- **WHEN** a signed-in partyholder opens `/dashboard`
- **THEN** the system lists only the postcards created by that partyholder with their mode, title, creation date, and quick links to share and manage RSVPs
