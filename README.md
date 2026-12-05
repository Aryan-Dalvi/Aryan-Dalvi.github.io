# LePortfolio

Aryan's personal portfolio: a story told through projects, interests and photos.

Built with [Astro](https://astro.build/) as a fully static site. The look is intentionally
bare for now; all styling lives in `src/styles/global.css` so the final design can replace it.

## Run it

```sh
npm install
npm run dev      # http://localhost:4321 (drafts are visible here)
npm run build    # static site in dist/ (drafts are hidden)
```

## Where things go

| What | Where |
| --- | --- |
| Name, headline, links | `src/data/site.ts` |
| Story chapters (the flow of the home page) | `src/content/chapters/*.md`, ordered by `order` |
| Projects | `src/content/projects/*.md`, each points at a `chapter` |
| Interests | `src/content/interests/*.md` (files starting with `_` are ignored) |
| Photos | drop images in `src/assets/photos/<album>/`; captions in `src/data/photos.json` |
| Resume | `public/resume.pdf` |

Every project has a `spark` (the real-world moment that started it) and an `impact`
(what changed for people). Those two fields are what make the site read as a story.
Set `draft: true` on anything not ready to be public.

## Hosting

`wrangler.jsonc` is set up for Cloudflare Workers static assets. Deployment is not wired up
until the hosting option is chosen.
