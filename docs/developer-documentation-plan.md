# OpenHealth developer documentation plan

**Proposed site** [docs.domain.org](https://docs.domain.org/) · English · Fumadocs · Static hosting

The first release should help a developer run OpenHealth locally, build a form module offline, or trace an API request through the codebase. Each path ends with a result the reader can check. The existing German project site and operational manuals stay in place.

## What readers see first

Use the domain root as the documentation home. Open with this copy and three direct links.

> # Develop with OpenHealth
>
> OpenHealth is a self-hosted prototype for managing a healthcare practice. Use synthetic data only. Start with a local demo, create a module without a running server, or explore the REST API.
>
> **Run the demo** — Start the app and check its database connection.  
> **Build your first module** — Create two linked forms and test valid and invalid entries.  
> **Explore REST API v1** — Follow a session from sign-in to a protected request.

Add a short **Contribute to the core** link below the three choices. Show the documented application version, database schema and alpha status near the title. Keep the prototype warning visible on deep links.

## First release navigation

Each row represents one authored page. The last column identifies the material to check when writing or updating it.

| Section | Page and route | Reader outcome | Primary sources |
| --- | --- | --- | --- |
| Get started | Run the demo · `/start/demo/` | Start Compose, check `GET /api/v1/health`, sign in, stop the demo and explain retained data. | [README](../README.md), [demo script](../scripts/demo.mjs), [health handler](../server/app.ts) |
| Get started | Set up local development · `/start/development/` | Run Vite and Express with a separate development database and Keycloak. Distinguish port 5173 from the demo on 5174. | [Development setup](../README.md#entwicklung), [Vite config](../vite.config.ts) |
| Architecture | Follow a request · `/architecture/` | Trace a request from React through Express, session and permission checks to PostgreSQL. Locate shared types and module definitions. | [Server overview](../server/README.md), [app](../server/app.ts), [types](../shared/types.ts) |
| Modules | Build your first module · `/modules/quickstart/` | Generate a module, inspect its rights and fix a failing probe. | [Offline workshop](sdk-werkstatt.md), [SDK tests](../server/sdk-kit.test.ts) |
| Modules | Manifest and probe reference · `/modules/manifest/` | Define fields, references and test cases. Identify the subset the offline SDK accepts. | [Manifest schema](../modules/manifest.schema.json), [probe schema](examples/modulprobe.schema.json), [SDK validation](../scripts/sdk-offline.mjs) |
| Modules | Install and verify access · `/modules/lifecycle/` | Preview a manifest, install it inactive, activate it, test allowed and denied access, then deactivate and check the archive. | [Module guide](../modules/README.md), [catalog](modulkatalog.md) |
| REST API v1 | Sessions and permissions · `/api/sessions/` | Explain Keycloak sign-in, `GET /api/v1/me`, the session cookie and matching `X-OpenHealth-Session` header for protected routes. | [Authentication](../server/auth.ts), [tests](../server/auth.test.ts) |
| REST API v1 | Writes and errors · `/api/writes/` | Handle validation, denied access and a stale appointment revision. Reload and compare before retrying a conflicting change. | [Error handler](../server/app.ts), [appointments](../server/appointments.ts), [pilot contract](../server/openapi-pilot.json) |
| REST API v1 | API reference · `/api/reference/` | Find an operation by method, path or feature, inspect its contract version and identify coverage gaps. | [Contract inventory](../server/README.md), [module contract](../server/openapi-modules.json) |
| Contributing | Test and submit a change · `/contributing/` | Run a build and tests, identify skipped database tests, prepare a regression case and find the private reporting instructions. | [Contribution guide](../CONTRIBUTING.md), [scripts](../package.json), [security policy](../SECURITY.md) |

Defer deployment runbooks, clinical workflows and detailed lab features. Link to relevant German guides with a language label. Keep roadmap proposals out of the API reference.

## Example tutorial to publish first

### Build your first module

Use Node.js 24 in the root of a verified, unpacked OpenHealth SDK. Choose a fresh directory name. This exercise runs offline and needs no database.

```sh
node sdk.cjs diagnose
node sdk.cjs new equipment "Equipment checkout"
node sdk.cjs check equipment
node sdk.cjs probe equipment
```

Open `equipment/manifest.json` and `equipment/probe.json`. The first form records a set of items. The second records its return. The value `{"entry": 1}` points to the first accepted entry. The diagnostic label for that entry is `entries[0]`.

Expect two accepted cases and two rejected cases. A zero item count and an invalid date are deliberate failures. To see how the tool reports an unexpected failure, change `entries[0].values.teile` from `12` to `0` and rerun the probe. Restore `12` and confirm all four expectations pass.

The probe checks local data and reports required permissions. Installation and role assignments are separate steps. Continue to **Install and verify access**.

## English API reference

The repository currently has ten OpenAPI 3.1 files with different release versions. They cover parts of REST API v1. Start with the module catalog and preview so readers can connect the SDK tutorial to the running app.

1. Inventory every `server/openapi-*.json` file. Resolve local cross-file references before rendering. For example, the module contract refers to the pilot contract for `/modules/preview`. Track each group as published, awaiting review or missing a contract.
2. Use the [Fumadocs OpenAPI integration](https://www.fumadocs.dev/docs/next/integrations/openapi) for read-only pages. Generate routes under `/api/reference/<contract>/<operation>/`. Use the operation ID where present and keep an explicit slug map for missing IDs, including the quota contract. Fail on duplicate routes.
3. Keep the pilot, quota and series variants of `POST /modules/{id}/patients/{patientId}/entries` distinct. Link them from one comparison showing when each payload applies. Preserve the original HTTP path in every example.
4. Maintain reviewed English summaries, schema descriptions and response explanations keyed by source file and JSON pointer. Apply them to a build copy. Flag changed source text for review. Preserve field names, enum values, headers and literal server output. Explain German output in English.
5. Show the contract version, access requirements, request, success response and one relevant failure per operation. Check examples against the implementation and tests. Keep unreviewed groups out of generated navigation and search. Omit the live playground and request proxy. Examples run against the reader's local instance.

## Fumadocs and hosting

Create a sibling project named `developer-docs/` with its own npm lockfile. This keeps the [German website](../website/README.md) independently buildable and leaves `docs/` available to the existing SDK and release scripts.

| Proposed location | Responsibility |
| --- | --- |
| `developer-docs/content/docs/` | English MDX, a root `index.mdx` and ordered `meta.json` files per section. |
| `developer-docs/app/[[...slug]]/page.tsx` | Render the home page and every guide from a single page tree rooted at `/`. Generate all paths at build time. |
| `developer-docs/lib/source.ts` | Assemble authored content and reviewed API pages. Build navigation, canonical URLs and the sitemap from the same routes. |
| `developer-docs/reference/` | Store the contract allowlist, stable slugs, English translations and review status. |
| `developer-docs/scripts/` | Validate input versions, references, examples, links and exported files. |

Use Node.js 24, Next.js App Router, TypeScript, Tailwind CSS and Fumadocs Core, UI and MDX following the [Next.js integration guide](https://www.fumadocs.dev/docs/next/manual-installation). Set the document language to English. Reuse the local OpenHealth mark and Inter font. Provide keyboard search, mobile navigation, a page outline and copyable code. Pair German UI labels with their English meaning on first use.

Configure [static export](https://www.fumadocs.dev/docs/next/deploying/static) with trailing slashes. Generate a [static search index](https://www.fumadocs.dev/docs/headless/search/orama#static-mode) and search it in the browser. Index operation paths and identifiers as well as prose. Keep core instructions readable without JavaScript.

Publish only `developer-docs/out/` to a separate static host with HTTPS and directory indexes. Point the `docs` DNS record at the selected host, set canonical URLs to `https://docs.domain.org/` and verify a direct visit to a nested route. Add links from the German developer page and repository README once the site is live. Keep the previous export available for rollback.

## Delivery and release checks

1. **Working preview.** Build the home page, demo and module quickstart. Test the exported site over HTTP on desktop and mobile. Verify search for `probe.json` and direct navigation to `/modules/quickstart/`.
2. **Developer guides.** Finish the remaining authored pages. Have a new contributor follow the demo and offline paths independently. The demo should return `{"ok":true}` from the health endpoint. The SDK should reproduce the four expected results and the deliberately broken case.
3. **Reference and publication.** Publish the first reviewed operations and the coverage inventory. Check external references between contracts, route uniqueness, links, search results and English copy. Confirm the hosting target and public repository URL before enabling external links. Release after preview review.
4. **Expansion.** Add the remaining contract groups in reviewed batches. Prioritize appointment changes, series and quota examples. Document lab features separately when their behavior and limitations have been verified.

Run a separate documentation CI job on changes to the site or its source inputs. Build from a clean checkout, type-check, execute the SDK tutorial in a temporary directory and inspect the static output for unintended files. Use invented examples only. Exclude local configuration, credentials, backups, logs and real records from pages, downloads and search.

**Version policy.** Start with one current English edition. At planning time the [application](../package.json) is `4.0.0-alpha.1` with [schema 17](roadmap-stand.md), REST v1 and manifest API 1. The [website download](../website/app/entwickler/page.tsx) is SDK `1.4.0-alpha.1`. The [SDK builder](../scripts/sdk-kit.mjs) takes its version from the application. Test the exact artifact linked on the tutorial and display its version independently. Use the example bundled in that kit because the builder adds `explicitAccess: true`. Recheck guides, examples and affected translations in the same change as any contract update.
