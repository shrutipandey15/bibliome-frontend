// One renderer for the content pages, used twice.
//
// vite.config.js calls these at build time to bake each page into its own
// dist/<route>/index.html, so a crawler that runs no JavaScript gets the whole
// page. The React routes in pages/ContentPages.jsx then drop the SAME string in
// with dangerouslySetInnerHTML, so in-app navigation shows exactly what the
// crawler saw. Two consumers, one markup — the alternative was a JSX version
// and a Node string version drifting apart within a month.
//
// dangerouslySetInnerHTML is safe here because every input is a literal in
// data/archetypes.js and data/comparisons.js. If any of this ever comes from a
// user or the API, this file needs real escaping, not just `esc` below.
//
// Dependency-free on purpose: Node imports it directly during the build.

import { ARCHETYPES } from "./archetypes.js";
import { COMPARISONS } from "./comparisons.js";
import { APPS, APP_TABLE, ELSEWHERE, MOVING, MY_BOOKS, STAR_FREE_FAQ, STAR_FREE_PATH, UPDATED, UPDATED_TEXT } from "./starFree.js";

// Size of the feeling vocabulary. Kept as a literal because this module must
// load in Node without the lucide-backed services/emotions.js; pageHtml.test.js
// pins it to EMO_LIST.length so the two can't drift.
export const EMO_COUNT = 21;

// The feelings as a reader sees them, literal for the same reason and pinned the
// same way. [family, ...phrases]
export const FEELING_FAMILIES = [
  ["it broke me", "it broke my heart", "I cried and felt lighter", "a scene keeps coming back to me"],
  ["it hooked me", "I read it in one sitting", "it had me scared or on edge", "I did NOT see that coming", "what happened made me furious"],
  ["it held me", "like a hug on a rainy day", "they felt like my friends", "it took me back to a younger me"],
  ["it lit me up", "it made me so happy", "it made me laugh", "I closed it feeling inspired"],
  ["it got my heart", "it gave me butterflies", "the chemistry nearly killed me", "a soft ache for what I can't have", "I shouldn't love this but I do"],
  ["it opened my eyes", "so vast it made me go quiet", "it knew me", "it changed how I think", "the writing was so beautiful"],
];

export const DNA_PATH = "/reading-dna";
export const SITE = "https://bibliome.app";

// These pages are served as dist/<route>/index.html, i.e. as directories. nginx
// (try_files $uri $uri/ /index.html) resolves a directory through its index, and
// depending on the request it may 301 the slashless form to the slashed one. So
// the slashed form is the one URL that is always final, and it is what the
// canonical, og:url, the sitemap and every internal link use. react-router
// ignores a trailing slash, so in-app navigation is unaffected.
export const href = (path) => `${path}/`;
export const urlFor = (path) => `${SITE}${path}/`;

const esc = (s) =>
  String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

