# Changelog

All notable changes to this integration are documented in this file. The format
follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project
uses [semantic versioning](https://semver.org/).

Describe each change under `## [Unreleased]` as you make it. The Release
workflow moves that section under the version it ships, and the section becomes
the notes of the version's GitHub Release.

## [Unreleased]

## [1.1.1] - 2026-12-24

### Security

- Runtime dependency `ws` updated to 8.23.4 (GHSA-37g9-w4hg-h9qr: memory exhaustion through unbounded automatic pong replies).

### Fixed

- A Nice G.O. server that never answers no longer blocks the integration for up to five minutes: every request now gives up after 15 seconds.

## [1.1.0] - 2026-12-14

### Added

- Nice G.O. cloud connection (e-mail and password, Cognito SRP sign-in, no extra dependency): one Gladys device per garage door, with the door (open / closed, open and close commands) and its light.
- Scene triggers `door_state_changed` and `door_connection_changed`, scene actions `open_door`, `close_door`, `set_light` and `get_door_status`, and the `garage_door` dashboard widget.
- A "Test the connection" button in the configuration, and a refresh interval.
- Documentation and manifest texts in English, French, German and Spanish; a cover image drawn for the integration.

### Changed

- The Gladys integration SDK is already at its latest version (0.16.1): no upgrade was needed.

### Removed

- The demonstration devices, weather provider, scene trigger, action and widget of the template.

[Unreleased]: https://github.com/gboulvin/gladys-nice-g-o/compare/v1.1.1...HEAD
[1.1.1]: https://github.com/gboulvin/gladys-nice-g-o/compare/v1.1.0...v1.1.1
[1.1.0]: https://github.com/gboulvin/gladys-nice-g-o/releases/tag/v1.1.0
