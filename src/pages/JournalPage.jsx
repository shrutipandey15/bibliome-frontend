import { Link, Route, Routes } from "react-router-dom";
import { ArrowLeft, Lock } from "lucide-react";
import ThemeToggle from "../components/ThemeToggle";
import TabBar from "../components/TabBar";
import { useJournalKey } from "../contexts/JournalKeyContext";
import { usePrivateJournal } from "../contexts/PrivateJournalContext";
import JournalSetup from "../components/journal/JournalSetup";
import JournalLock from "../components/journal/JournalLock";
import JournalList from "../components/journal/JournalList";
import JournalEntry from "../components/journal/JournalEntry";
import JournalEditor from "../components/journal/JournalEditor";
import "../components/journal/journal.css";

/**
 * The journal shell — a state machine over the key, and nothing else.
 *
 *   loading  → a held breath while GET /journal/key answers
 *   absent   → first run: setup, which is the one wall in this feature
 *   locked   → the key isn't in this tab. Password, or recovery code.
 *   unlocked → list (/journal), entry (/journal/:id), editor (/journal/new,
 *              /journal/:id/edit)
 *
 * The order matters: there is no route into the writing surface that doesn't
 * pass through a live key. A "write now, set up encryption later" path would
 * mean prose sitting somewhere unsealed, and there is nowhere for it to sit.
 */
export default function JournalPage() {
  return (
    <>
      <JournalBody />
      {/* Phones only — see EchoesPage. Journal is a route, not a Dashboard tab,
          so without this the bottom bar disappeared the moment you used it. */}
      <TabBar active="journal" barOnly />
    </>
  );
}

function JournalBody() {
  const { status, error } = useJournalKey();

  if (status === "loading") {
    return <div className="jr-shell jr-shell--gate"><div className="jr-quiet">Checking your journal…</div></div>;
  }
  if (status === "error") {
    return (
      <div className="jr-shell jr-shell--gate">
        <div className="jr-quiet">
          Couldn't reach your journal ({error?.kind || "server error"}). Nothing is
          lost — try again in a moment.
        </div>
      </div>
    );
  }
  if (status === "absent") {
    return <div className="jr-shell jr-shell--gate"><JournalSetup /></div>;
  }
  if (status === "locked") {
    return <div className="jr-shell jr-shell--gate"><JournalLock /></div>;
  }
  return <UnlockedJournal />;
}

function UnlockedJournal() {
  const { lock, rewrapWarning, dismissRewrapWarning } = useJournalKey();

  return (
    <div className="jr-shell">
      <nav className="jr-bar">
        <Link to="/" className="jr-icon-btn" aria-label="Shelf">
          <ArrowLeft size={16} />
        </Link>
        <Link to="/journal" className="jr-wordmark">The <em>Journal</em></Link>
        <div className="jr-bar-right">
          {/* The promise, kept in view — it is why everything else here is shaped
              the way it is. */}
          <span className="jr-seal">end-to-end encrypted</span>
          <ThemeToggle className="jr-icon-btn jr-icon-btn--ruled" />
          {/* Locking is a real affordance, not a settings-menu curiosity: it's the
              one action that takes the key out of memory without closing the tab. */}
          <button
            type="button"
            className="jr-icon-btn jr-icon-btn--ruled"
            onClick={lock}
            aria-label="Lock the journal"
          >
            <Lock size={15} />
          </button>
        </div>
      </nav>

      {rewrapWarning && (
        <div className="jr-quiet" role="status">
          {rewrapWarning}{" "}
          <button type="button" className="jr-link jr-link-quiet" onClick={dismissRewrapWarning}>
            Dismiss
          </button>
        </div>
      )}

      <Routes>
        <Route index element={<JournalList />} />
        <Route path="new" element={<JournalEditor />} />
        <Route path=":id" element={<JournalEntry />} />
        <Route path=":id/edit" element={<JournalEditor />} />
      </Routes>
    </div>
  );
}
