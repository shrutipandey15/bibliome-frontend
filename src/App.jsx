import { useState, useEffect, useCallback, useMemo, useRef, lazy, Suspense } from "react";
import { chipStyle, inkOf } from "./services/contrast";
import { Settings, Sun, Moon, User, Sparkles, Plus, Layers, Mail, MailOpen, ChevronDown, LayoutGrid, Rows3, Search } from "lucide-react";
import { Routes, Route, Link, useNavigate, Navigate, Outlet, useSearchParams, useLocation } from "react-router-dom";
import { useAuth } from "./contexts/AuthContext";
import { useJournal, JournalProvider } from "./contexts/JournalContext";
import { JournalKeyProvider } from "./contexts/JournalKeyContext";
import { ThemeProvider, useTheme } from "./contexts/ThemeContext";
import useFabHidden from "./hooks/useFabHidden";
import { useHead } from "./hooks/useHead";
import useAppUpdate from "./hooks/useAppUpdate";
import UpdateBanner from "./components/UpdateBanner";
import { startRealtime, stopRealtime } from "./services/realtime";
import TabBar from "./components/TabBar";
import { PrivateJournalProvider } from "./contexts/PrivateJournalContext";
import { addCollectionItem, getEmotionVocab, setReadFor, getDNAProfile, getNotificationPrefs, updateNotificationPrefs } from "./services/api";
import EchoCard from "./components/dna/EchoCard";
import { shouldEcho } from "./components/dna/echo";
import useSessionState from "./hooks/useSessionState";
import AuthPage from "./pages/AuthPage";
import BookCard from "./components/BookCard";
import EmptyShelf from "./components/EmptyShelf";
import ShelfError from "./components/ShelfError";
import EntryModal, { confirmDiscard } from "./components/EntryModal";
import TbrQuickAdd from "./components/TbrQuickAdd";
import FeelingsNotice from "./components/FeelingsNotice";
import Modal from "./components/Modal";
import FinishFlow from "./components/FinishFlow";
import CheckinPanel from "./components/CheckinPanel";
import MirrorCard from "./components/MirrorCard";
import ImportModal from "./components/ImportModal";
import QuickLog from "./components/firstweek/QuickLog";
import { ASK_READ_FOR, SORT_LINE_AT, firstFeelings, sortQueue, taggedBooks, withProgress } from "./services/firstWeek";
import NotificationCenter from "./components/notifications/NotificationCenter";
import { useResonanceSignal } from "./components/resonance/ResonanceMark";
import DNAView from "./components/dna/DNAView";
import DigestLetterPin from "./components/DigestLetterPin";
import { FactBookmark, FactSlip, useTodayFact } from "./components/facts/FactBookmark";
import SharedCardPage from "./pages/SharedCardPage";
import GuestShelfMove from "./components/GuestShelfMove";
import ReadForQuestion from "./components/dna/ReadForQuestion";
import { MIN_BOOKS, openedBooks } from "./components/dna/constants";
import { formatAvg, readingFigures, shownIntensity } from "./services/shelfFigures";
import { Patterns } from "./components/Panels";
import Register from "./components/profile/Register";
import { buildRegister } from "./components/profile/registerData";
import ErrorBoundary from "./components/ErrorBoundary";
import Shelf, { ShelfDecoration } from "./components/Shelf";
import { titleCase } from "./utils/titleCase";
import { EMO_LIST, EMOTIONS, getPrimaryEmotion, hydrateEmotions, isLiveEmotion } from "./services/emotions";
import { clearCache } from "./services/offline";
import { findDuplicateEntry, foldText } from "./utils/findDuplicate";
import { takeReturn, takeThen } from "./services/pendingInvite";
import SignedOutRoot, { looksLikeVisitor } from "./components/SignedOutRoot";
import { autoSubscribeIfGranted } from "./services/push";
import { trackEvent } from "./services/events";
import "./App.css";

const AdminPage = lazy(() => import("./pages/AdminPage"));
const PublicProfile = lazy(() => import("./pages/PublicProfile"));
const ResetPasswordPage = lazy(() => import("./pages/ResetPasswordPage"));
const VisitorEchoesPage = lazy(() => import("./pages/VisitorEchoes"));
const EchoesPage = lazy(() => import("./pages/EchoesPage"));
const BookPage = lazy(() => import("./pages/BookPage"));
const AboutBookPage = lazy(() => import("./pages/AboutBookPage"));
const VisitorSearchPage = lazy(() =>
  import("./pages/VisitorBooks").then((m) => ({ default: m.VisitorSearchPage })));
const ReadingDNAPage = lazy(() => import("./pages/ReadingDNAPage"));
const VisitorBookPage = lazy(() =>
  import("./pages/VisitorBooks").then((m) => ({ default: m.VisitorBookPage })));
const ResonancePage = lazy(() => import("./pages/ResonancePage"));
const SettingsPage = lazy(() => import("./pages/SettingsPage"));
const ProfilePage = lazy(() => import("./pages/ProfilePage"));
const JournalPage = lazy(() => import("./pages/JournalPage"));
const SortShelfPage = lazy(() => import("./pages/SortShelfPage"));
const LegalPage = lazy(() => import("./pages/LegalPage"));
const JoinCollectionPage = lazy(() => import("./pages/JoinCollectionPage"));
const CollectionChatPage = lazy(() => import("./pages/CollectionChatPage"));
const CollectionsPage = lazy(() => import("./pages/CollectionsPage"));
const DigestPage = lazy(() => import("./pages/DigestPage"));
// The prerendered marketing routes. Lazy like the rest, but note these are the
// one set of routes that also exist as standalone HTML files in dist/ — a cold
// load never reaches this chunk at all (vite.config.js prerender plugin).
const ArchetypeIndexPage = lazy(() =>
  import("./pages/ContentPages").then((m) => ({ default: m.ArchetypeIndexPage })));
const ArchetypePage = lazy(() =>
  import("./pages/ContentPages").then((m) => ({ default: m.ArchetypePage })));
const ComparePage = lazy(() =>
  import("./pages/ContentPages").then((m) => ({ default: m.ComparePage })));
const StarFreePage = lazy(() =>
  import("./pages/ContentPages").then((m) => ({ default: m.StarFreePage })));
const AboutPage = lazy(() =>
  import("./pages/ContentPages").then((m) => ({ default: m.AboutPage })));


function buildDashboardStats(allEntries) {
  // Opened books only, live feelings only — the same population the DNA counts
  // (dna_insights.build_dna: opened_only + canonicalize), so the shelf and the
  // DNA tab can't print different numbers for the same thing.
  const entries = openedBooks(allEntries);
  // The two headline figures come from the one shared definition
  // (services/shelfFigures.js, mirroring the backend) — untagged books carry no
  // intensity and are not averaged in as a 5 (fix brief #1/#2).
  const { booksRead: total, avgIntensity } = readingFigures(allEntries);
  const avg = formatAvg(avgIntensity);
  // emotion frequency
  const freq = {};
  entries.forEach((e) => {
    const ids = new Set((e.emotions || []).map((em) => em.emotion_id).filter(isLiveEmotion));
    ids.forEach((id) => { freq[id] = (freq[id] || 0) + 1; });
  });
  const topEmotion = Object.entries(freq).sort((a, b) => b[1] - a[1])[0] || [null, 0];
  // How many of the twenty-one registers this shelf has ever reached for. The
  // fourth figure the strip needed: real, countable here, and the same one the
  // study prints, so the two surfaces agree.
  const registers = Object.keys(freq).length;
  // No books/month here. It divided by the shelf's date span in months, which is
  // near-zero for a shelf built in one sitting — it rendered as 57387453.9. The
  // rate is not worth showing on the shelf; the backend's own guarded figure
  // (dna_engine.books_per_month, floored at a 30-day window) is the only one.
  return { total, avg, topEmotion, registers };
}

/**
 * The letter in the avatar. Every reader used to get an "R" — the fallback was
 * a hardcoded letter, so the moment `display_name` was blank rather than absent
 * (`""` is falsy but so is `undefined`, and either way the chain fell through)
 * or the user had not loaded yet, the avatar showed someone else's initial with
 * total confidence. A letter is a claim about who you are, so it now comes from
 * a real field or not at all: name → username → the local part of the email,
 * and the first LETTER OR DIGIT in it, skipping the quotes, emoji and leading
 * punctuation that display names collect. With nothing to go on we render "·",
 * which reads as "not known yet" rather than as a stranger's initial.
 */
