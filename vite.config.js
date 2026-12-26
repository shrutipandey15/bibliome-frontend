/// <reference types="vitest" />
import { createServer, defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { writeFileSync, mkdirSync, readFileSync, readdirSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { CONTENT_ROUTES, SITE, urlFor } from "./src/data/pageHtml.js";
import { FAQ } from "./src/data/faq.js";

// One id per build. The running app carries this baked in (see __BUILD_ID__
// below); a slim /version.json carrying the same value is written into the
// build output and served in dev, so a long-lived PWA window can notice it has
// gone stale and reload itself. See src/hooks/useAppUpdate.js.
const BUILD_ID = process.env.BUILD_ID || new Date().toISOString();

function versionManifest() {
  const body = JSON.stringify({ buildId: BUILD_ID }) + "\n";
  const serveVersion = (req, res, next) => {
    if ((req.url || "").split("?")[0] !== "/version.json") return next();
    res.setHeader("Content-Type", "application/json");
    res.setHeader("Cache-Control", "no-store");
    res.end(body);
  };
  let outDir = "dist", building = false;
  return {
    name: "bibliome-version-manifest",
    configResolved(cfg) {
      outDir = cfg.build.outDir;
      building = cfg.command === "build";
    },
    configureServer(server) {
      // Without this the dev-mode watcher's fetch would 404 every poll.
      server.middlewares.use(serveVersion);
    },
    configurePreviewServer(server) {
      server.middlewares.use(serveVersion);
    },
    closeBundle() {
      if (building) writeFileSync(resolve(outDir, "version.json"), body);
    },
  };
}


// ── Prerender the marketing routes ──
//
// nginx serves the same static index.html for every path (try_files $uri $uri/
// /index.html), so before this every route was a blank #root plus a hand-written
// <noscript> — fine for the landing page, useless for ten content pages. The
// answer engines this content is aimed at (GPTBot, ClaudeBot, PerplexityBot) do
// not run JavaScript, and neither do the social scrapers.
//
// So each content route gets its own dist/<route>/index.html: the built
// index.html with its head tags swapped and the page's markup already inside
// #root. try_files picks the directory up via $uri/ with no nginx change.
//
// Not SSR. The body is a plain string from src/data/pageHtml.js — the same
// string the React route renders — and React's createRoot() replaces #root
// wholesale on mount, so there is no hydration to mismatch. That is the whole
// reason this is 40 lines instead of a second build pass through react-dom/server.
//
// ponytail: static routes only. /s/:token and /books/:id can't be baked at build
// time — the backend writes those per request (og.py, book_pages.py).
// The landing page is the real component, rendered once at build time by a
// throwaway Vite server, so the page is on screen as soon as the CSS is. The boot
// script hides it, before the body exists, wherever index.html stands in for some other page, and for a
// reader with a shelf saved here (SignedOutRoot's looksLikeVisitor, the same call).
async function renderLanding() {
  const server = await createServer({ configFile: false, plugins: [react()], appType: "custom", logLevel: "error",
    server: { middlewareMode: true, hmr: false, watch: null }, optimizeDeps: { noDiscovery: true } });
  try {
    return (await server.ssrLoadModule("/src/prerenderLanding.jsx")).render();
  } finally { await server.close(); }
}
const BOOT = `<style>[data-app] [data-static]{display:none}</style><script>(function(){var s;try{s=localStorage.getItem("bibliome_entries")}catch(e){}` +
  `var deep=location.pathname!=="/"||Array.from(new URLSearchParams(location.search).keys()).some(function(k){return !/^(utm_|ref$|fbclid$|gclid$)/.test(k)});` +
  `if(s||deep)document.documentElement.setAttribute("data-app","")})()</script>`;

function prerenderContent() {
  let outDir = "dist";

  const headFor = (route) => {
    const url = urlFor(route.path);
    return [
      `<title>${route.title}</title>`,
      `<meta name="description" content="${route.description.replace(/"/g, "&quot;")}" />`,
      `<link rel="canonical" href="${url}" />`,
      `<meta property="og:url" content="${url}" />`,
      `<meta property="og:title" content="${route.title}" />`,
      `<meta property="og:description" content="${route.description.replace(/"/g, "&quot;")}" />`,
      `<meta name="twitter:title" content="${route.title}" />`,
      `<meta name="twitter:description" content="${route.description.replace(/"/g, "&quot;")}" />`,
      `<script type="application/ld+json">${JSON.stringify(route.jsonLd())}</script>`,
    ].join("\n    ");
  };

  return {
    name: "bibliome-prerender-content",
    apply: "build",          // or a test run would write over dist
    configResolved(cfg) {
      outDir = cfg.build.outDir;
    },
    async closeBundle() {
      const shell = readFileSync(resolve(outDir, "index.html"), "utf8");
      for (const route of CONTENT_ROUTES) {
        let html = shell
          // The landing page's own title/description/canonical/og would
          // otherwise sit in every content page's head alongside the new ones.
          .replace(/<title>.*?<\/title>/s, "__HEAD__")
          .replace(/\s*<meta name="description"[^>]*>/, "")
          .replace(/\s*<link rel="canonical"[^>]*>/, "")
          .replace(/\s*<meta property="og:(url|title|description)"[^>]*>/g, "")
          .replace(/\s*<meta name="twitter:(title|description)"[^>]*>/g, "")
          .replace("__HEAD__", headFor(route))
          .replace('<div id="root"></div>', `<div id="root">${route.html()}</div>`);

        const file = resolve(outDir, route.path.replace(/^\//, ""), "index.html");
        mkdirSync(dirname(file), { recursive: true });
        writeFileSync(file, html);
      }

      // The shell the server writes book pages into (backend, routers/book_pages.py):
      // an empty #root, with the book page's own styles and code asked for up front.
      const assets = readdirSync(resolve(outDir, "assets"));
      const css = assets.filter((f) => f.endsWith(".css") && !shell.includes(f)
        && readFileSync(resolve(outDir, "assets", f), "utf8").includes(".ab-actions"));
      const js = assets.filter((f) => /^VisitorBooks-.*\.js$/.test(f));
      if (css.length !== 1 || js.length !== 1) throw new Error("book.html: can't find the book page's styles or code");
      writeFileSync(resolve(outDir, "book.html"), shell.replace("</head>",
        `<link rel="stylesheet" href="/assets/${css[0]}" /><link rel="modulepreload" href="/assets/${js[0]}" crossorigin /></head>`));

      const faq = { "@context": "https://schema.org", "@type": "FAQPage",
        mainEntity: FAQ.map(({ q, d }) => ({ "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: d } })) };
      const landing = await renderLanding();
      writeFileSync(resolve(outDir, "index.html"), shell
        .replace("</head>", () => `<script type="application/ld+json">${JSON.stringify(faq).replace(/</g, "\\u003c")}</script>${BOOT}</head>`)
        .replace('<div id="root"></div>', () => `<div id="root"><div data-static>${landing}</div></div>`));

      // Sitemap, regenerated with the content routes and a real lastmod. The
      // hand-maintained public/sitemap.xml it overwrites said to do this "once
      // real pages land".
      const today = new Date().toISOString().slice(0, 10);
      const urls = [
        { loc: "/", changefreq: "weekly", priority: "1.0" },
        ...CONTENT_ROUTES.map((r) => ({
          // Slashed: that is the URL the directory actually resolves to, and
          // the one the page declares canonical.
          loc: `${r.path}/`,
          changefreq: "monthly",
          priority: ["/archetypes", "/reading-dna"].includes(r.path) ? "0.9" : "0.8",
        })),
        { loc: "/login", changefreq: "monthly", priority: "0.6" },
        { loc: "/privacy", changefreq: "monthly", priority: "0.4" },
        { loc: "/terms", changefreq: "monthly", priority: "0.4" },
      ];
      writeFileSync(
        resolve(outDir, "sitemap.xml"),
        '<?xml version="1.0" encoding="UTF-8"?>\n' +
          '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
          urls
            .map(
              (u) =>
                `  <url>\n    <loc>${SITE}${u.loc}</loc>\n    <lastmod>${today}</lastmod>\n` +
                `    <changefreq>${u.changefreq}</changefreq>\n    <priority>${u.priority}</priority>\n  </url>`,
            )
            .join("\n") +
          "\n</urlset>\n",
      );
    },
  };
}

export default defineConfig({
  plugins: [react(), versionManifest(), prerenderContent()],
  define: {
    __BUILD_ID__: JSON.stringify(BUILD_ID),
  },
  server: {
    port: 3000,
    proxy: {
      // The share card's link-preview image is served by the backend beside
      // its /s/ page (nginx sends all of /s/ there in production). Only the
      // image here: the /s/:token page itself stays the SPA's in dev.
      "^/s/[^/]+/card\\.jpg": { target: "http://127.0.0.1:8000" },
      // `ws: true` matters here: src/services/realtime.js opens
      // ws(s)://<host>/api/realtime/ws, under the same /api path as every
      // REST call. Without it, Vite's dev proxy silently never upgrades the
      // connection — no error, just an immediate close — so a local `npm run
      // dev` session always looked like it was on the polling fallback,
      // never the realtime path it's actually meant to exercise. Production
      // nginx (deploy/bibliome.nginx.conf) already has the equivalent
      // Upgrade/Connection headers on its own /api/realtime/ws location;
      // this brings local dev in line with it.
      "/api": {
        target: "http://127.0.0.1:8000",
        changeOrigin: true,
        ws: true,
      },
    },
  },
  test: {
    environment: "jsdom",
    globals: true,
    setupFiles: "./src/test/setup.js",
    css: false,
  },
});
