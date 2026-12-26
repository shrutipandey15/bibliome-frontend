import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../contexts/AuthContext";
import { useHead } from "../hooks/useHead";
import { chipStyle } from "../services/contrast";
import { EMOTIONS } from "../services/emotions";
import { EARLY_AT, taggedBooks, topFeelings } from "../services/firstWeek";
import { GUEST_MAX, readGuest, removeGuest } from "../services/guestShelf";
import { stashReturn } from "../services/pendingInvite";
import { countOnce } from "../services/visitCounts";
import { DNA_PATH, renderDNABody, renderDNAIntro, routeByPath, urlFor } from "../data/pageHtml";
import { MIN_BOOKS } from "../components/dna/constants";
import BookSearch from "../components/BookSearch";
import Cover from "../components/Cover";
import ThemeToggle from "../components/ThemeToggle";
import { GuestLog, VisitorBar } from "./VisitorBooks";
import "./ContentPages.css";
import "./BookPage.css";

const MY_DNA = "/?view=dna";
const books = (n) => `${n} ${n === 1 ? "book" : "books"}`;

/**
 * /reading-dna: the start of a Reading DNA without an account. The words around
 * the tool are prerendered (data/pageHtml.js), so search engines read the page;
 * the tool is real logging, kept in this browser. It counts feelings and never
 * names an archetype: that is the engine's to say, from five books on a shelf.
 */
export default function ReadingDNAPage() {
  const { authed } = useAuth();
  const route = routeByPath(DNA_PATH);
  useHead({ title: route.title, description: route.description, canonical: urlFor(DNA_PATH) });
  return (
    <div className="cp-shell">
      {authed ? <div className="cp-toolbar"><ThemeToggle /></div> : <VisitorBar search back={MY_DNA} />}
      {/* Safe: literals from pageHtml.js, as in ContentPages. */}
      <div className="cp gd-intro" dangerouslySetInnerHTML={{ __html: renderDNAIntro() }} />
      {authed
        ? <div className="cp gd"><Link className="cp-btn" to={MY_DNA}>Open your Reading DNA</Link></div>
        : <GuestShelf />}
      <div className="cp" dangerouslySetInnerHTML={{ __html: renderDNABody() }} />
    </div>
  );
}

function GuestShelf() {
  const navigate = useNavigate();
  const [shelf, setShelf] = useState(readGuest);
  const [picked, setPicked] = useState(null);
  const [round, setRound] = useState(0);           // a new search box after each book
  useEffect(() => { countOnce("visit", "dna"); }, []);

  const tagged = taggedBooks(shelf);
  const n = tagged.length;
  // Said of a feeling only once it has come up in two books.
  const most = n >= EARLY_AT ? topFeelings(tagged).filter((f) => f.count > 1) : [];
  const signUp = () => { stashReturn(MY_DNA); navigate("/login?mode=register"); };

  let line = null;
  if (n && n < EARLY_AT) line = `${books(n)} with a feeling. At ${EARLY_AT}, we’ll show what keeps coming up.`;
  else if (n >= EARLY_AT && !most.length) line = `${books(n)}, and no feeling has come up twice yet.`;

  return (
    <>
    <section className="cp gd" aria-label="Log a book">
      {shelf.length < GUEST_MAX
        ? <BookSearch key={round} page="dna" autoFocus={round > 0} label={shelf.length ? "Another book you’ve read" : "A book you’ve read"}
            onPick={setPicked} />
        : <p>That’s {GUEST_MAX} books, the most this page keeps. A shelf holds as many as you like.</p>}

      {shelf.length > 0 && (
        <>
          <div role="status">
            {line && <p className="gd-line">{line}</p>}
            {most.length > 0 && (
              <>
                <h2>What comes up most so far</h2>
                <div className="bk-chips">
                  {most.map(({ id }) => <span className="bk-tag" key={id} style={chipStyle(EMOTIONS[id].color)}>{EMOTIONS[id].label}</span>)}
                </div>
                <p className="bk-muted gd-line">From {books(n)}. Early, and it will move.</p>
              </>
            )}
          </div>
          {n >= EARLY_AT && (
            <div className="gd-keep">
              <p>{n >= MIN_BOOKS
                ? "That’s enough for your Reading DNA to start. Make a free account and these books move to your shelf."
                : `Your Reading DNA starts at ${MIN_BOOKS} books. Make a free account now and these come with you.`}</p>
              <button type="button" className="btn primary" onClick={signUp}>
                {n >= MIN_BOOKS ? "See my Reading DNA" : "Keep these books"}
              </button>
            </div>
          )}
          <ul className="bs-results gd-shelf" aria-label="Books you’ve logged">
            {shelf.map((b) => (
              <li key={b.id} className="bs-row">
                <Cover className="bs-cover" url={b.cover_url} title={b.title} author={b.author} />
                <span className="bs-meta">
                  <span className="bs-title">{b.title}</span>
                  <span className="bk-muted">
                    {b.emotions.map((e) => EMOTIONS[e.emotion_id]?.label).filter(Boolean).join(" · ") || "No feeling, so it isn’t counted"}
                  </span>
                </span>
                <button type="button" className="fw-x" aria-label={`Remove ${b.title}`}
                  onClick={() => { removeGuest(b.id); setShelf(readGuest()); }}>×</button>
              </li>
            ))}
          </ul>
          <p className="bk-muted">Kept only in this browser. We don’t receive these until you make an account.</p>
        </>
      )}
    </section>
    {picked && (
      <GuestLog book={picked} onClose={() => setPicked(null)}
        onSaved={() => { setPicked(null); setShelf(readGuest()); setRound((r) => r + 1); }} />
    )}
    </>
  );
}