const attr = (s) => esc(s).replace(/"/g, "&quot;");

const sections = (list) =>
  list
    .map(
      (s) =>
        `<section><h2>${esc(s.h)}</h2>${s.p.map((t) => `<p>${esc(t)}</p>`).join("")}</section>`,
    )
    .join("");

// ── /reading-dna ── In two halves: the page puts its tool between them.
export function renderDNAIntro() {
  return (
    `<nav class="cp-crumb"><a href="/">Bibliome</a> <span>/</span> Reading DNA</nav>` +
    `<header class="cp-head"><h1>Start your Reading DNA</h1>` +
    `<p class="cp-tagline">Log a few books you’ve read and what each one did to you. No account needed.</p></header>`
  );
}

export function renderDNABody() {
  return (
    sections([
      {
        h: "What Reading DNA is",
        p: [
          "Reading DNA is a portrait of you as a reader, drawn from what your books did to you rather than from genres, page counts or star ratings. You log a book and tap the feelings it left. The pattern across your books is the portrait.",
          "Two people can love the same novel for opposite reasons: one because it broke their heart, one because it made them laugh. A star rating records the same five for both. A feeling doesn’t.",
        ],
      },
      {
        h: "How it works",
        p: [
          "Look up a book you’ve finished and choose what it did to you. Tap a feeling once, or twice if it hit hard. That’s one book logged, and it takes a few seconds.",
          "At three books, this page shows the feelings that have come up more than once. That is a count of what you tapped, nothing more. It will move as you add books, and it isn’t a verdict on you.",
          `At five books, with a free account, Bibliome compares your shelf with ${ARCHETYPES.length} reading archetypes and names one if the pattern is clear. If it isn’t clear yet, it says so. It is never a quiz, and you can’t pick your own.`,
        ],
      },
    ]) +
    `<section><h2>The ${EMO_COUNT} feelings</h2>` +
    `<p>They come in six families, written the way a reader would say them.</p><dl class="cp-dl">` +
    FEELING_FAMILIES.map(([family, ...phrases]) => `<dt>${esc(family)}</dt><dd>${phrases.map(esc).join(" · ")}</dd>`).join("") +
    `</dl></section>` +
    sections([
      {
        h: "Where your books are kept",
        p: [
          "Without an account, the books you log here stay in your browser. They aren’t sent to us, and clearing your browser’s data deletes them. You can keep up to ten this way.",
          "If you make an account, they move to your shelf, which is private unless you choose to share it. Bibliome is free, with no ads.",
        ],
      },
    ]) +
    `<nav class="cp-more"><h2>The ${ARCHETYPES.length} archetypes</h2><ul>` +
    ARCHETYPES.map((a) => `<li><a href="${href(`/archetypes/${a.slug}`)}">${esc(a.name)}</a></li>`).join("") +
    `</ul></nav>`
  );
}

// ── /archetypes/:slug ──
export function renderArchetype(a) {
  return (
    `<article class="cp cp-archetype" style="--cp-accent:${attr(a.color)}">` +
    `<nav class="cp-crumb"><a href="/">Bibliome</a> <span>/</span> <a href="${href('/archetypes')}">Reading archetypes</a></nav>` +
    `<header class="cp-head"><div class="cp-glyph" aria-hidden="true">${esc(a.glyph)}</div>` +
    `<h1>${esc(a.name)}</h1><p class="cp-tagline">${esc(a.tagline)}</p></header>` +
    sections(a.sections) +
    `<section><h2>At a glance</h2><dl class="cp-dl">` +
    // The Discerning Reader is assigned from verdicts, not feelings — no rows to print.
    (a.primary.length
      ? `<dt>Feelings that produce it</dt><dd>${a.primary.map(esc).join(", ")}</dd>` +
        `<dt>Feelings it avoids</dt><dd>${a.anti.map(esc).join(", ")}</dd>`
      : `<dt>What produces it</dt><dd>How your finished books land, not what they made you feel</dd>`) +
    `<dt>Comfort tropes</dt><dd>${a.tropes.map(esc).join(" · ")}</dd>` +
    `<dt>Blind spots</dt><dd>${a.blindSpots.map(esc).join(" · ")}</dd>` +
    `</dl></section>` +
    `<section class="cp-cta"><h2>Which one are you?</h2>` +
    `<p>Bibliome does not let you pick. Log 5 books against the ${EMO_COUNT} feelings and the engine assigns one of the ${ARCHETYPES.length} from what you actually recorded. Free, no ads, and the journal is end-to-end encrypted.</p>` +
    `<p><a class="cp-btn" href="${href(DNA_PATH)}">Start your Reading DNA</a></p></section>` +
    `<nav class="cp-more"><h2>The other ${ARCHETYPES.length - 1}</h2><ul>` +
    ARCHETYPES.filter((o) => o.slug !== a.slug)
      .map((o) => `<li><a href="${href(`/archetypes/${o.slug}`)}">${esc(o.name)}</a></li>`)
      .join("") +
    `</ul></nav></article>`
  );
}

// ── /archetypes ──
export function renderArchetypeIndex() {
  return (
    `<article class="cp cp-index">` +
    `<nav class="cp-crumb"><a href="/">Bibliome</a> <span>/</span> Reading archetypes</nav>` +
    `<header class="cp-head"><h1>The ${ARCHETYPES.length} reading archetypes</h1>` +
    `<p class="cp-tagline">Bibliome does not ask what you read. It asks what the book did to you, across ${EMO_COUNT} feelings in six families. After 5 books it reads the pattern back as one of these ${ARCHETYPES.length} — assigned from what you recorded, never a quiz and never something you pick.</p></header>` +
    `<ul class="cp-cards">` +
    ARCHETYPES.map(
      (a) =>
        `<li style="--cp-accent:${attr(a.color)}"><a href="${href(`/archetypes/${a.slug}`)}">` +
        `<span class="cp-glyph" aria-hidden="true">${esc(a.glyph)}</span>` +
        `<h2>${esc(a.name)}</h2><p>${esc(a.tagline)}</p></a></li>`,
    ).join("") +
    `</ul>` +
    sections([
      {
        h: "What a reading archetype is",
        p: [
          "A reading archetype is a description of the reader, derived from the reading. It is not a genre preference and it is not a personality quiz result — Bibliome never asks you to pick one, and there is no way to choose.",
          `The input is emotional. Every time you finish a book you record what it did to you: which of the ${EMO_COUNT} feelings it pulled, from six families — it broke me, it hooked me, it held me, it lit me up, it got my heart, and it opened my eyes — and how strongly each one landed. Then one tap for how it landed overall: loved it, liked it, mixed, or not for me. No stars, no page counts, no rating out of ten.`,
          "After five books there is usually enough signal to score. The engine compares the emotions your shelf actually recorded against each archetype's three defining emotions and its two anti-emotions — the feelings that archetype conspicuously does not log. The anti-emotions do as much work as the primaries: two readers can both log a great deal of grief and end up in different places entirely based on whether they ever record the release afterwards.",
          "One archetype is different. The Discerning Reader is not scored from feelings at all: once at least eight books have been judged and most of them did not land, that is the truest thing the shelf says, and Bibliome says it rather than guessing a feeling type from the few books that did.",
        ],
      },
      {
        h: "Why these twelve",
        p: [
          "Eleven is what the feeling vocabulary can actually distinguish, plus one for the reader most books do not reach. Each archetype is anchored on a triple of emotions that no other archetype holds in full, so a shelf cannot sit ambiguously between two of them forever — and the set has been re-anchored more than once when two started collecting the same readers.",
          "It also means an archetype is falsifiable. If your reading changes, the label changes with it, and Bibliome will tell you it shifted rather than quietly keeping the old one.",
        ],
      },
    ]) +
    `<section class="cp-cta"><h2>Get yours</h2>` +
    `<p>Free, no ads, no data selling, and the private journal is end-to-end encrypted in your browser.</p>` +
    `<p><a class="cp-btn" href="${href(DNA_PATH)}">Start your Reading DNA</a></p></section></article>`
  );
}

// ── /vs/:slug ──
export function renderCompare(c) {
  return (
    `<article class="cp cp-compare">` +
    `<nav class="cp-crumb"><a href="/">Bibliome</a> <span>/</span> ${esc(c.title)}</nav>` +
    `<header class="cp-head"><h1>${esc(c.title)}</h1><p class="cp-tagline">${esc(c.intro)}</p></header>` +
    `<section><h2>Side by side</h2><div class="cp-tablewrap"><table><thead><tr>` +
    `<th scope="col"></th><th scope="col">Bibliome</th><th scope="col">${esc(c.other)}</th>` +
    `</tr></thead><tbody>` +
    c.table
      .map(
        ([k, mine, theirs]) =>
          `<tr><th scope="row">${esc(k)}</th><td>${esc(mine)}</td><td>${esc(theirs)}</td></tr>`,
      )
      .join("") +
    `</tbody></table></div></section>` +
    sections(c.sections) +
    `<section class="cp-cta"><h2>Try it</h2>` +
    `<p>Bibliome is free, has no ads and sells no data. Import your ${esc(c.other)} library as a CSV and start logging what the next book does to you.</p>` +
    `<p><a class="cp-btn" href="${href(DNA_PATH)}">Start your Reading DNA</a></p></section>` +
    `<nav class="cp-more"><ul>` +
    COMPARISONS.filter((o) => o.slug !== c.slug)
      .map((o) => `<li><a href="${href(`/vs/${o.slug}`)}">${esc(o.title)}</a></li>`)
      .join("") +
    `<li><a href="${href(STAR_FREE_PATH)}">A book tracker without star ratings</a></li>` +
    `<li><a href="${href('/archetypes')}">The ${ARCHETYPES.length} reading archetypes</a></li>` +
    `</ul></nav></article>`
  );
}

// ── /book-tracker-without-star-ratings ──
const table = (heads, rows) =>
  `<div class="cp-tablewrap"><table><thead><tr><th scope="col"></th>` +
  heads.map((h) => `<th scope="col">${esc(h)}</th>`).join("") +
  `</tr></thead><tbody>` +
  rows.map(([k, ...cells]) => `<tr><th scope="row">${esc(k)}</th>${cells.map((c) => `<td>${esc(c)}</td>`).join("")}</tr>`).join("") +
  `</tbody></table></div>`;

const crumb = (name) => `<nav class="cp-crumb"><a href="/">Bibliome</a> <span>/</span> ${esc(name)}</nav>`;
const logOne = `<p><a class="cp-btn" href="${href(DNA_PATH)}">Log one book</a></p>`;

export function renderStarFree() {
  return (
    `<article class="cp cp-starfree">` + crumb("Book tracker without star ratings") +
    `<header class="cp-head"><h1>A book tracker without star ratings</h1>` +
    `<p class="cp-tagline">Bibliome is a free book tracker with no star ratings. For each book, you pick from ${EMO_COUNT} feelings and say how strongly each one hit. Log five books with a free account and it looks for a pattern in how you read. It runs in your browser, and you can try it without signing up.</p>` +
    `<p class="cp-byline">By <a href="${href(ABOUT_PATH)}">Shruti Pandey</a>, who built Bibliome. Updated <time datetime="${UPDATED}">${UPDATED_TEXT}</time>.</p></header>` +
    `<section><p>I’m Shruti, and I built Bibliome, so I’m biased. Where another app would suit you better, I say so.</p>${logOne}</section>` +
    `<section><h2>Why I don’t use stars</h2><p>I can’t rate a book out of five. I can’t rate a Tuesday out of seven. Here are two books I’ve read, and what they did to me.</p>` +
    MY_BOOKS.map((b) =>
      `<h3>${esc(b.title)}, ${esc(b.author)}</h3>` +
      (b.picks.length ? `<ul class="cp-list">${b.picks.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>` : "") +
      `<p>${esc(b.p)}</p>`).join("") +
    `<p>Give both the same number of stars and you lose everything that made them different.</p></section>` +
    `<section><h2>The ${EMO_COUNT} feelings</h2><p>They come in six families, worded the way a reader would say them.</p><dl class="cp-dl">` +
    FEELING_FAMILIES.map(([family, ...phrases]) => `<dt>${esc(family)}</dt><dd>${phrases.map(esc).join(" · ")}</dd>`).join("") +
    `</dl></section>` +
    sections([{ h: "Isn’t that just another rating?", p: [
      "Not quite. The strength, from 1 to 10, says how hard a feeling hit. It doesn’t say the book was good. A book can make you furious and still be the best thing you read that month.",
      "When you finish a book, Bibliome also asks how it landed: loved it, liked it, mixed, or not for me. That one is a verdict, in words, and you can skip it.",
    ] }]) +
    `<section><h2>How it compares</h2><p>Of these four apps, Bibliome is the only one without star ratings.</p>` +
    table(APPS, APP_TABLE) + `<p class="cp-note">Prices in US dollars, checked December 2026.</p></section>` +
    `<section><h2>When to choose something else</h2><ul class="cp-list">` +
    ELSEWHERE.map(([b, t]) => `<li><strong>${esc(b)}</strong> ${esc(t)}</li>`).join("") + `</ul></section>` +
    `<section><h2>Moving from Goodreads or StoryGraph</h2><ol class="cp-list">` +
    MOVING.map((t) => `<li>${esc(t)}</li>`).join("") +
    `</ol><p>Imported books arrive without feelings, because neither app recorded them this way. Only books you’ve added feelings to count towards your first five.</p></section>` +
    `<section><h2>Questions</h2>` +
    STAR_FREE_FAQ.map(([q, a]) => `<h3>${esc(q)}</h3><p>${esc(a)}</p>`).join("") + `</section>` +
    `<section class="cp-cta"><h2>Think of the last book you couldn’t shake</h2><p>What did it do to you?</p>${logOne}</section>` +
    `<nav class="cp-more"><ul>` +
    COMPARISONS.map((o) => `<li><a href="${href(`/vs/${o.slug}`)}">${esc(o.title)}</a></li>`).join("") +
    `<li><a href="${href("/archetypes")}">The ${ARCHETYPES.length} reading archetypes</a></li></ul></nav></article>`
  );
}

// ── /about ── Who makes this, and which Bibliome it is: a Mac PDF app shares the name.
export const ABOUT_PATH = "/about";
export const AUTHOR = { "@type": "Person", name: "Shruti Pandey", url: urlFor(ABOUT_PATH),
  sameAs: ["https://github.com/shrutipandey15", "https://shrutipandey15.github.io/blog/"] };

export function renderAbout() {
  return (
    `<article class="cp cp-about">` + crumb("About") +
    `<header class="cp-head"><h1>About Bibliome</h1>` +
    `<p class="cp-tagline">Bibliome (bibliome.app) is an emotion-based reading journal. You record what a book did to you, from ${EMO_COUNT} feelings, instead of giving it stars.</p></header>` +
    sections([
      { h: "Why it exists", p: [
        "Bibliome started as a question I couldn’t answer with any reading app I’d used: not what I read, but what reading did to me. A star rating is a review of a product. It says nothing about the book that made you cry on a train.",
        "So the unit here isn’t a rating. It’s a feeling, plus how hard it hit.",
      ] },
      { h: "What it does", p: [
        `You look up a book, choose from ${EMO_COUNT} feelings in six families, and give each one a strength. After five books, with a free account, Bibliome compares your shelf with ${ARCHETYPES.length} reading archetypes and names one if the pattern is clear.`,
        "There is also a private journal. What you write in it is encrypted in your browser before it is sent, so I can’t read it. The feelings you tag on a page stay readable, because Reading DNA needs them.",
        "The archetypes come from fixed rules, not from an AI model. I want to be able to answer “why did it say that about me” with an actual number.",
      ] },
      { h: "What it doesn’t do", p: [
        "There are no star ratings, page counts, streaks, yearly goals or followers. There are no ads, and your data isn’t sold.",
        "It doesn’t recommend books yet. That is being built. There is no app-store version: Bibliome is a web app you can install to your home screen.",
      ] },
    ]) +
    `<section><h2>Who makes it</h2><p>I’m Shruti Pandey, a full-stack developer in India. I built Bibliome and I run it. I also write <a href="https://shrutipandey15.github.io/blog/">Aftertaste</a>, a book blog with no star ratings either.</p>` +
    `<p>The code is on GitHub: <a href="https://github.com/shrutipandey15/bibliome">the server</a> and <a href="https://github.com/shrutipandey15/bibliome-frontend">the app</a>. The journal’s encryption is there to read too.</p></section>` +
    sections([{ h: "Not the Mac app", p: [
      "Another product called Bibliome organises PDF libraries on Mac, iPhone and iPad. It is made by someone else and has no connection to this one. If you want the reading journal, you’re in the right place: bibliome.app.",
    ] }]) +
    `<section class="cp-cta"><h2>Try it</h2><p>No account needed for your first ten books.</p>${logOne}</section>` +
    `<nav class="cp-more"><ul><li><a href="${href(STAR_FREE_PATH)}">A book tracker without star ratings</a></li>` +
    COMPARISONS.map((o) => `<li><a href="${href(`/vs/${o.slug}`)}">${esc(o.title)}</a></li>`).join("") + `</ul></nav></article>`
  );
}

// ── Every prerendered content route, with its head tags and JSON-LD. ──
// vite.config.js and the React routes both read this list, so a new page is
// added in exactly one place.
export const CONTENT_ROUTES = [
  {
    path: DNA_PATH,
    title: "Find Your Reading DNA, No Account Needed — Bibliome",
    description:
      "Log a few books you've read and what each one did to you, and see which feelings keep coming up. Free, no account needed, and kept in your browser.",
    html: () => `<article class="cp">${renderDNAIntro()}${renderDNABody()}</article>`,
    jsonLd: () => ({
      "@context": "https://schema.org",
      "@type": "WebApplication",
      name: "Bibliome Reading DNA",
      description: "Log the books you've read by what they did to you, and see which feelings keep coming up.",
      url: urlFor(DNA_PATH),
      applicationCategory: "LifestyleApplication",
      operatingSystem: "Any",
      offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
      publisher: { "@type": "Organization", name: "Bibliome", url: SITE },
    }),
  },
  {
    path: STAR_FREE_PATH,
    title: "Book Tracker Without Star Ratings | Bibliome",
    description:
      `Track books by how they made you feel, not by stars. Bibliome is free, uses ${EMO_COUNT} feelings instead of a score, and you can try it without an account.`,
    html: renderStarFree,
    jsonLd: () => ({
      "@context": "https://schema.org",
      "@graph": [
        {
          "@type": "Article",
          headline: "A book tracker without star ratings",
          url: urlFor(STAR_FREE_PATH),
          datePublished: UPDATED,
          dateModified: UPDATED,
          author: AUTHOR,
          isPartOf: { "@type": "WebSite", name: "Bibliome", url: SITE },
          publisher: { "@type": "Organization", name: "Bibliome", url: SITE },
        },
        {
          "@type": "FAQPage",
          mainEntity: STAR_FREE_FAQ.map(([name, text]) => ({ "@type": "Question", name, acceptedAnswer: { "@type": "Answer", text } })),
        },
      ],
    }),
  },
  {
    path: ABOUT_PATH,
    title: "About Bibliome, the emotion-based reading journal",
    description:
      "Who makes Bibliome (bibliome.app), why it has no star ratings, what it does with your data, and how it differs from the Mac app with the same name.",
    html: renderAbout,
    jsonLd: () => ({
      "@context": "https://schema.org",
      "@type": "AboutPage",
      name: "About Bibliome",
      url: urlFor(ABOUT_PATH),
      about: { "@type": "WebApplication", name: "Bibliome", url: SITE, applicationCategory: "LifestyleApplication",
        operatingSystem: "Web", disambiguatingDescription: "An emotion-based reading journal on the web. Not the Bibliome PDF library app for Mac, iPhone and iPad.",
        author: AUTHOR },
    }),
  },
  {
    path: "/archetypes",
    title: `The ${ARCHETYPES.length} Reading Archetypes — Bibliome`,
    description:
      "The 12 reading archetypes Bibliome can assign, from the Grief Romantic to the Emotional Archaeologist — what each one is, and the emotions that produce it.",
    html: renderArchetypeIndex,
    jsonLd: () => ({
      "@context": "https://schema.org",
      "@type": "CollectionPage",
      name: `The ${ARCHETYPES.length} reading archetypes`,
      url: urlFor("/archetypes"),
      hasPart: ARCHETYPES.map((a) => ({
        "@type": "DefinedTerm",
        name: a.name,
        description: a.tagline,
        url: urlFor(`/archetypes/${a.slug}`),
        inDefinedTermSet: urlFor("/archetypes"),
      })),
    }),
  },
  ...ARCHETYPES.map((a) => ({
    path: `/archetypes/${a.slug}`,
    title: `${a.name} — Bibliome reading archetype`,
    description: a.blurb,
    html: () => renderArchetype(a),
    jsonLd: () => ({
      "@context": "https://schema.org",
      "@graph": [
        {
          "@type": "DefinedTerm",
          name: a.name,
          description: a.tagline,
          url: urlFor(`/archetypes/${a.slug}`),
          inDefinedTermSet: {
            "@type": "DefinedTermSet",
            name: "Bibliome reading archetypes",
            url: urlFor("/archetypes"),
          },
        },
        {
          "@type": "Article",
          headline: `${a.name} — Bibliome reading archetype`,
          description: a.blurb,
          url: urlFor(`/archetypes/${a.slug}`),
          about: { "@type": "DefinedTerm", name: a.name },
          isPartOf: { "@type": "WebSite", name: "Bibliome", url: SITE },
          publisher: { "@type": "Organization", name: "Bibliome", url: SITE },
        },
      ],
    }),
  })),
  ...COMPARISONS.map((c) => ({
    path: `/vs/${c.slug}`,
    title: `${c.title} — an honest comparison`,
    description: c.blurb,
    html: () => renderCompare(c),
    jsonLd: () => ({
      "@context": "https://schema.org",
      "@type": "Article",
      headline: c.title,
      description: c.blurb,
      url: urlFor(`/vs/${c.slug}`),
      isPartOf: { "@type": "WebSite", name: "Bibliome", url: SITE },
      publisher: { "@type": "Organization", name: "Bibliome", url: SITE },
    }),
  })),
];

export const routeByPath = (p) =>
  CONTENT_ROUTES.find((r) => r.path === p.replace(/\/+$/, "") || r.path === p);
