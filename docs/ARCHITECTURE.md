# Architecture and migration

| Location | Responsibility |
|---|---|
| `src/pages/`, `src/layouts/` | Static HTML routes, shared navigation, and page metadata |
| `src/content/`, `src/content.config.ts` | Markdown, colocated article media, and content schemas |
| `src/lib/content.ts` | Publish filtering, reference validation, and article navigation data |
| `src/features/` | Archive, workspace tools, roadmap, and photography interactions |
| `src/data/`, `src/assets/` | Roadmap, gallery metadata, and original photographs |
| `src/styles/` | Prototype colors, layout tokens, and responsive behavior |
| `scripts/`, `tests/` | Content scaffolding, build verification, and regression checks |

The browser can read indexes and complete articles from generated HTML. The compiler resolves Markdown assets, generates heading IDs, and highlights fenced code. The archive preserves selected tags, category, search text, and sort order in the URL. The terminal is a simulated shell that reads the published archive. `ls` lists articles, `find --tag linux` filters by a complete tag, and `use <index>` still opens migrated articles.

The canonical listing is `/blogs/` and articles live at `/blogs/<slug>/`. The site redirects the previous `/research/` listing and article paths, old hash URLs, and direct `/blogs/<index>/` URLs. Old section links map to their new pages, and the build emits compatibility URLs for existing photo and article media. The migration normalized article titles and heading levels, replaced hand-maintained contents lists with generated article navigation, and moved article images beside their Markdown. The résumé page uses the existing external PDF link and factual experience from the repository.

Using URL paths for articles, instead of the prior hash-only application, makes their content and metadata available on an initial request. The static output needs no server-side runtime.

## Roadmap V2

The [roadmap route](../src/pages/roadmap.astro) renders one React island inside the existing workspace layout. Both views use the same [milestone registry](../src/content/roadmap/milestones.yaml), [relationships](../src/content/roadmap/relationships.yaml), and stable IDs. [Layout overrides](../src/content/roadmap/layout.yaml) apply only to the Skill Tree. Optional full Markdown lives under `src/content/roadmap/details/`. The résumé and homepage preview read the same registry, and blog posts derive reciprocal roadmap links from collection metadata and the registry.

| Source | Responsibility |
|---|---|
| `src/data/roadmap/` | YAML schema, ID aliases, chronology, endpoint and cycle validation |
| `src/features/roadmap/geometry.mjs` and `layouts.mjs` | Label measurement, collision checks, Skill Tree placement, quarter and duration placement |
| `src/features/roadmap/temporal.mjs` and `anchors.mjs` | Calendar coordinates, temporal validation, and direction-aware connection ports |
| `src/features/roadmap/routing.mjs` and `corner-rounding.mjs` | Orthogonal route candidates, obstacle checks, and adaptive SVG rendering |
| `src/features/roadmap/model.mjs` | Adjacency, ancestor traversal, filtering, deep-link parsing |
| `src/features/roadmap/RoadmapWorkspace.tsx`, `RoadmapCanvas.tsx`, `MilestoneInspector.tsx` | Viewport and filter controls, SVG, and the inspector |
| `src/lib/roadmap-content.ts` and `src/pages/roadmap/details/[id].json.ts` | Build-time Markdown and on-demand detailed content |
| `src/components/RoadmapPreview.astro` | Static homepage preview using authored anchors |
| `scripts/new-milestone.mjs` and `scripts/benchmark-roadmap.mjs` | Authoring and reproducible geometry measurements |

