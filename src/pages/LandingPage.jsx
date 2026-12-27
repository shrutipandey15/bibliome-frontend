import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import BookSearch from "../components/BookSearch";
import ThemeToggle from "../components/ThemeToggle";
import { ARCHETYPE_COUNT, MIN_BOOKS } from "../components/dna/constants";
import { FAQ } from "../data/faq";
import { chipStyle, contrast } from "../services/contrast";
import { EARLY_AT } from "../services/firstWeek";
import { EMOTIONS, EMO_LIST } from "../services/emotions";
import { countOnce } from "../services/visitCounts";
import "./LandingPage.css";

/**
 * The landing page: look up a book, then what that leads to. One thing to do at
 * the top, and little to read below it.
 *
 * vite.config.js also renders this to HTML at build time and puts it inside #root,
 * so it is on screen before any of our code arrives, and there for crawlers that
 * run none. So: nothing here may need `window` to render.
 */

// Three of the twelve, verbatim from the engine that actually assigns them
// (app/services/dna_engine.py PERSONALITY_TYPES) — id, name, colour, glyph and
// description all copied, not paraphrased.
//
// This block used to advertise "The Chaos Cartographer", which does not exist
// and never has: a reader could be sold an archetype the engine cannot return.
// Two of the three real ones also carried another archetype's colour and glyph.
// If these drift again, the engine is the source of truth, not this file.
//
// `lead` + " " + `pull` is the archetype's verbatim engine description, split in
// two only so the card can set the closing line as a pull-quote and the opener
// as supporting text. Reordered on screen; not a word changed.
const ARCHETYPES_PREVIEW = [
  {
    id: "grief_romantic", name: "The Grief Romantic", color: "#3A5A6B", glyph: "◈",
    lead: "You seek books that break your heart because feeling deeply is how you know you're alive.",
    pull: "Loss isn't your enemy — numbness is.",
  },
  {
    id: "midnight_arsonist", name: "The Midnight Arsonist", color: "#C47A3A", glyph: "△",
    lead: "You read like you're setting fire to your own beliefs.",
    pull: "Comfort zones are for people who haven't found the right book yet.",
  },
  {
    id: "comfort_architect", name: "The Comfort Architect", color: "#7A8B6F", glyph: "○",
    lead: "You build emotional safety through stories.",
    pull: "Your bookshelf isn't a collection — it's a home you can always return to.",
  },
];

// Real books; the feelings are ours, as an example, and the page says so.
// [title, feeling, height %]
const SPINES = [
  ["Beloved", "haunted", 92],
  ["Emma", "amusement", 74],
  ["The Secret History", "dread", 100],
  ["Circe", "awe", 82],
  ["Normal People", "longing", 90],
  ["The Hobbit", "comfort", 78],
  ["Babel", "rage", 96],
  ["Dracula", "thrill", 84],
  ["Gone Girl", "shock", 76],
  ["Crying in H Mart", "grief", 98],
  ["Pride and Prejudice", "swoon", 94],
  ["The Little Prince", "nostalgia", 88],
  ["Piranesi", "beauty", 80],
  ["Sapiens", "insight", 86],
  ["Anne of Green Gables", "joy", 97],
  ["Little Women", "attachment", 83],
];
const CREAM = "#fffdf6", INK = "#1a140e";
const inkOn = (c) => (contrast(c, CREAM) >= contrast(c, INK) ? CREAM : INK);

const chips = (slugs) => (
  <div className="lp-chips">
    {slugs.map((s) => <span key={s} className="lp-chip" style={chipStyle(EMOTIONS[s].color)}>{EMOTIONS[s].label}</span>)}
  </div>
);

// Typed into the prerendered box before our code arrived: kept, with the cursor.
const early = () => globalThis.document?.querySelector("[data-static] .bs-input");

function ExampleShelf() {
  const [open, setOpen] = useState(0);
  const [title, slug] = SPINES[open];
  return (
    <div className="lp-shelf">
      <p className="lp-shelf-say" aria-live="polite">
        <Link to={`/books?q=${encodeURIComponent(title)}`}>{title}</Link>
        <span>{EMOTIONS[slug].label}</span>
      </p>
      <div className="lp-spines" role="group" aria-label="An example shelf. Choose a book to see what it did.">
        {SPINES.map(([t, s, h], i) => (
          <button key={t} type="button" className="lp-spine" aria-pressed={i === open} onClick={() => setOpen(i)}
            style={{ "--sp": EMOTIONS[s].color, "--sp-ink": inkOn(EMOTIONS[s].color), height: `${h}%` }}>
            <span>{t}</span>
          </button>
        ))}
      </div>
      <p className="lp-shelf-note">An example shelf, coloured by what each book did. Tap one.</p>
    </div>
  );
}

