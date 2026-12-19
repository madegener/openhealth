# OpenHealth developer documentation

English guides, a German certification handbook and a read-only REST reference for [docs.openhealth.whatifthis.works](https://docs.openhealth.whatifthis.works/). This Next.js project uses Fumadocs Core, UI, MDX and OpenAPI. Its static export runs without a Node server, Keycloak, a database or a search service. The build reads the OpenHealth source checkout.

## Local development

Use Node.js 24, npm, `zip` and `unzip`. Start at the repository root in a clean checkout. The root install supplies the SDK builder. The second install uses the documentation lockfile.

```sh
npm ci
cd developer-docs
npm ci
npm run dev
```

Open [127.0.0.1:3101](http://127.0.0.1:3101/). Guides in `content/docs/` are live during development. Edit section order in `meta.json`. Restart the dev server after changing the contract translations, SDK or version inputs. Keep examples synthetic and match German labels to the current app.

## Export and verify

The [medical interface guide](content/docs/interfaces.mdx) lists seven npm archives. During preparation, `../scripts/interfaces.mjs` builds and tests each package in isolation using the root installation. Only verified archives and their test report enter `public/downloads/`. Keep the package list in the export check and CI matrix in sync with [the library](../packages/README.md). These checks do not publish to the npm registry.

Run inside `developer-docs/`. The build runs `prepare:docs` first. For type checking without a previous build, run `npm run prepare:docs` once.

```sh
npm run build
npm run typecheck
npm run check
python3 -m http.server 3128 --bind 127.0.0.1 --directory out
```

Open [the export](http://127.0.0.1:3128/). Test keyboard search with `probe.json` and `previewManifest`. Follow a result, refresh the deep link and expand its schema. On a narrow viewport open the navigation and use the SDK download. Verify the home page and essential instructions with JavaScript disabled.

With a local Playwright and Chromium installation, run `npm run check:browser` after the build to check the static export. Set `PLAYWRIGHT_MODULE` to an absolute path for a separate installation. The test intercepts requests locally. It checks keyboard search, deep links, schema display, the staff and patient access instructions, mobile navigation, the SDK download and essential text without JavaScript.

The [documentation workflow](../.github/workflows/developer-docs.yml) installs dependencies from both lockfiles. It checks every static article, canonical URL, internal link, fragment, referenced asset and indexed operation. The SDK test extracts the exported ZIP to a temporary directory, runs the equipment tutorial, checks a deliberate failure, restores the passing case and tests both bundled examples. The [group walkthrough](content/docs/modules/reservations.mdx) covers both booking orders, two Academy exercises, access boundaries and update review.

The [document handover](content/docs/api/portfolio.mdx) connects issuer operations to the standalone reader and the local Python receiver. Check its examples against `../shared/portfolio-format.ts` and `../scripts/portfolio_reader.py` when changing the file format. The export checks verify all three links in both directions, required confirmations and the signed response fields.

The [appointment question exercise](content/docs/api/network.mdx) covers the encrypted patient app transfer and manual handover. Review it against `../shared/home-network.ts` and `../server/openapi-network.json`. Check that the delivery page omits staff authentication instructions, both staff operations still require the session, and all three appear in search. Test the distinction between receipt, reply and a clinician’s separate record entry.

The [Home appointment exercise](content/docs/api/household.mdx) separates private arrangements from a request to the practice and a confirmed change. Review the four patient routes and two staff routes against `../server/openapi-household.json` and the file types in `../shared/household-office.ts`. Check the example rule in the extracted SDK using `node sdk.cjs rule beispiele/abfahrtsregel.json`. The export test verifies the reminder count, lack of device calls, rejection of extra fields and the expected access instructions for every route.

The [country profile guide](content/docs/modules/country-profiles.mdx) covers the six synthetic country profiles in the offline SDK, the rule change on 15 January 2027 and the handover to Team C. Run `npm run check` to validate the published ZIP in a fresh directory, including an invalid profile and an invalid upgrade. The separate practice exercise is available from the project website.

The [discharge handover exercise](content/docs/modules/discharge.mdx) follows a synthetic case across six local workspaces. Check its event log, message types, evidence and personal files against `../shared/discharge*.ts`. The exercise has its own offline archive. It adds no REST operations or SDK commands.

## Zertifizierung in Deutschland

Der Bereich [Zertifizierung in Deutschland](content/docs/germany/index.mdx) und die Downloads sind deutschsprachig. Die [Markteinführung](content/docs/germany/market-access.mdx) erklärt, wie eine Variante eingegrenzt und die Einreichung vorbereitet wird. [KBV](content/docs/germany/kbv.mdx), [gematik](content/docs/germany/telematics.mdx) und die [Physiotherapiepraxis](content/docs/germany/physiotherapy.mdx) haben eigene Prüfwege.

Die Reihenfolge und fünf aufklappbaren Gruppen stehen in [meta.json](content/docs/germany/meta.json). Jeder Eintrag zwischen drei Bindestrichen eröffnet eine Gruppe. Bestehende URLs und Prüfkennungen beibehalten. Jede Überschrift der Ebene zwei wird auf der Website zu einem geschlossenen Abschnitt. Den Text davor für Geltungsbereich, Warnungen und direkte Einstiege nutzen. Im Download bleiben die Überschriften normaler Markdown-Text.

Im Deutschland-Index je Kennung einen Abschnitt der dritten Ebene mit Projektstand, Prüffrage, Befund, nächstem Schritt und Fundstellen anlegen. Fundstellen an den geprüften Commit binden. Bei einer neuen Prüfung auch die Versionsangaben, die Gesamtzahlen im Index, die verlinkten Zeilen der HMV-Nachweise und den Stand im Generator aktualisieren. Im Fachkapitel genau eine Nachweiszeile mit verlinkter Kennung, identischem Status, Zeitpunkt, Zuständigkeit und Beleg anlegen. Die formale Entscheidung bleibt von den internen Testergebnissen getrennt.

Die Downloads umfassen das bearbeitbare Prüfregister `germany-pruefregister.csv` (UTF-8 mit BOM, Semikolon), die Vorlage `germany-einreichung.md` und das Handbuch. Der [Generator](scripts/germany.mjs) erzeugt aus der [Prüfmatrix für Muster 13](../docs/heilmittelverordnung-pruefmatrix.md) die Seite `hmv-cases.mdx` und aus allen Kapiteln das Handbuch `downloads/germany-certification.md`. Die erzeugten Dateien nicht von Hand bearbeiten. Nach jeder Änderung an der Matrix oder den Kapiteln `npm run prepare:docs` ausführen und den Export erneut prüfen.

E1 bis E14 verweisen direkt auf zwei mitgelieferte Nachweise. Der Generator verbindet die [Fallnummern und Originalseiten](../docs/dmp-prueffaelle.json) mit dem [geprüften Laufbericht](../docs/dmp-schema-bericht.json) und den Prüfsummen der Schnittstellen. Bei einem Paketwechsel die [Laborprüfung](../docs/dmp.md) wiederholen, Originalseiten und bedingte Fälle neu prüfen und die Nachweise abgleichen. Nur das leere Protokoll und technische Prüfsummen veröffentlichen.

Vor Veröffentlichung Rechtsstand, Verfahrensversionen, Fristen, Gebühren und Originalquellen fachlich gegenprüfen. Die automatisierten Tests prüfen Zuordnung, Links, Suche und Bedienung. Ausgefüllte Nachweise und Daten einzelner Standorte bleiben außerhalb des öffentlichen Repositorys und des Downloads.

## Reference maintenance

- The allowlist is the set of `reference/openapi-*.json` files. Each mirrors a source filename in `../server/` and maps JSON pointers to English copy. Keep literal enum values, identifiers, HTTP paths and German server output intact. The original OpenAPI files stay unchanged.
- Compare changed operations with the corresponding router, shared types and tests. Update the English pointers, including nested schema and response descriptions. The build rejects unreviewed contracts, missing translations, unknown or cyclic references, duplicate slugs and operation count drift.
- After review, update the file's `hash` with the SHA-256 of the parsed contract serialized by `JSON.stringify`. From here, this command prints the digest for the modules contract.

```sh
node -e "const c=require('../server/openapi-modules.json'); console.log(require('node:crypto').createHash('sha256').update(JSON.stringify(c)).digest('hex'))"
```

- `scripts/prepare.mjs` resolves local references, skips path aliases and generates pages through Fumadocs OpenAPI. Keep the inventory counts in the script and [reference overview](content/docs/api/reference/index.mdx) in sync. The module preview belongs to the pilot contract. Keep the three entry variants and the five mapped quota slugs stable. Reservation feedback uses the generic entry variant. `lib/source.ts` combines operation pages with MDX for the sidebar, page routes, search and sitemap.
- The [SDK builder](../scripts/sdk-kit.mjs) generates a fresh kit from the application sources. Only its inventory and checksums enter the ZIP. Review the application and schema version assertions on upgrades, remove obsolete generated archives from `public/downloads/` and check the new tutorial output. For the current release compare the generated archive byte for byte with the SDK download in `../website/public/`.

## Publication

The target origin lives in `lib/source.ts`. Deploy **only the contents of `out/`** at the domain root. Enable HTTPS, directory indexes, `404.html` for unknown routes and case-sensitive paths. Preserve the Next.js `.txt` files, `_next/` assets, `search.json`, `downloads/` and `sitemap.xml`. Publish the entire export together and keep the previous one for rollback.

After choosing a static host, configure the `docs` DNS record and verify a direct visit to `/api/reference/pilot/previewManifest/`. Check the SDK archive against the published digest. Enable the link from the German site by setting `OPENHEALTH_DOCS_URL=https://docs.openhealth.whatifthis.works/` during its build. No credentials, project backups, demo configuration or hosting configuration are required in the export.