function avatarInitial(user) {
  const source = [user?.display_name, user?.handle, user?.username, user?.email?.split("@")[0]]
    .map((s) => (typeof s === "string" ? s.trim() : ""))
    .find(Boolean);
  if (!source) return "·";
  const letter = [...source].find((ch) => /\p{L}|\p{N}/u.test(ch));
  return letter ? letter.toUpperCase() : "·";
}

// `ribbonOnly`: on routes other than the Dashboard, which draw their own phone
// tab bar — the header's tabs then stay the desktop ribbon, so a phone never
// gets two bottom bars.
export function ReadingRoomHeader({ user, tab, onAddBook, onRevealDNA, canGenerate, generating, navigate, fabHidden, ribbonOnly = false }) {
  const initial = avatarInitial(user);
  const [menuOpen, setMenuOpen] = useState(false);
  const { theme, toggleTheme } = useTheme();
  const resonance = useResonanceSignal();
  const showDNA = canGenerate && tab !== "dna";

  // Every sheet row closes the sheet on the way out. Navigations unmount it
  // anyway, but Read DNA and the theme toggle both leave the reader on this
  // page, and a sheet still sitting over the thing you just asked to see is
  // the most common way this pattern goes wrong.
  const fromSheet = (fn) => () => { setMenuOpen(false); fn(); };

  return (
    <div className="rr-header">
      <div className="rr-header-row">
        <div className="rr-brand">
          <div className="rr-logo">Biblio<em>me</em></div>
        </div>
        <div className="rr-actions">
          {/* Wide screens only — below 640 this is the .rr-fab above the tab
              bar instead. It never goes into the menu: it is the only control
              here that CREATES anything. */}
          {/* One Add book (§11 item 2): it searches first, and each result
              offers Want to read (one tap, nothing asked) or Log it (the form). */}
          <button className="btn primary rr-wide-only" onClick={onAddBook}>Add book</button>
          {/* Stays out of the menu on purpose. It carries an unread dot that has
              to be visible to mean anything, and it opens a Modal of its own. It
              is also the single instance that owns the notification poll. */}
          <NotificationCenter />
          {/* §11 item 1: the avatar opens the one menu, on every width — Profile,
              Collections, Resonance, Settings, theme. It replaces the gear, the
              theme glyph, the Resonance envelope and the phone's `⋯`. */}
          <button
            className="rr-avatar"
            onClick={() => setMenuOpen(true)}
            aria-haspopup="dialog"
            data-tip="Menu"
            aria-label={resonance === "new" ? "Menu, a Resonance letter is waiting" : "Menu"}
          >
            {initial}
            {resonance === "new" && <span className="unread-dot unread-dot--corner" aria-hidden="true" />}
          </button>
        </div>
      </div>
      <TabBar
        active={tab}
        ribbonOnly={ribbonOnly}
        fab={ribbonOnly ? null : 
          /* Mobile's add-book affordance, replacing the header `+` below 640 —
             not joining it. Two buttons for one action would split the
             reader's attention; this one just moves it into the thumb zone,
             since the header sits at the top of a 6.7" screen where a thumb
             reaches worst. */
          <button
            className={`rr-fab ${fabHidden ? "is-hidden" : ""}`}
            onClick={onAddBook}
            aria-label="Add a book"
          >
            <Plus size={26} aria-hidden="true" />
          </button>
        }
      />

      {/* A bottom sheet rather than a dropdown. Modal already gives us the focus
          trap, Escape, backdrop-press and focus restore, and .rr-modal-card
          already becomes a docked sheet under 640 — the same treatment
          NotificationCenter uses, so this reads as an existing pattern rather
          than a new one. It also buys thumb reach and rows that are naturally
          44px+, which a dropdown anchored under the header gives up. */}
      {menuOpen && (
        <Modal
          onClose={() => setMenuOpen(false)}
          ariaLabel="Menu"
          className="rr-modal-card rr-menu-card"
          backdropClassName="rr-modal-backdrop rr-menu-backdrop"
        >
          <div className="rr-sheet">
            <div className="label rr-sheet-head">{user?.display_name || user?.handle || user?.username || "menu"}</div>
            {/* Phones only: on wide screens the hero and the header carry these. */}
            {showDNA && (
              <button className="rr-sheet-item rr-narrow-only" onClick={fromSheet(onRevealDNA)} disabled={generating}>
                <Sparkles size={18} />
                <span>{generating ? "Reading your DNA…" : "Read your DNA"}</span>
              </button>
            )}
            {/* Pages that draw no + of their own (ribbonOnly) keep Add book here,
                so a phone can always add. */}
            {ribbonOnly && (
              <button className="rr-sheet-item rr-narrow-only" onClick={fromSheet(onAddBook)}>
                <Plus size={18} />
                <span>Add book</span>
              </button>
            )}
            <button className="rr-sheet-item" onClick={fromSheet(() => navigate("/me"))}>
              <User size={18} />
              <span>Profile</span>
            </button>
            <button className="rr-sheet-item" onClick={fromSheet(() => navigate("/collections"))}>
              <Layers size={18} />
              <span>Collections</span>
            </button>
            {/* Only once there is a match, as before: no match, no row. */}
            {resonance && (
              <button className="rr-sheet-item" onClick={fromSheet(() => navigate("/resonance"))}>
                {resonance === "new" ? <Mail size={18} /> : <MailOpen size={18} />}
                <span>Resonance</span>
                {resonance === "new" && <span className="unread-dot rr-sheet-dot" aria-label="something is waiting" />}
              </button>
            )}
            <button className="rr-sheet-item" onClick={fromSheet(() => navigate("/settings"))}>
              <Settings size={18} />
              <span>Settings</span>
            </button>
            <button className="rr-sheet-item" onClick={fromSheet(toggleTheme)}>
              {theme === "dark" ? <Sun size={18} /> : <Moon size={18} />}
              <span>Switch to {theme === "dark" ? "Vellum" : "Lamplight"}</span>
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}

function ReadingRoomHero({ entries, stats, onBookClick, onRevealDNA, canGenerate, generating }) {
  // The shelf holds what's open AND the latest finishes, open books first, with
  // today's fact standing on it as a bookmark.
  const reading = entries.filter((e) => e.status === "reading");
  const finished = entries
    .filter((e) => e.status === "finished" && e.finished_at)
    .sort((a, b) => b.finished_at.localeCompare(a.finished_at));
  const featured = [...reading, ...finished].slice(0, SHELF_FEATURED);
  const shelfLabel = reading.length && finished.length ? "Reading now · Recently finished"
    : reading.length ? "Reading now" : "Recently finished";
  // On a phone the shelf is hidden, so the open books are a line of links.
  const named = reading.slice(0, NOW_NAMED);
  const top = EMOTIONS[stats.topEmotion?.[0]];
  const topCount = stats.topEmotion?.[1] ?? 0;
  const total = stats.total;
  const fact = useTodayFact();
  return (
    <div className="rr-hero">
      <div className="rr-hero-info">
        <h1>
          {total > 0
            ? <>{total} book{total === 1 ? "" : "s"} in and <em>you're still not okay</em> about it.</>
            : <>An empty room, <em>one waiting</em> year.</>}
        </h1>
        {/* Countable, or nothing [F-DNA-1]. The most-tagged feeling is the one
            personal figure here, so it keeps its own colour. */}
        {top ? (
          <p className="rr-hero-stat" style={{ "--emo-c": inkOf(top.color) }}>
            <span className="rr-hero-stat-n">{topCount} of {total}</span> books are tagged{" "}
            <span className="rr-hero-stat-emo">{top.name}</span>. It's the feeling your shelf reaches for most.
          </p>
        ) : (
          <p className="rr-hero-stat">Begin with one book. The shelf grows with you.</p>
        )}
        {named.length > 0 && (
          <p className="rr-hero-now">
            <span className="rr-hero-now-label">Reading now</span>
            {named.map((e, i) => (
              <span key={e.id}>
                {i > 0 && <span className="rr-hero-now-sep" aria-hidden="true"> · </span>}
                <button type="button" className="rr-hero-now-book" onClick={() => onBookClick(e)}>
                  {titleCase(e.title)}
                </button>
              </span>
            ))}
            {reading.length > named.length && (
              <span className="rr-hero-now-more"> +{reading.length - named.length} more</span>
            )}
          </p>
        )}
        {canGenerate && (
          <button className="btn brass rr-hero-dna" onClick={onRevealDNA} disabled={generating}>
            Read your DNA →
          </button>
        )}
        <FactSlip fact={fact} />
      </div>

      <div className="rr-hero-shelf-wrap">
        <div className="label-sm rr-hero-shelf-label">{shelfLabel}</div>
        <Shelf
          entries={featured}
          leans={{ 1: "left", 3: "right" }}
          decoration={<><ShelfDecoration kind={featured.length ? "stack" : "bust"} /><FactBookmark fact={fact} /></>}
          onBookClick={onBookClick}
        />
      </div>
    </div>
  );
}

// Books on the hero shelf: open ones first, then the latest finishes.
const SHELF_FEATURED = 5;
// How many open books the hero names before "+n more".
const NOW_NAMED = 2;

export function ReadingRoomFilterBar({ entries, filter, onFilter, sort, onSort, view, onView, search, onSearch, stack = "read", onStack, pileTotal = 0 }) {
  const presentEmotions = EMO_LIST.filter(([id]) => entries.some((e) => e.emotions?.some((em) => em.emotion_id === id)));
  const [sheetOpen, setSheetOpen] = useState(false);
  const activeEmotion = filter ? EMOTIONS[filter] : null;

  const countFor = (id) => entries.filter((b) => b.emotions?.some((em) => em.emotion_id === id)).length;
  // Wide screens show the six most-used feelings and a "More" chip (ui brief 4);
  // the active filter always stays visible. The phone sheet still shows them all.
  const CHIP_CAP = 6;
  const [allChips, setAllChips] = useState(false);
  const ranked = [...presentEmotions].sort((a, b) => countFor(b[0]) - countFor(a[0]));
  const rowChips = allChips ? ranked
    : ranked.filter(([id], i) => i < CHIP_CAP || id === filter);

  // One chip, rendered into both the desktop row and the mobile sheet, so the
  // two can't drift in appearance or in what a tap does. `id === null` is the
  // "all" chip, which clears rather than toggles.
  const chip = (id, name, color, { closeSheet = false } = {}) => (
    <button
      key={id ?? "all"}
      className={`chip ${(id === null ? !filter : filter === id) ? "active" : ""}`}
      style={chipStyle(color)}
      onClick={() => {
        onFilter(id === null ? null : (filter === id ? null : id));
        if (closeSheet) setSheetOpen(false);
      }}
    >
      <span className="swatch" />
      {name}
      {id !== null && <span className="chip-count">·{countFor(id)}</span>}
    </button>
  );

  return (
    <div className="rr-filterbar">
      {/* Which shelf, then how to narrow it — one row (handoff D, option A).
          The switch used to be its own heading under the filters, a third band
          between the hero and the first cover. */}
      {onStack && (
        <div className="rr-stacks-title" role="tablist" aria-label="Which books to show">
          <button
            role="tab"
            aria-selected={stack === "read"}
            className={`rr-stacks-title-opt ${stack === "read" ? "active" : ""}`}
            onClick={() => onStack("read")}
          >
            Read
          </button>
          <button
            role="tab"
            aria-selected={stack === "pile"}
            className={`rr-stacks-title-opt ${stack === "pile" ? "active" : ""}`}
            onClick={() => onStack("pile")}
          >
            Want to read{pileTotal > 0 && <span className="rr-stacks-title-n">{pileTotal}</span>}
          </button>
        </div>
      )}
      {/* A label, so a tap anywhere on the pill (its edge, the glyph) focuses the
          field, which alone was 42px (390px pass, fix brief 2). */}
      <label className="rr-search">
        <Search size={14} className="rr-search-glyph" aria-hidden="true" />
        <input
          className="rr-search-input"
          type="search"
          placeholder="search your shelf…"
          aria-label="Search your library by title or author"
          value={search}
          onChange={(e) => onSearch(e.target.value)}
        />
      </label>
      {/* `display: contents` on wide screens, so these stay direct flex children
          of .rr-filterbar and wrap with it. Every feeling on the shelf gets a
          chip: this was capped at the first nine in vocabulary order (up to
          "joy"), so desire, longing, awe… couldn't be filtered at all once nine
          earlier feelings were present (fix brief #10). Hidden outright below
          640, where the trigger and the sheet below take over. */}
      <div className="rr-chiprow" role="group" aria-label="Filter by feeling">
        {chip(null, "all", "var(--ink)")}
        {rowChips.map(([id, e]) => chip(id, e.name, e.color))}
        {ranked.length > CHIP_CAP && (
          <button type="button" className="chip rr-chip-more" aria-expanded={allChips} onClick={() => setAllChips((v) => !v)}>
            {allChips ? "Fewer" : `More (${ranked.length - CHIP_CAP})`}
          </button>
        )}
      </div>

      {/* Mobile only. A horizontal scroll row was the wrong shape for this: it
          grows without bound as the reader unlocks more of the vocabulary (18
          registers), and finding one feeling means scrubbing sideways past the
          others with no sense of how many are left. A sheet shows the whole set
          at once, wraps instead of scrolling, and costs one tap. */}
      <button
        className="rr-filter-trigger"
        onClick={() => setSheetOpen(true)}
        aria-haspopup="dialog"
        aria-label="Filter by feeling"
      >
        {/* "feeling", not "filter by feeling". This control is phone-only and now
            shares a row with the sort field, so its label is a column heading
            beside "sort" rather than a sentence — and at this width the longer
            phrase wrapped to two lines of tiny caps above the value. The sheet
            it opens is still titled "Filter by feeling", and so is this button's
            `aria-label`, so the full phrase is what a screen reader hears. */}
        <span className="rr-filter-trigger-label">feeling</span>
        <span className="rr-filter-trigger-value">
          {activeEmotion ? (
            <>
              <span className="swatch" style={chipStyle(activeEmotion.color)} />
              {activeEmotion.name}
            </>
          ) : "all"}
          <ChevronDown size={15} aria-hidden="true" />
        </span>
      </button>

      {/* A field, not a loose label beside a control: on a phone this sits in the
          same row as the feeling trigger and has to read as the same object —
          tiny caps label over the current value, one bordered box, one tap
          target. On desktop it collapses back to the inline "sort <select>" it
          has always been. */}
      <label className="rr-filter-sort">
        <span className="rr-field-label">sort</span>
        <select className="rr-sort-select" value={sort} onChange={(e) => onSort(e.target.value)}>
          <option value="date">Most recent</option>
          <option value="intensity">Most intense</option>
          <option value="title">A–Z</option>
        </select>
      </label>
      {/* A sibling of the sort field rather than its child, so the phone grid can
          place the three controls in one row. It is a view MODE, not a filter,
          which is why it stays a segmented control instead of becoming a third
          dropdown.
          Both the glyph and the word are always in the DOM and the tier picks
          one: the word is the clearer label and desktop has room for it, while
          on a phone two words would take 148px of a 334px row and squeeze the
          two fields beside them below their own content. `aria-label` carries
          the word either way, so nothing is lost when it is not drawn. */}
      <div className="rr-view-toggle" role="group" aria-label="Shelf view">
        {[["cover", LayoutGrid], ["spine", Rows3]].map(([v, Icon]) => (
          <button
            key={v}
            className={view === v ? "active" : ""}
            onClick={() => onView(v)}
            aria-label={`${v} view`}
            aria-pressed={view === v}
          >
            <Icon size={15} aria-hidden="true" />
            <span className="rr-view-toggle-word">{v === "cover" ? "Cover" : "Spine"}</span>
          </button>
        ))}
      </div>

      {/* The way into collections from the shelf (fix brief #20). */}
      <Link className="rr-collections-link" to="/collections">Collections →</Link>

      {sheetOpen && (
        <Modal
          onClose={() => setSheetOpen(false)}
          ariaLabel="Filter by feeling"
          className="rr-modal-card"
          backdropClassName="rr-modal-backdrop"
        >
          <div className="rr-filter-sheet">
            <div className="label rr-sheet-head">filter by feeling</div>
            {/* Every feeling the reader has actually recorded — not the nine the
                desktop bar has room for. The sheet wraps and can scroll
                vertically, so the full vocabulary costs nothing here. */}
            <div className="rr-filter-sheet-grid">
              {chip(null, "all", "var(--ink)", { closeSheet: true })}
              {presentEmotions.map(([id, e]) => chip(id, e.name, e.color, { closeSheet: true }))}
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}

// How many books the grid puts in the DOM before it offers the rest.
//
// This bounds RENDERING only — the fetch still walks the whole library into
// memory (getAllEntries), because in-library search, the stat strip and the
// emotion chip counts all read the full set. Paginating the fetch would make
// all three quietly wrong.
//
// 48 divides evenly by the 6-, 4- and 2-column grids, so a capped shelf never
// ends on a ragged row.
const STACK_STEP = 48;

// One stack, two lists, a toggle between them [B2.2]. Not two columns side by
// side: the shelf is the thing you came to look at, and permanently giving a
// third of it to books nobody has read yet is the wrong trade. The pile is one
// click away instead.
//
// The lists are DERIVED FROM STATUS, never stored separately, so a book crosses
// over the moment its status changes — filling in a to-read book in EntryModal
// is what moves it out of Want to read and into Read, with nothing to sync.
const STACK_COPY = {
  read: {
    title: "Read",
    // Reachable with a shelf of nothing but to-read books: different from an
    // empty shelf, and it shouldn't read as one.
    empty: "Nothing read yet. Open Want to read and fill one in.",
    noMatch: "Nothing on the shelf matches",
    other: "Want to read",
  },
  pile: {
    title: "Want to read",
    empty: "Nothing waiting. Add one with “Add book”.",
    noMatch: "Nothing in Want to read matches",
    other: "Read",
  },
};

// Filed the way a shelf files them: "The Bell Jar" under B (#40).
const sortTitle = (title) => foldText(title).replace(/^(the|a|an)\s+/, "");

export function filterShelf(entries, { query = "", emotion = null, sort = "date" } = {}) {
  let result = entries;
  // Accents and case folded on both sides (fix brief 2, #34/#35).
  const q = foldText(query.trim());
  if (q) {
    result = result.filter((e) => foldText(e.title).includes(q) || foldText(e.author).includes(q));
  }
  if (emotion) result = result.filter((e) => e.emotions?.some((em) => em.emotion_id === emotion));
  if (sort === "intensity") result = [...result].sort((a, b) => (shownIntensity(b) ?? 0) - (shownIntensity(a) ?? 0));
  else if (sort === "title") result = [...result].sort((a, b) => sortTitle(a.title).localeCompare(sortTitle(b.title), undefined, { numeric: true }));
  return result;
}

// `filtering`: the search text or feeling the shelf is narrowed by, or null.
export function ReadingRoomStacks({ readEntries, pileEntries, view, onBookClick, totalCount, pileTotal, filtering = null, tab = "read", setTab = () => {} }) {
  const [shown, setShown] = useSessionState("bibliome_shelf_shown", STACK_STEP);

  const entries = tab === "pile" ? pileEntries : readEntries;
  const otherEntries = tab === "pile" ? readEntries : pileEntries;
  const copy = STACK_COPY[tab];

  // `entries` here is the filtered/sorted memo, so its identity changes exactly
  // when the visible set does. Without this reset a cap raised to 96 on the
  // unfiltered shelf would carry into a filter that matches 3 books — or into
  // the other tab, which is usually much shorter.
  // Not on the first run: coming Back from a book restores how far down the
  // shelf had been opened, and the scroll position with it.
  const firstRun = useRef(true);
  useEffect(() => {
    if (firstRun.current) { firstRun.current = false; return; }
    setShown(STACK_STEP);
  }, [entries]);

  // A reader who empties their pile shouldn't be left staring at an empty tab.
  useEffect(() => {
    if (tab === "pile" && pileTotal === 0) setTab("read");
  }, [tab, pileTotal]);

  const visible = entries.slice(0, shown);
  const remaining = entries.length - visible.length;

  return (
    <div className={`rr-stacks rr-stacks-${tab}`}>
      {tab === "pile" && pileEntries.length > 0 && (
        <p className="rr-stacks-note">
          Not counted in your DNA until you’ve read them. Tap one to fill it in.
        </p>
      )}
      {visible.length === 0 ? (
        // Narrowed to nothing is not an empty shelf: say what found nothing, and
        // where the matches are if they're in the other stack.
        filtering ? (
          <p className="rr-stacks-note">
            {copy.noMatch} “{filtering}”.
            {otherEntries.length > 0 && (
              <> <button className="btn ghost" onClick={() => setTab(tab === "pile" ? "read" : "pile")}>
                {otherEntries.length} in {copy.other} →
              </button></>
            )}
          </p>
        ) : (
          <p className="rr-stacks-note">{copy.empty}</p>
        )
      ) : view === "spine" ? (
        <Shelf entries={visible} bookend onBookClick={onBookClick} />
      ) : (
        <div className="rr-cover-grid">
          {visible.map((entry, i) => (
            // `i % STACK_STEP` keeps the entrance stagger inside one batch. With
            // a raw index the 49th book would wait 2.4s to appear and the 96th
            // nearly 5s, so an appended batch would trickle in rather than land.
            // Identical to the old behaviour for the first 48.
            <BookCard key={entry.id} entry={entry} index={i % STACK_STEP} width={150} onClick={() => onBookClick(entry)} />
          ))}
        </div>
      )}
      {remaining > 0 && (
        <div className="rr-stacks-more">
          <button className="btn ghost rr-stacks-more-btn" onClick={() => setShown((n) => n + STACK_STEP)}>
            Show {Math.min(remaining, STACK_STEP)} more ↓
          </button>
          <div className="label">{remaining} more {remaining === 1 ? "book" : "books"} here</div>
        </div>
      )}
    </div>
  );
}

function Dashboard() {
  const { user } = useAuth();
  const {
    entries, analytics, stale,
    loading, generating, entriesError,
    addEntry, editEntry, removeEntry, finishBook, generate, ensureFresh, loadEntries,
    adoptProfile, acknowledgeShift,
  } = useJournal();

  const navigate = useNavigate();


  // Tabs are URL-driven so each view is deep-linkable and the browser back
  // button moves between them. `?view=` is the source of truth. [F1.6 / P5-4]
  const [searchParams, setSearchParams] = useSearchParams();
  const VALID_TABS = ["shelf", "dna"];
  const viewParam = searchParams.get("view");
  // `?view=patterns` was its own tab before the fold; keep old links working by
  // landing them on DNA, which now carries the patterns section.
  const normalized = viewParam === "patterns" ? "dna" : viewParam;
  const tab = VALID_TABS.includes(normalized) ? normalized : "shelf";
  const setTab = (id) => {
    if (id === "echoes") { navigate("/echoes"); return; }
    if (id === "journal") { navigate("/journal"); return; }
    // Keep the URL clean: the default tab drops the param entirely. A new history
    // entry (not replace) is what makes Back return to the previous tab.
    setSearchParams(id === "shelf" ? {} : { view: id });
  };

  const [modal, setModal] = useState(null);
  // The feeling a new book starts with, when opened from Patterns' "not tagged
  // yet". Cleared whenever the form closes, so no other way in inherits it.
  const [newFeeling, setNewFeeling] = useState(null);
  // ...and the book picked with "Log it" in Add book's search (§11 item 2).
  const [newBook, setNewBook] = useState(null);
  // ...and the feelings picked in the quick log before "More details" (G).
  const [newEmotions, setNewEmotions] = useState(null);
  useEffect(() => { if (!modal) { setNewFeeling(null); setNewBook(null); setNewEmotions(null); } }, [modal]);
  // Log it, the short way: the book picked in Add book's search (G).
  const [quickBook, setQuickBook] = useState(null);
  const [finishTarget, setFinishTarget] = useState(null);
  const [checkinTarget, setCheckinTarget] = useState(null);
  const [showImport, setShowImport] = useState(false);
  const [showTbr, setShowTbr] = useState(false);
  // `?add=book` / `?add=tbr`: the header's buttons on other pages land here,
  // where the forms live (#21). Consumed once, so Back doesn't reopen them.
  useEffect(() => {
    const add = searchParams.get("add");
    if (!add) return;
    if (add === "book") setModal("new");
    if (add === "tbr") setShowTbr(true);
    if (add === "import") setShowImport(true);
    const next = new URLSearchParams(searchParams);
    next.delete("add");
    setSearchParams(next, { replace: true });
  }, [searchParams, setSearchParams]);
  // Kept across a visit to a book page: "‹ Shelf" returns to the shelf as it was
  // left, filter, search, sort and view included.
  const [filterEmotion, setFilterEmotion] = useSessionState("bibliome_shelf_filter", null);
  const [searchQuery, setSearchQuery] = useSessionState("bibliome_shelf_search", "");
  const [sortBy, setSortBy] = useSessionState("bibliome_shelf_sort", "date");
  const [view, setView] = useSessionState("bibliome_shelf_view", "cover");
  // The Stacks / TBR switch sits in the filter row; the stacks below follow it.
  const [stack, setStack] = useSessionState("bibliome_shelf_stack", "read");
  const [toast, setToast] = useState(null);
  // The echo after a save: what that book did to the reader's DNA. [Aliveness F1]
  const [echo, setEcho] = useState(null);
  const clearEcho = useCallback(() => setEcho(null), []);

  // Deep links from the weekly digest: `?add=1` opens "Log a book", `?entry=<id>`
  // opens that book. The param is dropped once acted on, so Back and a refresh
  // don't reopen the modal.
  // Only the digest's own `?add=1`; book / tbr / import are handled above, and
  // reading them here too opened the empty form under Add book (G).
  const addParam = searchParams.get("add") === "1" ? "1" : null;
  const entryParam = searchParams.get("entry");
  useEffect(() => {
    if (!addParam && !entryParam) return;
    if (entryParam && loading) return;     // wait for the shelf to find the book
    if (addParam) {
      setModal("new");
      setSearchParams((p) => { p.delete("add"); p.delete("entry"); return p; }, { replace: true });
    } else if (entries.some((e) => e.id === entryParam)) {
      // An old link to a book opens its page, not the form.
      navigate(`/book/${entryParam}`, { replace: true });
    } else {
      setSearchParams((p) => { p.delete("entry"); return p; }, { replace: true });
    }
  }, [addParam, entryParam, loading, entries, setSearchParams, navigate]);

  // Every way into a book opens its page (read mode), never the edit form. The
  // shelf's scroll is remembered so "‹ Shelf" lands where the reader left it. A
  // book that hasn't reached the server yet (offline, temp id) has no page.
  const openBook = (b) => {
    if (String(b.id).startsWith("temp-")) { setModal(b); return; }
    try { sessionStorage.setItem("bibliome_shelf_scroll", String(window.scrollY)); } catch { /* ignore */ }
    navigate(`/book/${b.id}`);
  };
  useEffect(() => {
    if (loading) return;
    let y = null;
    try { y = sessionStorage.getItem("bibliome_shelf_scroll"); sessionStorage.removeItem("bibliome_shelf_scroll"); } catch { /* ignore */ }
    if (y !== null) window.scrollTo(0, Number(y));
  }, [loading]);

  const fabHidden = useFabHidden();

  // The DNA tab is one segmented view, not three stacked sections: the reading
  // (DNAView), the Register (progress), the Patterns (raw counts). Each is its
  // own long thing; showing one at a time keeps the tab from sprawling.
  const [dnaSection, setDnaSection] = useState("read");
  // Built from data the DNA tab already holds: the shelf (for the five life
  // milestones) and the DNA payload's own `earned`/`locked` rows (for the
  // readings). No extra request — good for the installed PWA.
  const register = useMemo(
    () => buildRegister(entries, analytics.profile),
    [entries, analytics.profile],
  );
  // Asked once, as the last step of signing up (G); AuthPage leaves the flag.
  // Otherwise only when the reader asks, from the DNA page or Settings.
  const [showReadFor, setShowReadFor] = useState(() => {
    try { return sessionStorage.getItem(ASK_READ_FOR) === "1"; } catch { return false; }
  });

  useEffect(() => { if (tab === "dna") trackEvent("dna_opened"); }, [tab]);

  useEffect(() => {
    if (tab !== "dna") return;
    ensureFresh("profile");
    // The patterns payload (stats + heatmap) is only needed once that section
    // is opened — a reader who never leaves "the read" never pays for it.
    if (dnaSection === "patterns") ensureFresh("patterns");
  }, [tab, dnaSection, ensureFresh]);

  const showToast = (message, type = "error") => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 4000);
  };

  const stats = useMemo(() => buildDashboardStats(entries), [entries]);

  // In-library search/filter [F2.7 / B2.9]. The whole library is already in
  // memory (getAllEntries), so title/author search + emotion filter run instantly
  // client-side — no round-trip per keystroke.
  const filteredEntries = useMemo(
    () => filterShelf(entries, { query: searchQuery, emotion: filterEmotion, sort: sortBy }),
    [entries, filterEmotion, searchQuery, sortBy],
  );

  // The shelf is two stacks: books that carry a reading, and the pile that does
  // not. Same filter/sort applies to both, so searching finds a book wherever
  // it sits. `openedBooks` is the same rule the DNA gate uses, so the two
  // surfaces can never disagree about which books count.
  const readEntries = useMemo(() => openedBooks(filteredEntries), [filteredEntries]);
  const pileEntries = useMemo(
    () => filteredEntries.filter((e) => e.status === "want_to_read"),
    [filteredEntries],
  );
  const pileTotal = useMemo(
    () => entries.filter((e) => e.status === "want_to_read").length,
    [entries],
  );

  // Ask the server what the book just saved did. GET /dna/profile recomputes
  // when the shelf has moved, so this one call is also what refreshes the DNA;
  // the echo is shown only if it is about THIS book (a second save in flight, or
  // an older cache, gets nothing rather than the wrong book's line).
  const showEchoFor = async (entryId) => {
    if (!entryId || String(entryId).startsWith("temp-")) return false;
    try {
      const prof = await getDNAProfile();
      adoptProfile(prof);
      if (prof?.echo && prof.echo.entry_id === String(entryId)) {
        setEcho(withProgress(prof));
        return true;
      }
    } catch { /* the save already succeeded; no echo is not an error */ }
    return false;
  };

  // Whether the open entry form holds unsaved changes. A ref: it only matters
  // at the moment of closing, so it needn't re-render anything.
  const entryDirty = useRef(false);
  const setEntryDirty = useCallback((d) => { entryDirty.current = d; }, []);
  // Every way out of the form — Escape, the backdrop, "cancel" — asks before
  // throwing a draft away (fix brief #11).
  const closeEntryModal = () => confirmDiscard(entryDirty.current, () => {
    entryDirty.current = false;
    setModal(null);
  }, modal === "new");

  const handleSaveEntry = async (data, existingId, { traceArc = false, collections = [] } = {}) => {
    const editing = existingId && !String(existingId).startsWith("temp-");
    const prev = editing ? entries.find((e) => e.id === existingId) : null;
    let saved;
    try {
      saved = editing ? await editEntry(existingId, data) : await addEntry(data);
      setModal(null);
    } catch (err) { showToast("Failed to save book"); return; }
    const filed = collections.length && saved?.id
      ? Promise.all(collections.map((c) => addCollectionItem(c, saved.id)))
      : null;
    // Collections picked in Add Book, filed now the book has an id (#20).
    filed?.catch(() => showToast("Shelved — but couldn't add it to a collection"));
    // A new book lands on its own page. "shelve it & trace its arc" opens the
    // three-beat flow there, whose own save shows the echo — so not here as well
    // (fix brief #7); otherwise the page shows the echo this save earned.
    if (!editing && saved?.id && !String(saved.id).startsWith("temp-")) {
      navigate(`/book/${saved.id}`, { state: { traceArc, echoFor: !traceArc && shouldEcho(prev, data),
        nudge: !traceArc && wantsFeeling(data, entries) } });
      return;
    }
    if (traceArc && saved?.id) { setFinishTarget(saved); return; }
    if (shouldEcho(prev, data)) showEchoFor(saved?.id ?? existingId);
  };
  // The whole library is already in memory, so "have I shelved this?" is a local
  // question — no lookup endpoint, no debounce, no round trip per keystroke.
  // Memoised because EntryModal recomputes the match inside a useMemo keyed on
  // this function's identity.
  const findDuplicate = useCallback(
    (fields) => findDuplicateEntry(entries, fields, {
      // Editing an existing book must not flag that book as its own duplicate.
      excludeId: modal && modal !== "new" ? modal.id : null,
    }),
    [entries, modal],
  );

  const handleDeleteEntry = async (id) => {
    try { await removeEntry(id); setModal(null); }
    catch (err) { showToast("Failed to delete book"); }
  };
  // Let errors propagate so FinishFlow can show them inline; toast only on success.
  const handleFinishBook = async (id, data) => {
    const saved = await finishBook(id, data);
    // The echo says more than "finished" when the book carries feelings.
    showEchoFor(id).then((shown) => { if (!shown) showToast("Book finished", "success"); });
    return saved;
  };
  const handleGenerateDNA = async () => {
    try { await generate(); setTab("dna"); showToast("Your DNA is ready.", "success"); }
    catch (err) { showToast(err.message || "Failed to generate DNA"); }
  };
  const handleSaveReadFor = async (values) => {
    await setReadFor(values);              // let errors surface inline in ReadForQuestion
    closeReadFor();
    showToast("Saved. The app will watch for the gap.", "success");
  };
  const closeReadFor = () => {
    try { sessionStorage.removeItem(ASK_READ_FOR); } catch { /* ignore */ }
    setShowReadFor(false);
  };
  const skipReadFor = closeReadFor;

  if (loading) return <div className="loading-screen"><div className="loading-text">Loading library...</div></div>;

  // The DNA gate counts books the reader opened, not rows on the shelf. A
  // want_to_read is excluded from DNA server-side, so counting it here would
  // offer "Read DNA" on a shelf the backend will refuse to profile [B2.2].
  const openedCount = openedBooks(entries).length;
  // DNA counts books with a feeling, and so do the gate and the progress bar.
  const taggedCount = taggedBooks(entries).length;
  const canGenerate = taggedCount >= MIN_BOOKS;
  const toSort = sortQueue(entries).length;

  return (
    <div className="app">
      <ReadingRoomHeader
        user={user}
        tab={tab}
        onAddBook={() => setShowTbr(true)}
        onRevealDNA={handleGenerateDNA}
        canGenerate={canGenerate}
        generating={generating}
        navigate={navigate}
        fabHidden={fabHidden}
      />

      <main>
        {tab === "shelf" && (
          <ErrorBoundary name="Shelf">
            {entriesError && entries.length === 0 ? (
              <ShelfError error={entriesError} onRetry={loadEntries} />
            ) : entries.length === 0 ? (
              <EmptyShelf onAddClick={() => setShowTbr(true)} onImport={() => setShowImport(true)} />
            ) : (
              <>
                <ReadingRoomHero
                  entries={entries}
                  stats={stats}
                  onBookClick={openBook}
                  onRevealDNA={handleGenerateDNA}
                  canGenerate={canGenerate}
                  generating={generating}
                />
                <MirrorCard />
                {!canGenerate && (
                  <div className="progress-wrap">
                    <div className="progress-info">
                      Books with a feeling<span className="progress-count">{taggedCount} / {MIN_BOOKS}</span>
                    </div>
                    <div className="progress-track">
                      <div className="progress-fill" style={{ width: `${Math.min(100, (taggedCount / MIN_BOOKS) * 100)}%` }} />
                    </div>
                  </div>
                )}
                {/* Into Sort your shelf: while DNA still waits, or once a pile of
                    books without a feeling has built up (an import). */}
                {toSort > 0 && (!canGenerate || toSort >= SORT_LINE_AT) && (
                  <p className="fw-shelf-line">
                    {toSort} {toSort === 1 ? "book" : "books"} without a feeling
                    <Link to="/sort">Sort a few →</Link>
                  </p>
                )}
                {taggedCount > 0 && <FeelingsNotice />}
                <ReadingRoomFilterBar
                  stack={stack}
                  onStack={setStack}
                  pileTotal={pileTotal}
                  entries={entries}
                  filter={filterEmotion}
                  onFilter={setFilterEmotion}
                  sort={sortBy}
                  onSort={setSortBy}
                  view={view}
                  onView={setView}
                  search={searchQuery}
                  onSearch={setSearchQuery}
                />
                <ReadingRoomStacks
                  readEntries={readEntries}
                  pileEntries={pileEntries}
                  view={view}
                  onBookClick={openBook}
                  totalCount={openedCount}
                  pileTotal={pileTotal}
                  tab={stack}
                  setTab={setStack}
                  filtering={searchQuery.trim() || (filterEmotion && EMOTIONS[filterEmotion]?.name) || null}
                />
              </>
            )}
          </ErrorBoundary>
        )}

        {tab === "dna" && (
          <div className="dna-tab">
            {/* One segmented view instead of three stacked sections. The read is
                the interpretation; the register is progress; the patterns are
                the raw counts behind both. Each is a long thing on its own.
                The wrapper is the sticky strip on a phone (see App.css) — it
                carries the page-ground backdrop and the status-bar inset so the
                switcher stays in reach on the long "patterns" scroll. */}
            <div className="dna-tabnav-wrap">
            <nav className="dna-tabnav" aria-label="DNA sections">
              {[
                ["read", "The read"],
                ...(register ? [["register", "Feelings"]] : []),
                ["patterns", "The patterns"],
              ].map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  className={`dna-tabnav-btn ${dnaSection === id ? "active" : ""}`}
                  aria-current={dnaSection === id ? "page" : undefined}
                  onClick={() => setDnaSection(id)}
                >
                  {label}
                </button>
              ))}
            </nav>
            </div>

            {dnaSection === "read" && searchParams.get("letter") && (
              <DigestLetterPin period={searchParams.get("letter")} />
            )}
            {dnaSection === "read" && (
              <ErrorBoundary name="DNA">
                <DNAView
                  profile={analytics.profile}
                  onEditReadFor={() => setShowReadFor(true)}
                  onSeePatterns={() => setDnaSection("patterns")}
                  bookCount={taggedCount}
                  firstFeelings={firstFeelings(entries)}
                  stats={analytics.stats}
                  onShiftSeen={acknowledgeShift}
                />
              </ErrorBoundary>
            )}

            {/* Everything the shelf has earned and what it's still short of —
                the five life milestones and the DNA gates in one ledger. */}
            {dnaSection === "register" && register && (
              <ErrorBoundary name="Register">
                <div className="dna-tab-panel">
                  <Register register={register} hideMasthead />
                </div>
              </ErrorBoundary>
            )}

            {/* Straight counts off the shelf — the heatmap and the full emotion
                ledger, no gate and no interpretation. */}
            {dnaSection === "patterns" && (
              <ErrorBoundary name="Patterns">
                <div className="dna-tab-panel">
                  {stale.stats || stale.heatmap
                    ? <div className="loading-screen"><div className="loading-text">Reading your patterns...</div></div>
                    : <Patterns stats={analytics.stats} heatmap={analytics.heatmap} embedded hideMasthead
                        blindSpots={analytics.profile?.archetype?.blind_spots}
                        onAddWithFeeling={(id) => { setNewFeeling(id); setModal("new"); }} />}
                </div>
              </ErrorBoundary>
            )}
          </div>
        )}
      </main>

      {modal && (
        <Modal
          onClose={closeEntryModal}
          ariaLabel={modal === "new" ? "Add a book" : "Edit book"}
          className="rr-modal-card"
          backdropClassName="rr-modal-backdrop"
        >
          <EntryModal
            // EntryModal seeds every field from `entry` in useState initialisers,
            // which only run on mount — so swapping to the already-shelved copy
            // has to remount it, or the new-entry form state would survive the
            // switch and quietly overwrite the book they asked to open.
            key={modal === "new" ? "new" : modal.id}
            entry={modal === "new" ? null : modal}
            initialFeeling={modal === "new" ? newFeeling : null}
            initialBook={modal === "new" ? newBook : null}
            initialEmotions={modal === "new" ? newEmotions : null}
            onSave={handleSaveEntry}
            onDelete={handleDeleteEntry}
            onClose={closeEntryModal}
            onDirtyChange={setEntryDirty}
            onFinish={(entry) => { setModal(null); setFinishTarget(entry); }}
            onCheckin={(entry) => { setModal(null); setCheckinTarget(entry); }}
            findDuplicate={findDuplicate}
            onOpenExisting={(existing) => { setModal(null); openBook(existing); }}
          />
        </Modal>
      )}

      {checkinTarget && (
        <Modal
          onClose={() => setCheckinTarget(null)}
          ariaLabel={`Check in on ${checkinTarget.title || "book"}`}
          className="rr-modal-card"
          backdropClassName="rr-modal-backdrop"
        >
          <CheckinPanel entry={checkinTarget} onClose={() => setCheckinTarget(null)} />
        </Modal>
      )}

      {showImport && (
        <Modal
          onClose={() => setShowImport(false)}
          ariaLabel="Import your library"
          className="rr-modal-card"
          backdropClassName="rr-modal-backdrop"
        >
          <ImportModal onClose={() => setShowImport(false)} onImported={loadEntries} />
        </Modal>
      )}

      {showTbr && (
        <Modal
          onClose={() => setShowTbr(false)}
          ariaLabel="Add a book"
          className="rr-modal-card"
          backdropClassName="rr-modal-backdrop"
        >
          <TbrQuickAdd
            onClose={() => setShowTbr(false)}
            onOpen={(id, book) => { setShowTbr(false); navigate(`/books/${id}`, { state: { book } }); }}
            onLog={(book) => { setShowTbr(false); setQuickBook(book); }}
            onManual={() => { setShowTbr(false); setModal("new"); }}
            onImport={() => { setShowTbr(false); setShowImport(true); }}
          />
        </Modal>
      )}

      {quickBook && (
        <Modal
          onClose={() => setQuickBook(null)}
          ariaLabel={`Log ${quickBook.title}`}
          className="rr-modal-card"
          backdropClassName="rr-modal-backdrop"
        >
          <QuickLog
            book={quickBook}
            onClose={() => setQuickBook(null)}
            onSave={async (data) => { await handleSaveEntry(data, null); setQuickBook(null); }}
            onMore={(emotions) => { setNewBook(quickBook); setNewEmotions(emotions); setQuickBook(null); setModal("new"); }}
          />
        </Modal>
      )}


      {showReadFor && (
        <Modal
          onClose={skipReadFor}
          ariaLabel="What do you read for"
          className="rr-modal-card"
          backdropClassName="rr-modal-backdrop"
        >
          <ReadForQuestion
            value={analytics.profile?.reads_for || []}
            saveLabel={entries.length ? "Save changes" : "Save"}
            onSave={handleSaveReadFor}
            onSkip={skipReadFor}
          />
        </Modal>
      )}

      {finishTarget && (
        <Modal
          onClose={() => setFinishTarget(null)}
          ariaLabel={`Finish ${finishTarget.title || "book"}`}
          className="rr-modal-card"
          backdropClassName="rr-modal-backdrop"
        >
          <FinishFlow
            entry={finishTarget}
            onFinish={handleFinishBook}
            onClose={() => setFinishTarget(null)}
          />
        </Modal>
      )}
      {echo ? (
        <EchoCard echo={echo} onOpen={() => setTab("dna")} onAddAnother={() => setShowTbr(true)} onDone={clearEcho} />
      ) : toast && <div className={`toast toast-${toast.type}`} role="status" aria-live="polite" onClick={() => setToast(null)}>{toast.message}</div>}
    </div>
  );
}

/* A book read and saved without a feeling, while DNA still waits: say once that
   a feeling is what counts (G). Not for "it was fine" — that is an answer. */
function wantsFeeling(data, entries) {
  return data.status !== "want_to_read" && !data.felt_fine && !data.emotions?.length
    && taggedBooks(entries).length < MIN_BOOKS;
}

/* Add book, opened over whatever page the reader is on (ui brief 3) rather than
   sending them to the shelf first: the search, then the form for "Log it" or a
   book added by hand. A new book still lands on its own page, as from the shelf. */
function AddInPlace({ onClose, book = null }) {
  // null: the search · { book }: the form, with that book or none filled in.
  const [form, setForm] = useState(book && { book, quick: true });
  const { entries, addEntry } = useJournal();
  const navigate = useNavigate();
  const [error, setError] = useState(null);
  const dirty = useRef(false);
  const setDirty = useCallback((d) => { dirty.current = d; }, []);
  const close = () => confirmDiscard(dirty.current, () => { dirty.current = false; onClose(); }, true);
  const findDuplicate = useCallback((fields) => findDuplicateEntry(entries, fields, { excludeId: null }), [entries]);
  const save = async (data, _id, { traceArc = false, collections = [] } = {}) => {
    let saved;
    try { saved = await addEntry(data); } catch { setError("Couldn’t save that book. Try again."); return; }
    collections.forEach((c) => addCollectionItem(c, saved.id).catch(() => {}));
    onClose();
    if (saved?.id && !String(saved.id).startsWith("temp-")) {
      navigate(`/book/${saved.id}`, { state: { traceArc, echoFor: !traceArc && shouldEcho(null, data),
        nudge: !traceArc && wantsFeeling(data, entries) } });
    }
  };
  if (!form) {
    return (
      <Modal onClose={onClose} ariaLabel="Add a book" className="rr-modal-card" backdropClassName="rr-modal-backdrop">
        <TbrQuickAdd onClose={onClose}
          onOpen={(id, book) => { onClose(); navigate(`/books/${id}`, { state: { book } }); }}
          onLog={(book) => setForm({ book, quick: true })} onManual={() => setForm({ book: null })}
          onImport={() => { onClose(); navigate("/?add=import"); }} />
      </Modal>
    );
  }
  if (form.quick) {
    return (
      <Modal onClose={onClose} ariaLabel={`Log ${form.book.title}`} className="rr-modal-card" backdropClassName="rr-modal-backdrop">
        <QuickLog
          book={form.book}
          onClose={onClose}
          onSave={(data) => save(data)}
          onMore={(emotions) => setForm({ book: form.book, emotions })}
        />
        {error && <div className="toast toast-error" role="alert" onClick={() => setError(null)}>{error}</div>}
      </Modal>
    );
  }
  return (
    <Modal onClose={close} ariaLabel="Add a book" className="rr-modal-card" backdropClassName="rr-modal-backdrop">
      <EntryModal
        entry={null}
        initialBook={form.book}
        initialEmotions={form.emotions || null}
        onSave={save}
        onClose={close}
        onDirtyChange={setDirty}
        findDuplicate={findDuplicate}
        onOpenExisting={(existing) => { onClose(); navigate(`/book/${existing.id}`); }}
      />
      {error && <div className="toast toast-error" role="alert" onClick={() => setError(null)}>{error}</div>}
    </Modal>
  );
}

/* The header on every signed-in route that isn't the Dashboard (which draws its
   own): the same logo, Add book, bell, settings and profile as the
   shelf (fix brief #21). The tabs stay desktop-only here — phones get the fixed
   bottom bar from each page. */
export function RouteRibbon() {
  const { pathname, state } = useLocation();
  const { user } = useAuth();
  const navigate = useNavigate();
  const [adding, setAdding] = useState(null);      // null | { book? }
  // "I've read it" on a book's page, tapped now or before signing up. Used once:
  // cleared from the history entry, so Back and a refresh don't open it again.
  useEffect(() => {
    if (state?.then !== "log" || !state.book) return;
    setAdding({ book: state.book });
    navigate(pathname, { replace: true, state: { book: state.book } });
  }, [state, pathname, navigate]);
  if (pathname === "/") return null;
  // The book page (and its edit form) is part of the shelf, so Shelf stays lit.
  const active = pathname.startsWith("/echoes") ? "echoes"
    : pathname.startsWith("/journal") ? "journal"
    : /^\/books?\//.test(pathname) ? "shelf" : null;
  return (
    <>
    <ReadingRoomHeader
      user={user}
      tab={active}
      onAddBook={() => setAdding({})}
      canGenerate={false}
      navigate={navigate}
      ribbonOnly
    />
    {adding && <AddInPlace book={adding.book} onClose={() => setAdding(null)} />}
    </>
  );
}

function AuthedLayout() {
  const { authed } = useAuth();
  const navigate = useNavigate();

  // Push stays on once it has been allowed: re-register silently on every load
  // so a cleared cache, a reinstall, or a pruned server row doesn't quietly
  // leave someone unsubscribed. Never prompts — see autoSubscribeIfGranted.
  useEffect(() => {
    if (authed) autoSubscribeIfGranted();
  }, [authed]);

  // The one live connection for the session — messages and notifications push
  // in over it. Every consuming surface still polls as a fallback.
  useEffect(() => {
    if (!authed) return;
    startRealtime();
    return () => stopRealtime();
  }, [authed]);

  // The weekly digest arrives at 9am in the reader's own timezone, so the server
  // has to know it. Readers still on the default (UTC) get the browser's, once.
  // ponytail: someone who deliberately picked UTC while elsewhere gets moved
  // once; they can set it back in Settings, and it won't be changed again.
  useEffect(() => {
    if (!authed) return;
    let synced = false;
    try { synced = !!localStorage.getItem("bibliome_tz_synced"); } catch { /* private mode */ }
    if (synced) return;
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    getNotificationPrefs().then((prefs) => {
      if (prefs && prefs.timezone === "UTC" && tz && tz !== "UTC") return updateNotificationPrefs({ timezone: tz });
    }).then(() => {
      try { localStorage.setItem("bibliome_tz_synced", "1"); } catch { /* ignore */ }
    }).catch(() => { /* try again next load */ });
  }, [authed]);

  // Signing in returns you to wherever you were headed: a digest, a book, an
  // invitation. Parked by SignedOutRoot (or the invite page). [#5]
  useEffect(() => {
    if (!authed) return;
    const then = takeThen();               // and what they had tapped there
    const to = takeReturn();
    if (to) navigate(to, { replace: true, state: then });
  }, [authed, navigate]);

  if (!authed) return <Navigate to="/login" replace />;
  return (
    <JournalProvider>
      {/* The journal's key state is mounted here, not on /journal, so the
          password captured at login can unwrap the data key while it still
          exists in memory. Both providers are inert until the journal is
          unlocked, and PrivateJournalProvider fetches nothing before then. */}
      <JournalKeyProvider>
        <PrivateJournalProvider>
          <RouteRibbon />
          <GuestShelfMove />
          <Outlet />
        </PrivateJournalProvider>
      </JournalKeyProvider>
    </JournalProvider>
  );
}

// A page that arrived already written (a book's, from the server) stays on screen
// until the app can draw it, instead of blinking out for the loader.
const SENT = document.querySelector("#root > .bk[data-static]")?.outerHTML;
const SENT_AT = location.pathname;
const RouteLoader = () => (SENT && location.pathname === SENT_AT
  ? <div dangerouslySetInnerHTML={{ __html: SENT }} />
  : <div className="loading-screen" aria-busy="true" />);

// A React SPA answers every URL with 200, so an unknown path silently rendered
// nothing. `noindex` is what keeps those soft-404s out of the index for any
// crawler that fetches the page. [#4]
function NotFound() {
  useHead({ robots: "noindex, nofollow", title: "Not found — Bibliome" });
  return (
    <div className="loading-screen" style={{ flexDirection: "column", gap: 16 }}>
      <p>That page doesn't exist.</p>
      <Link to="/">Back to Bibliome</Link>
    </div>
  );
}

export default function App() {
  const { authed, loading } = useAuth();
  const navigate = useNavigate();
  const updateReady = useAppUpdate();

  // Pull the canonical emotion vocabulary from the server once at boot so labels
  // and colors can never drift from the backend. Best-effort: the local seed is
  // already canonical, so a failure just leaves the seed in place. [F1.5 / B2.10]
  useEffect(() => {
    getEmotionVocab().then(hydrateEmotions).catch(() => {});
  }, []);

  const [visitor] = useState(looksLikeVisitor);
  if (loading && !visitor) return <RouteLoader />;

  return (
    <ThemeProvider>
    <UpdateBanner show={updateReady} />
    <Suspense fallback={<RouteLoader />}>
      <Routes>
        {/* A new address that isn't prerendered must also be added to the app's
            list in the backend's deploy/bibliome.nginx.conf, or the server
            answers it with a 404. */}
        <Route path="/s/:token" element={<SharedCardPage />} />
        <Route path="/reset-password" element={<ResetPasswordPage />} />
        {/* Top-level, not under the authed layout: someone deciding whether to
            sign up is exactly who needs to read these. */}
        <Route path="/privacy" element={<LegalPage />} />
        <Route path="/terms" element={<LegalPage />} />
        {/* Marketing content, top-level for the same reason as the legal pages:
            the reader who needs them has no account yet. These are prerendered
            to their own HTML files at build time, so a crawler gets the full
            text without running any of this. */}
        <Route path="/archetypes" element={<ArchetypeIndexPage />} />
        <Route path="/archetypes/:slug" element={<ArchetypePage />} />
        <Route path="/vs/:slug" element={<ComparePage />} />
        <Route path="/book-tracker-without-star-ratings" element={<StarFreePage />} />
        <Route path="/about" element={<AboutPage />} />
        <Route path="/reading-dna" element={<ReadingDNAPage />} />
        {/* Books are open; signed in, these addresses are the member pages below. */}
        {!authed && <Route path="/books" element={<VisitorSearchPage />} />}
        {!authed && <Route path="/books/:bookId" element={<VisitorBookPage />} />}
        {!authed && <Route path="/echoes" element={<VisitorEchoesPage />} />}
        <Route path="/login" element={authed ? <Navigate to="/" replace /> : <AuthPage />} />
        {/* Top-level, like the other capability links: an invite has to open for
            a signed-out reader too, so it can name the collection and then send
            them to sign in — rather than bouncing them to a login page that
            explains nothing. [#5] */}
        <Route path="/collections/join/:token" element={<JoinCollectionPage />} />

        <Route
          path="/"
          element={
            authed
              ? <AuthedLayout />
              : <SignedOutRoot onGetStarted={(mode) => navigate(mode === "register" ? "/login?mode=register" : "/login")} />
          }
        >
          <Route index element={<Dashboard />} />
          {/* DNA is a view of the Dashboard (`/?view=dna`, what the tab bar
              writes), but /dna is what people type and share — it was a 404
              beside the real /journal, /me… routes (fix brief #22). */}
          <Route path="dna" element={<Navigate to="/?view=dna" replace />} />
          {/* One shelf entry, read-only: what the reader recorded about the book.
              Editing is behind its Edit button. Owner only (the API answers 404). */}
          <Route path="book/:entryId" element={<BookPage />} />
          {/* The book itself, on your shelf or not: blurb, opening, preview. */}
          <Route path="books" element={<Navigate to="/" replace />} />
          <Route path="books/:bookId" element={<AboutBookPage />} />
          <Route path="echoes" element={<EchoesPage />} />
          <Route path="resonance" element={<ResonancePage />} />
          <Route path="resonance/:threadId" element={<ResonancePage />} />
          <Route path="journal/*" element={<JournalPage />} />
          <Route path="sort" element={<SortShelfPage />} />
          <Route path="me" element={<ProfilePage />} />
          {/* Authed, not top-level: /profile/{handle} requires a signed-in
              viewer to resolve blocks and visibility, so a signed-out visit
              could only ever render "not found". The public, shareable surface
              is /s/:token — this one is for readers who are already here. */}
          <Route path="u/:username" element={<PublicProfile />} />
          {/* The discussion is a PAGE, not a panel inside the collection
              drawer: a conversation grows, and the drawer is a fold in a modal
              on the profile page. [#6] */}
          <Route path="collections" element={<CollectionsPage />} />
          <Route path="collections/:collectionId/discussion" element={<CollectionChatPage />} />
          <Route path="collections/:collectionId/discussion/:bookId" element={<CollectionChatPage />} />
          <Route path="settings" element={<SettingsPage />} />
          <Route path="digest/:period" element={<DigestPage />} />
          <Route path="admin" element={<AdminPage />} />
        </Route>

        <Route path="*" element={<NotFound />} />
      </Routes>
    </Suspense>
    </ThemeProvider>
  );
}