export default function LandingPage({ onGetStarted }) {
  const [typed] = useState(() => { const el = early(); return { text: el?.value || "", focused: !!el && el === document.activeElement }; });
  useEffect(() => {
    countOnce("visit", "landing");
    // Where the two buttons lead, fetched while they read, so a tap opens at once.
    const t = setTimeout(() => { import("./VisitorBooks"); import("./ReadingDNAPage"); }, 1500);
    return () => clearTimeout(t);
  }, []);

  const faq = (f) => (
    <details key={f.q} className="lp-q">
      <summary>{f.q}</summary>
      <p>{f.d}</p>
    </details>
  );

  return (
    <div className="lp">
      <header className="lp-nav">
        <Link className="lp-mark" to="/">Biblio<em>me</em></Link>
        <nav className="lp-links" aria-label="Main">
          <a href="#how-it-works">How it works</a>
          <Link to="/archetypes/">Archetypes</Link>
          <Link to="/echoes">Echoes</Link>
          <a href="#faq">Questions</a>
        </nav>
        <button type="button" className="btn ghost" onClick={() => onGetStarted("signin")}>Sign in</button>
        <ThemeToggle className="rr-theme-toggle lp-theme" />
      </header>

      <main>
        <section className="lp-hero">
          <h1>What did that book do to you?</h1>
          <p className="lp-dek">
            Look up any book. Say how it left you, not how many stars it gets,
            and see what kind of reader you are.
          </p>
          <BookSearch className="bs--hero" page="landing" label="Search for a book" initial={typed.text} autoFocus={typed.focused} />
          <p className="lp-or">
            <Link className="lp-start" to="/reading-dna/">Start your Reading DNA</Link>
            <span>Free, and no account needed to try.</span>
          </p>
        </section>
        <ExampleShelf />

        <section className="lp-sec" id="how-it-works">
          <h2>The emotional fingerprint of your reading life</h2>
          <ol className="lp-steps">
            <li>
              <h3>Look up a book you’ve read</h3>
              <p>Any title or author. You’ll see what it’s about and how it opens.</p>
              <div className="lp-fakebox" aria-hidden="true">the secret hist<i /></div>
            </li>
            <li>
              <h3>Tap what it did to you</h3>
              <p>{EMO_LIST.length} feelings, in the words you’d use. No stars.</p>
              {chips(["grief", "thrill", "recognition"])}
            </li>
            <li>
              <h3>See what keeps coming up</h3>
              <p>After {EARLY_AT} books, the feelings that repeat. From {MIN_BOOKS}, your Reading DNA.</p>
              {chips(["haunted", "longing"])}
            </li>
          </ol>
          <Link className="btn primary lp-big" to="/reading-dna/">Start with one book</Link>
        </section>

        <section className="lp-sec" id="archetypes">
          <h2>Which kind of reader are you?</h2>
          <p className="lp-sub">One of {ARCHETYPE_COUNT}, worked out from what you logged. Never a quiz.</p>
          <div className="lp-arch">
            {ARCHETYPES_PREVIEW.map((a) => (
              <Link key={a.id} className="lp-card" to={`/archetypes/${a.id.replace(/_/g, "-")}/`} style={{ "--a": a.color, "--a-ink": inkOn(a.color) }}>
                <span className="lp-card-glyph" aria-hidden="true">{a.glyph}</span>
                <h3>{a.name}</h3>
                <p className="lp-card-pull">{a.pull}</p>
                <p className="lp-card-lead">{a.lead}</p>
              </Link>
            ))}
          </div>
          <Link className="lp-more" to="/archetypes/">See all {ARCHETYPE_COUNT} archetypes</Link>
        </section>

        <section className="lp-sec" id="private">
          <h2>Yours, and nobody’s feed</h2>
          <ul className="lp-plain">
            <li>
              <h3>Nothing to win</h3>
              <p>No stars, streaks, page goals or followers. No ads, and we don’t sell your data.</p>
            </li>
            <li>
              <h3>A journal we can’t read</h3>
              <p>It’s encrypted in your browser before it reaches us. Export or delete everything yourself.</p>
            </li>
            <li>
              <h3>Sometimes, one other reader</h3>
              <p>When someone felt the same about the same book, you can send one note. You learn who each other are only if they write back.</p>
            </li>
          </ul>
        </section>

        <section className="lp-sec lp-faq" id="faq">
          <h2>Questions</h2>
          {FAQ.slice(0, 6).map(faq)}
          <details className="lp-q lp-q--more">
            <summary>More questions</summary>
            {FAQ.slice(6).map(faq)}
          </details>
        </section>

        <section className="lp-end">
          <h2>Think of the last book you couldn’t shake.</h2>
          <Link className="btn primary lp-big" to="/reading-dna/">Start with that one</Link>
        </section>
      </main>

      <footer className="lp-foot">
        <span>© {new Date().getFullYear()} Bibliome</span>
        <Link to="/reading-dna/">Reading DNA</Link>
        <Link to="/echoes">Echoes</Link>
        <Link to="/archetypes/">Archetypes</Link>
        <Link to="/about/">About</Link>
        <Link to="/book-tracker-without-star-ratings/">Without star ratings</Link>
        <Link to="/vs/goodreads/">vs Goodreads</Link>
        <Link to="/vs/storygraph/">vs StoryGraph</Link>
        <Link to="/privacy">Privacy</Link>
        <Link to="/terms">Terms</Link>
        <a href="https://github.com/shrutipandey15/bibliome" target="_blank" rel="noopener noreferrer">GitHub</a>
      </footer>
    </div>
  );
}
