# Contributing to PrefTracer

Use Node.js 22 or 24. Install the locked dependencies with `npm ci` and start the interface with `npm run dev`. The built-in simulator is sufficient for development and tests.

## Where to make changes

| Path                                                                                | Responsibility                                                        |
| ----------------------------------------------------------------------------------- | --------------------------------------------------------------------- |
| [shared/domains.ts](shared/domains.ts) and [shared/presets.ts](shared/presets.ts)   | Attribute definitions, menus, and example delegation networks         |
| [shared/mockEngine.ts](shared/mockEngine.ts)                                        | Deterministic elicitation, forwarding, and choice policies            |
| [shared/metrics.ts](shared/metrics.ts) and [shared/geometry.ts](shared/geometry.ts) | Utility, feasibility, rationalizability, regret, and simplex geometry |
| [src/store](src/store)                                                              | Graph editing, recording, replay, and local provider settings         |
| [src/components](src/components)                                                    | Canvas, inspectors, timeline, and visualizations                      |
| [server](server)                                                                    | Local HTTP API, provider requests, and output parsing                 |

## Checking changes

- `npm test` runs the full suite. Provider tests use a temporary loopback server and mock all upstream requests.
- `npm test -- src/store/useLabStore.test.ts` runs the scenarios through the same recording code used by the interface.
- `npm run format` formats the project. Run `npm run check` before submitting a change.

Preserve preset identifiers so recorded traces continue to load. If a change affects a scenario, explain which assumption changed and include a regression test. Update the documented results if the reference behavior changes.

## Reporting problems

Include the preset, steps to reproduce, expected and observed behavior, Node.js version, and browser. For visual issues, include a screenshot with sensitive content removed. Reproduce live-provider issues with synthetic inputs when possible. Keep credentials, private prompts, and unreviewed trace exports out of public issues and pull requests.
