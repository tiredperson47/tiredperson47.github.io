# Editing the TiredPerson website

## Quick Commands
### Create blog: 
npm run new:post -- "Article title"

### Create node: 
npm run new:milestone -- "Name" --type research
- Add `--details` for markdown file.
- `milestone`, `competition`, `certification`, `organization`, `employment`, `project`, `research`, `training`, `education`, or `lab`

### Create new image:
{
  "id": x,
  "title": "x",
  "url": "/artifacts/name.jpg",
  "description": "x",
  "camera": "x",
  "settings": "ISO 100, f/1.8, 1/60s",
  "rating": 4,
  "tags": ["landscape"],
  "width": x,
  "height": x
}


## Previewing the site

Run these commands from the repository root. Install dependencies with `npm ci` when setting up the project or after a lockfile change.

```sh
npm run dev
```

Open the local address printed by Astro. This mode lets you preview drafts and see edits as you save them. The Astro toolbar is enabled by default in development. To see the same build that visitors will receive, run `npm run build` followed by `npm run preview`. To hide the toolbar in your local development environment, run `npx astro preferences disable devToolbar`. [Astro dev toolbar documentation](https://docs.astro.build/en/guides/dev-toolbar/)

## Templates, headings, and terminal text

Edit the HTML-like `*.astro` templates under `src/pages/` and `src/layouts/`. Astro generates the deployable HTML in `dist/` when you build.

- The shared header, including the TiredPerson home link, lives in [WorkspaceLayout.astro](../src/layouts/WorkspaceLayout.astro). Edit the sidebar’s labels in the `navigation` array in [site.mjs](../src/config/site.mjs).
- Edit page headings inside `<h1>` and section headings inside `<h2>` in the page templates. The `title` passed to `WorkspaceLayout` sets the browser tab title. A blog post gets its heading from the `title` field in its `index.md`.
- Edit “Type help to get started.” in the `initialOutput` array in [WorkspaceTools.tsx](../src/features/workspace/WorkspaceTools.tsx). The commands and descriptions displayed by `help` are in the `usage` object in [commands.mjs](../src/features/terminal/commands.mjs).

## Where to edit each page

| Page                | Content to edit                    |
| ------------------- |----------------------------------- |
| Overview / About Me | [Site profile](../src/config/site.mjs) for the bio, name, specialty, and interests. [Homepage template](../src/pages/index.astro) for layout and section headings.               |
| Blogs               | [Blog folders](../src/content/research) for post content. [Blogs template](../src/pages/blogs/index.astro) for the listing. The public listing is `/blogs/`.  |
| Photography         | [Photography template](../src/pages/photography.astro) for headings. [Gallery metadata](../src/data/photography/gallery.json) and [original photos](../src/assets/photography) for the gallery. |
| Résumé              | [Résumé template](../src/pages/resume.astro) for section headings. [Site profile](../src/config/site.mjs) for the PDF URL. [Roadmap milestones](../src/content/roadmap/milestones.yaml) for the experience, training, and certifications. |
| Roadmap             | [Roadmap template](../src/pages/roadmap.astro) for the page heading. [Milestones](../src/content/roadmap/milestones.yaml), [relationships](../src/content/roadmap/relationships.yaml), and [optional positions](../src/content/roadmap/layout.yaml). |
| Contact             | [Site profile](../src/config/site.mjs) for link labels and URLs. [Contact template](../src/pages/contact.astro) for the introductory text.                                       |

## About Me and persona

Edit `profile.intro` in `src/config/site.mjs` to change the homepage bio. Use `profile.name`, `profile.specialty`, and `profile.interests` for the name, heading above your name, and topic list. The terminal’s `whoami` command also uses the profile.

Replace `src/assets/branding/sleepy-bao.png` to update the Overview portrait. Its alt text is in `src/pages/index.astro`. The header icon and favicon share `src/assets/branding/tired-bao.png`.

## Blogs

Run `npm run new:post -- "Article title"` from the repository root to start a blog post or a project write-up. The command creates one folder under `src/content/research/` containing `index.md` and `images/`. Add `--slug alternative-slug` after the title to choose the public URL. The command refuses to overwrite an existing folder.

Fill in `description`, confirm `publishedAt` and `category`, and add lowercase hyphen-separated `tags`. Categories are `security-research`, `lab-writeup`, `competition`, `writeup`, `engineering`, and `notes`. Start top-level sections at heading level two because the reader supplies the title.

```markdown
---
title: "Understanding Linux Process Internals"
slug: linux-process-internals
description: "Notes on process creation and memory layout."
publishedAt: "2026-12-10"
category: security-research
tags: [linux, process-internals]
difficulty: intermediate
featured: false
draft: true
---

## Introduction

![Process layout](./images/process-layout.png)
```

Run `npm run dev` and open the printed article path. When ready, set `draft: false` and run `npm run build`. The Blogs page, terminal, command palette, RSS, and sitemap read from the same collection. Local drafts are visible in development. Draft files in a public repository are publicly readable.

Optional fields include `updatedAt`, `author`, `coverImage`, `socialImage`, `relatedPosts` (article slugs), `roadmapNodes` (milestone IDs), `prerequisites`, `seoTitle`, and `seoDescription`. Preserve a published slug to keep inbound links valid.

Set `featured: true` to make a post eligible for the homepage’s Featured research section. The optional terminal can list posts with `ls`, find a specific tag with `find --tag linux`, or open a post with `open <slug>`.

### Quote blocks

Start a line with `>` to make a quote block. End a quoted line with a backslash to start the next line inside the same quote.

```markdown
> First line of the quote.\
> Second line of the quote.
```

### Code blocks

Regular Markdown code blocks stay open. Add `collapse` after the language on the opening fence to make a block start closed. Add `caption="…"` to label it. A collapsed block without a caption displays “Code block.” Use `text` for plain text.

````markdown
```text collapse caption="Full terminal output"
Paste long output here.
```
````

Readers can use the copy icon on either kind of block, including while a block is closed. The same Markdown works in roadmap descriptions and detail documents.

## Photography

1. Copy the original into `src/assets/photography/` and use a distinct filename such as `foggy-coast.jpg`.
2. Add a record to the array in `src/data/photography/gallery.json`. Pick an unused integer ID and match the filename exactly in `url`, including capitalization. The order of these records sets the gallery’s order.
3. Fill in the photo’s metadata. Use the pixel dimensions as displayed, swapping width and height for a photo whose EXIF rotation makes it portrait. On macOS, run `sips -g pixelWidth -g pixelHeight src/assets/photography/foggy-coast.jpg` to inspect the pixel dimensions.
4. Open Photography in the preview and click the photo to confirm it loads in the viewer. Astro generates both display sizes from the original.

```json
{
  "id": 15,
  "title": "Foggy Coast",
  "url": "/artifacts/foggy-coast.jpg",
  "description": "Fog rolling in over the coast.",
  "camera": "iPhone 13 Pro",
  "settings": "ISO 32, f/1.5",
  "rating": 4,
  "tags": ["landscape"],
  "width": 4032,
  "height": 3024
}
```

Use an empty string for any camera information you want to omit. The rating filter uses whole numbers from 1 through 5.

## Résumé

To replace the PDF, set `profile.resume` in `src/config/site.mjs` to the new share URL. The **Open résumé (PDF)** button on the Résumé page reads this field.

To add public experience to the page, add an `employment` or `organization` milestone and fill in its `title` and `description`. The page lists experience in reverse order from the milestone file. A `certification` with `status: completed` appears under Training and certifications.

## Roadmap

Run either command from the repository root.

```sh
npm run new:milestone -- "Systems Reading Group" --type organization
npm run new:milestone -- "Teach a Workshop" --details --type project
```

Each command appends a draft to [milestones.yaml](../src/content/roadmap/milestones.yaml). The second also creates `src/content/roadmap/details/teach-a-workshop.md`. Use `--id workshop` if you need a custom ID, and `--status planned` if you know the status. Keep a published ID stable so existing share links work.

Edit the new entry in place. You can also append a record by hand.

```yaml
- id: teach-a-workshop
  title: Teach a Workshop
  shortLabel: Workshop
  type: project
  status: planned
  categories: [education, community]
  timeline: null
  skills: [Technical writing, Public speaking]
  description: |
    Prepare a **hands-on** session and publish the [slides](https://example.com/slides).

    - Create the exercises.
    - Invite participants.
  details: details/teach-a-workshop.md
  draft: true
```

- `type` sets the icon and identifies what the milestone represents. Use `milestone`, `competition`, `certification`, `organization`, `employment`, `project`, `research`, `training`, `education`, or `lab`.
- `categories` take any lowercase hyphen-separated labels. Multiple categories let one milestone appear under several filters.
- `status` accepts `completed`, `in-progress`, `planned`, or `inactive`. Set it before publishing. Omit `shortLabel` to let the graph wrap the full title.
- `description` supports Markdown paragraphs, links, lists, and inline formatting. Put longer explanations, images, tables, and fenced code in a file under `details/`. Store images with the detailed document, such as `details/images/workshop-diagram.png`. Use relative Markdown image links and include alt text.

A detailed Markdown document can use a fenced block and a local image.

````markdown
## Background

![Workshop flow](./images/workshop-diagram.png)

```text
Step 1: Read the example.
Step 2: Explain what changed.
```
````

### Dates and extended experiences

Use **one** of the following `timeline` forms. The quarter comes from your records. A quarter used to mark publication can carry a `note` explaining that distinction.

| What you know | Add to the milestone |
|---|---|
| Exact quarter | `timeline: { quarter: 2025-Q3 }` |
| Approximate quarter | `timeline: { quarter: 2025-Q3, approximate: true, note: "Based on the event program." }` |
| Year only | `timeline: { year: 2025 }` |
| Unknown chronology | `timeline: null`, or omit the field |
| Start and end quarters | `timeline: { start: 2025-Q3, end: 2026-Q1 }` |
| Ongoing since a known quarter | `timeline: { start: 2025-Q3, end: ongoing }` and `status: in-progress` |
| Known start and unknown end | `timeline: { start: 2025-Q3, end: null }` |

The Timeline puts each dated tile inside its quarter. A duration bar with a known end finishes with a dot, and an ongoing bar has a dashed outline and arrow. A known start with an unknown end displays a single tile. Year-only dates get a band across the documented year. Undated milestones stay selectable in **Undated** at the right edge. Connected milestones share a row wherever their full labels and duration spans leave room. When a duration ends, later milestones can reuse the row.

### Connections, evidence, and positions

Append a record to [relationships.yaml](../src/content/roadmap/relationships.yaml) using IDs from the milestone registry.

```yaml
- source: systems-reading-group
  target: teach-a-workshop
  type: progression
```

Use `progression` for actual sequence, `prerequisite` for a dependency, `related` for a two-way association, and `planned-progression` for a proposed next step. A milestone can have several connections, including several prerequisites.

#### Timeline anchors

Keep the relationship in [relationships.yaml](../src/content/roadmap/relationships.yaml). To change where that relationship meets an experience on the Timeline, edit the experience’s existing `timeline` block in [milestones.yaml](../src/content/roadmap/milestones.yaml). Use `to` on the relationship’s source milestone and `from` on its target milestone. Add `type` if the same ordered pair has more than one relationship.

```yaml
timeline:
  start: 2023-Q3
  end: 2026-Q1
  anchors:
    - to: ncae-cybergames
      at: target-quarter
```

This example edits the SWIFT record and uses the quarter NCAE Cybergames started. To attach the same relationship to the beginning of NCAE Cybergames on the other side, add this entry under that milestone’s own `timeline.anchors` list.

```yaml
- from: swift
  at: start
```

| `at` value | Where the connector attaches |
|---|---|
| Omitted anchor entry or `node` | The primary milestone tile |
| `start` | The starting edge of the duration ribbon beside the tile |
| `end` | The ribbon’s known completion boundary, near the end of the inclusive end quarter |
| `2025-Q2` | The center of that exact quarter within the experience |
| `target-quarter` on a `to` entry | The target milestone’s quarter or the start quarter of its experience |
| `source-quarter` on a `from` entry | The source milestone’s quarter or the start quarter of its experience |

An explicit quarter must fall inside the authored range. Ongoing ranges support anchors through the current build quarter and have no completion anchor. Relative anchors use the opposite milestone’s authored date independently of its own attachment settings. If the opposite date is unknown, year-only, or outside your experience, the build warns and uses the primary tile. An explicit quarter outside the range, an unavailable start or end, or an anchor for a missing relationship produces a validation error. Run `npm run build` to validate these entries. Temporal anchors leave the Skill Tree relationships and inspector identities intact.

To attach a blog post from the milestone, add `relatedPosts: [shelf-loading]` using the post’s public slug. You can also add `roadmapNodes: [teach-a-workshop]` to the post’s frontmatter using the milestone ID. Either declaration makes the link appear in both places when both items are published. For an external resource, add `links: [{ label: Slides, href: "https://example.com/slides" }]`.

New milestones get automatic positions. To suggest a manual position in the Skill Tree, add the following entry **under** the existing `skillTree:` key in [layout.yaml](../src/content/roadmap/layout.yaml). The builder can move a conflicting position slightly to make room for another label.

```yaml
  teach-a-workshop: { x: 750, y: 330 }
```

Start `npm run dev` and open `/roadmap/?node=teach-a-workshop` to preview. Set a status and remove `draft: true` when the entry is ready, then run `npm run check`, `npm test`, and `npm run build`. A draft stays out of the production build. Anyone with repository access can still read its source.

### Using the roadmap

- Both layouts start at the left and fit every row vertically. Use the wheel, a horizontal swipe, or drag to see more of the **Skill Tree** or advance through quarters in the **Timeline**.
- Use **+** and **−** to zoom, or use Ctrl + scroll or a compatible trackpad pinch over the graph. **Reset view** restores the current layout’s starting viewport. **Fit visible nodes** frames the filtered graph within a readable zoom range.
- Select multiple categories or statuses to match any value within each group. When both groups are active, a milestone must match both. **Show connecting milestones** includes genuine predecessors so you can see how matches connect.
- Select a node or use the milestone list. The inspector has **Overview**, **Research**, and **Connections** tabs. Use its link icon to share that milestone. **Fullscreen** expands the whole workspace. Escape or **Exit fullscreen** returns to the page.
- The Timeline opens in **All connections**. Selecting a milestone lights the progression, prerequisites, planned progression, and related links that lead to it. Choose **Progression path** to show the highlighted connections, or **Timeline only** for dates and durations. A small junction marks a deliberate attachment to a duration. Selecting the junction opens the experience’s inspector.

## Contact

Add or edit a `{ label: 'Profile name', href: 'https://example.com/your-profile' }` entry in `profile.links` in `src/config/site.mjs`. The Contact page lists those links in order. The footer shows the first two.

## Checking and publishing

Run `npm run check`, `npm test`, and `npm run build` before publishing. See the [deployment guide](DEPLOYMENT.md) for the GitHub Pages workflow.
