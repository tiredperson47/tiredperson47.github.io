# TiredPerson

Ryan Wong’s research portfolio. Astro generates the site as static HTML. React powers the terminal, quick search, roadmap, and photography controls.

## Development

Requires Node 22.12 or newer.

```sh
npm ci
npm run dev
npm run check
npm test
npm run build
npm run preview
```

## Publishing an article

```sh
npm run new:post -- "Understanding Linux Process Internals"
```

Write in the generated `src/content/research/understanding-linux-process-internals/index.md`. Put images in its `images/` folder and reference them using paths such as `./images/process-layout.png`. Preview drafts locally. Set `draft: false` when the article is ready.

- [Content authoring](docs/CONTENT_AUTHORING.md)
- [Architecture and migration](docs/ARCHITECTURE.md)
- [GitHub Pages deployment](docs/DEPLOYMENT.md)
