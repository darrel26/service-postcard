# Spec Delta

## Purpose

Enables invitation recipients to respond to both 1-to-1 personal invitations and 1-to-many group invitations, and lets hosts review responses privately using a secret management link without requiring accounts.

## ADDED Requirements

### Requirement: Personal 1-to-1 Invitation Response
For a postcard in `personal` mode, the system SHALL allow the recipient to submit an acceptance or decline response with an optional personal note and display confirmation once submitted.

#### Scenario: Recipient accepts a personal invitation
- **WHEN** a recipient submits an "Accept" response with an optional note on a `personal` postcard
- **THEN** the system stores the response and confirms to the recipient that their reply was sent

### Requirement: Group 1-to-Many RSVP Submission
For a postcard in `group` mode, the system SHALL allow multiple guests to submit their name, an RSVP status (`going`, `maybe`, or `declined`), and an optional short note.

#### Scenario: Guest submits a group RSVP
- **WHEN** a guest enters their name, selects `going`, and submits the RSVP form on a `group` postcard
- **THEN** the system records the guest's RSVP and displays a confirmation state

#### Scenario: Rejecting an invalid RSVP status
- **WHEN** a client submits an RSVP with an unrecognized status value or an empty guest name
- **THEN** the system rejects the request with a validation error and does not record the entry

### Requirement: Token-Authenticated Host Management View
The system SHALL authenticate access to a postcard's host response summary using a cryptographically random host token whose hash is stored at creation time, and SHALL deny access when the token is missing or invalid.

#### Scenario: Host views responses with a valid management link
- **WHEN** a host opens the private management URL containing the valid host token
- **THEN** the system displays the response summary and individual guest notes for that postcard

#### Scenario: Unauthorized access with an invalid management token
- **WHEN** a requester accesses the host management endpoint with a missing or wrong token
- **THEN** the system returns an unauthorized error and exposes no RSVP data
