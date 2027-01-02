# CEDAR OpenView

[![CI](https://github.com/metadatacenter/cedar-openview/actions/workflows/ci.yml/badge.svg?branch=develop)](https://github.com/metadatacenter/cedar-openview/actions/workflows/ci.yml)

CEDAR OpenView is the Angular frontend application for public, read-only viewing of open CEDAR
templates, elements, fields, value constraints, and metadata instances. It runs on port 4220 in
local development. General CEDAR documentation is at
[metadatacenter.org](https://metadatacenter.org/) and
[CEDAR Documentation](https://metadatacenter.readthedocs.io/en/latest/).

## Repository Layout

- `cedar-openview-src/` — Angular application source (edit and build here)
- `cedar-openview-dist/` — Built distribution package populated by releases
- `browser/` — Playwright browser, accessibility, and layout-resilience tests

## Development

Use the Node version pinned in CEDAR's toolchain manifest (currently Node 26.15.1). From a
configured CEDAR workspace, build, check, and run the frontend stack with `cedarcli`:

```bash
cedarcli build frontends
cedarcli test frontends
```

To work on this application directly, navigate to `cedar-openview-src`:

```bash
cd cedar-openview-src
npm ci
ng serve            # http://localhost:4220/
ng build            # outputs to dist/
ng test             # Vitest unit tests in headless Chromium
```

See [`cedar-openview-src/README.md`](cedar-openview-src/README.md) for browser, accessibility,
and layout-resilience test details. Setup, toolchain, and reactor instructions are maintained in the
[CEDAR frontend runbook](https://github.com/metadatacenter/cedar-development/blob/develop/ops/FRONTEND-RUNBOOK.md).

## Questions

If you have questions about this repository, please subscribe to the
[CEDAR Developer Support mailing list](https://mailman.stanford.edu/mailman/listinfo/cedar-developers).
After subscribing, send messages to cedar-developers at lists.stanford.edu.