Astro validates the registry and uses the existing Markdown engine. The new build-time dependencies are `js-yaml` for author-friendly YAML and Fontkit for measuring the same weight and family of Inter used in the SVG. The graph uses the existing React/SVG approach. Fontkit reads the bundled WOFF2 font and caches measured text within the build process. Text that requires a fallback font receives additional width allowance. [Fontkit documentation](https://github.com/foliojs/fontkit)

The Skill Tree reuses authored anchors, then places automatic or conflicting nodes near their expected positions using the progression/prerequisite graph and a spatial index. Layout checks the full label, icon tile, selection ring, and duration footprint. The Timeline centers dated tiles within quarter columns. Its first year is 2023 for the current data, and it renders all four quarters in each displayed year. Year-only entries use a labeled band. Undated milestones use the relative horizontal positions of their Skill Tree tiles in a distinct area at the right. A build after a quarter changes refreshes the current-quarter horizon for ongoing experiences.

Each Timeline row tracks occupied horizontal intervals, including ribbons, labels, and end markers. Milestones are placed in chronological order with stable ties. The packer prefers an available row closest to the aggregate of already placed neighbors. Progression and prerequisite links carry a weight of 4, planned links 1, and related links 0.5. A small row-index penalty favors higher rows when connection costs are similar. The highest label in a row determines the gap needed for the next row. Sequential spans can share a row, and a later span can reuse a row after an earlier duration ends.

The registry compiles optional `timeline.anchors` on the existing milestone entries into endpoint metadata. The anchor stage translates those choices into ports on the ribbon or tile. Layout and relationship IDs stay independent of anchor placement. Routing then tries straight, L-shaped, stepped, and bounded detour candidates. A bottom port sits at the caption’s lower edge. The Timeline weights vertical travel and backward motion more heavily than the Skill Tree. Edge crossings incur a bounded penalty so a long detour does not outweigh a clear short route.

The renderer rounds validated orthogonal corners using the centralized 18-unit radius in `corner-rounding.mjs`. Adjacent segment lengths and obstacle checks reduce each radius as needed. Milestone bodies, selection clearance, and labels block routing. Ribbons reserve placement space and are drawn behind connectors, so an unrelated connection may cross one without acquiring an attachment. A small junction appears only at a configured temporal port. A bounded fallback for dense layouts is dashed and draws beneath opaque tiles and captions.

The Timeline starts in **All connections**, with relationship edges muted against the dates and durations. In both layouts, selecting a milestone lights the visible paths leading to it. A selection can trace related links in either direction and follow progression, prerequisite, and planned progression links back to earlier milestones. **Progression path** shows the highlighted connections alone. **Timeline only** displays the chronology. Node fills and icons retain their status colors during selection. Reduced-motion preferences retain the static highlight.

Both layouts start at the left edge and fit the full graph height at the opening zoom. Additional columns stay accessible through horizontal scrolling. **Fit visible nodes** gives an overview of the filtered graph. The Timeline's sticky header uses the same scaled width as the SVG. At overview zoom below 32 CSS pixels per quarter the header simplifies to years.

The generated roadmap HTML carries both layouts. Filters change visibility while positions stay stable, and the island builds adjacency indexes once for the dataset. Progression and prerequisites contribute ancestors. Associations and planned paths remain available under **Connections**. Both layouts use a native scroll container, and pan and zoom update the viewport on animation frames. React memoizes the SVG scene across viewport changes. The roadmap route alone loads its interactive module. The homepage has a static preview. **Read full details** requests a sanitized JSON document only when expanded. Its result is cached for the current page session, and a failed request can be retried. New documents and geometry are emitted on the next build.

Shared URLs resolve a stable slug or legacy numeric ID, activate the requested layout, and focus the visible milestone. Filter state stays local to the page. Selection and layout changes go into history, and the canonical remains `/roadmap/`. Clipboard failure leaves the canonical shareable address in the address bar. Unsupported native fullscreen falls back to a fixed expanded workspace.

### Migration inventory

This inventory describes the initial migration. The milestone registry contains the dates edited since then.

| Data | Result |
|---|---|
| Milestones | All 18 migrated with titles, descriptions, statuses, skills, and numeric aliases. |
| Relationships | All 19 directed connections migrated. Legacy edges are treated as progression where the original data supplied no more specific type. |
| Skill Tree positions | All 18 authored anchors retained. Agent Breaker and ML Phishing Classifier move in the generated layout when their full footprints overlap. |
| Year-only chronology | CPTC and CCDC use 2024, the earliest documented year in their listed leadership terms. |
| Quarter chronology | SHELF Loading uses 2026-Q1, the published blog’s quarter. Its development interval is unknown. |
| Unknown chronology | The other 15 milestones are in **Undated**. Their original chronology was unspecified. |

### Verification

| Feature | Verified | Scope and limitations |
|---|---|---|
| Migration and validation | Checked all prior records and edges. Tests cover duplicate identifiers, malformed dates, missing detailed documents, unknown endpoints, relationship types, and disallowed cycles. | Chronology is limited to the evidence in the registry. |
| Skill Tree, Timeline, and routing | Checked both production layouts and synthetic graphs, including wrapped labels, crowded quarters, and duration footprints. Browser checks covered four viewport sizes, scrolling, zoom controls, bounds, and reset. | Dense synthetic graphs can require dashed fallback curves. Physical trackpad and touch gestures were outside the browser test environment. |
| Inspector, evidence, and details | Browser checked all three tabs, reciprocal published links, and an isolated authoring fixture with formatted Markdown, a table, a code block, and an optimized image. | The fixture was used for verification of chronology and details because the production registry has no authored detailed documents or ongoing spans. |
| Filters, links, and fullscreen | Browser checked contextual predecessor retention, stable positions, the empty state, legacy alias resolving, Timeline centering, copy feedback, Back and Forward, invalid links, and expanded workspace controls. | Browser verification covered the fixed fullscreen fallback and explicit exit. Native fullscreen behavior depends on browser permissions. |
| Existing pages and SEO | Opened Home, Blogs, Projects, Photography, Résumé, and Contact. Checked the linked blog, photography image load, and terminal commands. Build validation checked links, anchors, canonicals, and sitemap entries across 23 production pages. | Astro and TypeScript provide the configured static checks. |

Run `npm run dev` for local editing, `npm run check` for Astro and TypeScript checks, `npm test` for unit and authoring tests, and `npm run build` for content validation and the checked static build. See the [authoring guide](CONTENT_AUTHORING.md) for copyable examples.

### Performance measurements

These measurements are from the initial Roadmap V2 build, before the connector and duration-bar refinements. The baseline is the working tree immediately before Roadmap V2, with the prior portfolio redesign already applied. Measurements used macOS arm64, Node v26.12.1, and the Codex in-app Chromium browser against localhost production builds. A temporary browser probe measured from navigation start to Astro island hydration and from an input event to the second animation frame. The probe and synthetic content were used only for local verification.

| Production output | Before | Roadmap V2 |
|---|---:|---:|
| Homepage HTML, raw / gzip bytes | 40,346 / 8,514 | 36,888 / 7,608 |
| Roadmap HTML, raw / gzip bytes | 53,300 / 11,067 | 103,095 / 16,153 |
| Roadmap component JS, raw / gzip bytes | 5,689 / 2,374 | 26,223 / 9,205 |
| Roadmap island DOM elements, including SVG | 141 | 431 |

Component JS sizes exclude shared imports, including React. Roadmap HTML includes both sets of geometry. Homepage HTML dropped by 10.6% compressed after replacing the interactive preview with static SVG. Roadmap HTML grew by 46.0% compressed, and the route-specific component added 6,831 compressed bytes.

| Browser measurement | Before | Roadmap V2 |
|---|---:|---:|
| First hydration on a fresh localhost origin | 332.6 ms | 247.3 ms |
| Two repeat navigations on that origin | 23.8–28.7 ms | 24.3–30.2 ms |
| Start node selection to second frame | 24.1 ms | 25.4 ms |
| Category filter to second frame | — | 24.4–30.7 ms |
| Skill Tree to Timeline switch to second frame | — | 27.0–29.3 ms |
| Approximate JS heap on first fresh-origin navigation | 6.3 MB | 16.2 MB |

These are small local samples with variable load timing. Fresh-origin runs avoided cached URL assets, while repeat runs could use the browser cache. The heap counter includes the browser page and is affected by garbage collection. Interpret it as a point-in-time reading. The fresh-origin baseline recorded a 52 ms long task. No long task appeared in the matching V2 sample. At 500 milestones, other browser runs recorded long tasks of 51–80 ms. The 500-node action samples measured 28–40 ms for milestone list selection, 15–19 ms for filtering, and 76–116 ms for switching views. Direct browser drag changed the Skill Tree viewport, and wheel scrolling moved the Timeline continuously with the calendar synchronized. These interaction timings cover desktop browser frame callbacks and simulated input.

| Milestones / edges | Both layouts, median | Tree / Timeline routing, median | Ancestor filter p95 | Tree / Timeline fallback edges | Browser hydration / island elements |
|---|---:|---:|---:|---:|---:|
| 18 / 19 | 0.44 ms | 0.25 / 3.97 ms | 0.010 ms | 0 / 0 | 45 ms / 431 |
| 50 / 58 | 1.30 ms | 17.85 / 55.09 ms | 0.013 ms | 7 / 22 | 67 ms / 1,279 |
| 100 / 118 | 2.35 ms | 66.28 / 171.91 ms | 0.009 ms | 25 / 59 | 52 ms / 2,433 |
| 250 / 302 | 10.49 ms | 378.53 / 661.54 ms | 0.039 ms | 120 / 157 | 98 ms / 5,911 |
| 500 / 606 | 28.79 ms | 1,197.87 / 2,032.19 ms | 0.074 ms | 321 / 298 | 151 ms / 11,697 |

The script times five runs per size and includes 80 model filter and selection operations. The first real-data layout, including font initialization, took 43.0 ms. Model selection p95 was at most 0.003 ms across sizes. The cached layout lookup rounded to 0.001 ms or less, and changing layout in-browser also incurs React and SVG rendering. All five datasets had zero measured tile, label, or duration collisions in both views. The browser column is one cached-eligible navigation per graph size and is separate from the build-time timings.

The current graph and moderate growth fit this approach. Very dense synthetic graphs exposed high fallback counts and larger SVG work during layout switching. The browser still renders all visible nodes. An eventual viewport-windowed renderer or a different edge router would be separate work if the published graph approaches those sizes.

Run the following commands for repeatable geometry, routing, and model benchmarks.

```sh
npm run bench:roadmap
npm run bench:roadmap -- /path/to/baseline-dist /path/to/updated-dist
```

Browser captures include the default layout, Timeline at 2023 and after scrolling, the duration and wrapped-label fixture, category and status filters with connecting milestones, the empty state, the undated area, each inspector tab, fullscreen, and the mobile workspace. Final verification covered approximately 1280 × 800, 1440 × 900, 1920 × 1080, and 390 × 844.

### V2.1 verification and performance

The unrestricted curves in the earlier implementation could exit and re-enter on the same side, producing loops around vertically aligned tiles. The square-routing version then treated entire duration ribbons as obstacles. Its ranking gave avoiding a crossing priority over any cost in distance. The Timeline also placed standalone milestones first and set aside a lower band for each duration group. These choices produced long section-spanning detours and a tall, sparsely occupied chart. V2.1 keeps the orthogonal route, treats ribbons as passive during routing, and reuses rows according to actual interval occupancy.

The previous quarter header disappeared below a fixed 0.62 scale even when each quarter still had enough room for its label. V2.1 bases the display on the scaled quarter width and centers each label over the same quarter geometry used to position tiles and anchors. The sticky header stays aligned as the scroll container moves.

| Real Timeline geometry | Before | V2.1 |
|---|---:|---:|
| Occupied milestone rows | 11 | 6 |
| Canvas height in SVG units | 1,132 | 693 |
| Vertical travel across relationship routes | 5,296 | 963 |
| Orthogonal bends | 29 | 25 |
| Roadmap page HTML gzip bytes | 15,886 | 16,369 |
| Roadmap component gzip bytes | 9,841 | 10,605 |
| Homepage HTML gzip bytes | 7,610 | 7,610 |

The V2.1 benchmark Timeline had one relationship-line crossing and zero node or label intersections across 19 relationships. Corner rounding is checked against the same obstacle geometry as the orthogonal route. Source sizes above exclude shared imports.

The build benchmark ran five repetitions per size on Apple Silicon macOS with Node v26.12.1. Values below are medians in milliseconds. The initial font decode was 74 ms before and 41 ms during the V2.1 comparison run. Temporal port resolution took 0.005 ms for seven real-data anchors and roughly 0.01 ms for 78 stress-fixture anchors. Those anchors were simulated for timing and never added to the live registry.

| Milestones | Layout before → V2.1 | Skill Tree routing before → V2.1 | Timeline routing before → V2.1 |
|---|---:|---:|---:|
| 18 | 0.44 → 0.31 | 2.16 → 0.51 | 5.31 → 2.39 |
| 50 | 1.23 → 1.07 | 18.92 → 11.64 | 73.49 → 20.99 |
| 100 | 2.38 → 2.32 | 47.60 → 32.43 | 192.49 → 76.03 |
| 250 | 9.21 → 10.71 | 166.11 → 136.43 | 742.71 → 431.11 |
| 500 | 28.64 → 33.47 | 407.02 → 370.31 | 2,393.65 → 2,242.62 |

The compact packing increased some layout times at 250 and 500 milestones. Dense synthetic paths still have many edge crossings. The stress fixture has 342 dashed Skill Tree fallbacks, while the Timeline had zero node or label intersections at all measured sizes. This keeps hard obstacle avoidance measurable without promising a crossing-free layout for every possible graph. Browsing uses emitted geometry, so this routing work does not run during interaction.

The local browser probe measured Astro hydration and input to the second animation frame in three runs per build. Medians before and during V2.1 verification were 35.6 → 31.7 ms for hydration, 27.9 → 26.8 ms for selection, 25.4 → 27.0 ms for switching, 23.5 → 23.2 ms for filtering, and 24.9 → 24.5 ms for the zoom button. The first hydration sample was 96.6 → 43.8 ms. These localhost samples share an origin and those first samples do not isolate cold-cache performance. The diagnostic reported no long tasks in these six runs. Approximate heap samples ranged from 14.6 to 20.0 MB before and 14.8 to 24.3 MB in V2.1. Heap garbage collection, sustained scroll frame rate, physical trackpad behavior, and field INP were outside the scope of these measurements.

The final `npm run check` and `npm test` checks passed with 19 tests, zero failures, and zero skips. `astro build --outDir` followed by `node scripts/check-build.mjs <outDir>` validated 23 generated pages. Earlier tests that pinned the former square corners and fixed vertical bands were updated to verify the new geometry. A parallel isolated fixture build briefly contested Vite’s local dependency cache. The sequential retry passed.

Browser checks covered the opening Timeline at scroll position zero, Skill Tree and Timeline fit, all Q1–Q4 labels, quarter alignment after zoom, filtering, relationship visibility, fullscreen, and mobile overflow. The fixture exercised sequential row reuse, overlapping ranges, long labels, same-quarter milestones, both-end temporal anchors, completion anchors, and crossing underlays. The synthetic records and browser probes stayed outside the production build.
