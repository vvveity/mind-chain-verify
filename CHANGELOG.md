# Changelog

This project follows [semantic versioning](https://semver.org).

## 1.1.0 (2026-12-22)

- `--json` prints the result as JSON, for scripts and CI.
- `--version`.
- Type definitions for the library.
- [docs/format.md](docs/format.md) describes the format, and `test/vectors.json` has fixed values for other implementations.
- `published-head.json`: a head we published, to compare the live chain with. A GitHub workflow does that once a day.

No rule changed. A chain that passed with 1.0.0 passes with 1.1.0.

## 1.0.0 (2026-12-22)

First release: content hashes, Ed25519 signatures, `did:key`, record order, blocks and merkle roots, and comparison with a saved head.
