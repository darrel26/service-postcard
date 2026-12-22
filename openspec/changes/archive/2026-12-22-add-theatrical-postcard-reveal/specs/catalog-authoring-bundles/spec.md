# Spec Delta: catalog-authoring-bundles

## ADDED Requirements

### Requirement: Portable Reveal Scene Bundle Authoring and Validation
The portable catalog bundle schema (`bundle.json`), offline validator, and Admin API push CLI SHALL support an optional `config.revealScene` block on each Theme World entry — including up to 4 local layer image paths (`./assets/scene/...`) and an optional local reveal SFX path (`./assets/audio/...`) — validating path safety, binary magic bytes, file-size caps, primitive enums, layer limits, and photosensitive flash-rate limits offline, and uploading local scene assets idempotently during push.

#### Scenario: Validating a Theme World bundle with local revealScene assets offline
- **WHEN** an operator runs offline validation (`--validate` or `--dry-run`) on a bundle whose Theme World defines `config.revealScene` with valid PNG/WebP layer paths under `./assets/scene/` and an optional MP3/OGG/M4A SFX under `./assets/audio/`
- **THEN** the validator verifies path safety, image/audio magic bytes, byte caps, supported camera/break/signature primitives, `<= 4` layers, and `<= 3` flashes/sec pacing without making network requests

#### Scenario: Rejecting unsafe or out-of-bounds revealScene bundle definitions
- **WHEN** a bundle's `config.revealScene` specifies more than 4 layers, an unsupported primitive name, a path-traversal asset path, an SVG or oversized layer file, or neon stagger pacing exceeding 3 flashes/sec
- **THEN** offline validation exits non-zero and reports every failing `revealScene` field path

#### Scenario: Pushing a bundle uploads revealScene assets and injects public URLs
- **WHEN** an operator pushes a validated bundle containing local `revealScene` layer images and SFX audio with `POSTCARD_ADMIN_TOKEN`
- **THEN** the CLI uploads each layer image via `/api/v1/admin/uploads/image` and any reveal SFX via `/api/v1/admin/uploads/audio`, replaces local `*Path` fields with returned public `*Url` fields, and upserts the Theme World idempotently by slug
