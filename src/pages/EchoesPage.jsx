import { useState, useEffect, useCallback, useRef } from "react";
import { chipStyle } from "../services/contrast";
import { useNavigate, useSearchParams } from "react-router-dom";
import { ChevronDown, Plus } from "lucide-react";
import { EMOTIONS, getEmotionFamilies } from "../services/emotions";
import {
  getEchoFeed, blockHandle, muteHandle, reportEcho, reportReply,
} from "../services/api";
import Modal from "../components/Modal";
import { useJournal } from "../contexts/JournalContext";
import TabBar from "../components/TabBar";
import EchoCard from "../components/echo/EchoCard";
import EchoComposer from "../components/echo/EchoComposer";
import EchoThread from "../components/echo/EchoThread";
import ReportModal from "../components/echo/ReportModal";
import useFabHidden from "../hooks/useFabHidden";
import "./EchoesPage.css";

/**
 * Echo — the single public surface. [Phase 3 / F3.3]
 *
 * Structurally incapable of becoming a social feed:
 *   - chronological, keyset-paginated, ENDS with an explicit "you're caught up"
 *   - renders NO counts of any kind (no trending, no "echo of the day", no totals)
 *   - no path from the feed to a person's other content or a profile [F3.7]
 *
 * The layout is two columns because the page has two jobs and they don't belong
 * to each other: a column you READ, and a rail you ACT from. The twenty-one
 * emotions used to sit as a chip wall above the feed, where they read as
 * twenty-one equal buttons; in the rail they read as an index, grouped by the
 * families the vocabulary already has.
 */
// The "your echoes" view needs `?mine=true` on GET /echoes/feed, which the
// backend does not implement (app/routers/echo.py reads cursor/limit/book_title/
// book_author/emotion/prompt_id and ignores anything else). An ignored param
// returns the everyone-feed — so shipping the toggle labels a public feed as
// "yours", which is the one lie this surface cannot afford: it invites someone
// to reread what they think is only theirs.
//
// Everything downstream (state, queries, both empty states, the private-counts
// note) is already written and correct. Flip this the day the param lands.
export const MINE_FILTER_SUPPORTED = false;

export default function EchoesPage() {
  const navigate = useNavigate();
  const { entries } = useJournal();
  const fabHidden = useFabHidden();
  // `?echo=<id>` opens straight into that thread — the landing point for an
  // "someone replied to your echo" notification. Read once, on mount: it's an
  // entry point, not a live binding, and re-reading it would reopen the thread
  // every time the reader closed it.
  const [searchParams] = useSearchParams();
  const deepLinkEchoId = useRef(searchParams.get("echo"));
  const [echoes, setEchoes] = useState([]);
  const [cursor, setCursor] = useState(null);
  const [caughtUp, setCaughtUp] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState(null);
  const [emotion, setEmotion] = useState(null); // "a feeling" anchor view
  // "your echoes" — composes WITH the emotion anchor rather than replacing it, so
  // "my echoes tagged grief" is one query on the server. [B: ?mine=true]
  const [mine, setMine] = useState(false);

  const [composing, setComposing] = useState(false);
  const [feelSheet, setFeelSheet] = useState(false);
  // EchoThread fetches the echo itself from its id, so `{ id }` is the whole of
  // what a deep link needs to hand it.
  const [threadEcho, setThreadEcho] = useState(
    () => (deepLinkEchoId.current ? { id: deepLinkEchoId.current } : null),
  );
  const [reportTarget, setReportTarget] = useState(null); // { echo } or { echo, reply }
  const [toast, setToast] = useState(null);
  // Handles the viewer has muted/blocked — their replies never render inline. [F6.5]
  const [hiddenHandles, setHiddenHandles] = useState(() => new Set());

  const showToast = (message, type = "success") => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 3500);
  };

  // Load the first page for the current anchor. Resets the list.
  // A rapid filter change can make an earlier request's response land after a
  // later one's — `loadSeq` lets a resolving call check it's still the latest
  // before touching state, so a slow "old" response can't overwrite a newer one.
  const loadSeq = useRef(0);
  const loadFirst = useCallback(async (emo, onlyMine) => {
    const seq = ++loadSeq.current;
    setLoading(true);
    setError(null);
    try {
      const data = await getEchoFeed({ emotion: emo || null, mine: onlyMine });
      if (seq !== loadSeq.current) return;
      setEchoes(data.echoes || []);
      setCursor(data.next_cursor || null);
      setCaughtUp(!!data.caught_up);
    } catch (err) {
      if (seq !== loadSeq.current) return;
      setError(err.kind ? err : { kind: "server" });
    }
    if (seq === loadSeq.current) setLoading(false);
  }, []);

  useEffect(() => { loadFirst(emotion, mine); }, [emotion, mine, loadFirst]);

  const loadMore = async () => {
    if (loadingMore || caughtUp || !cursor) return;
    setLoadingMore(true);
    try {
      const data = await getEchoFeed({ cursor, emotion: emotion || null, mine });
      setEchoes((prev) => [...prev, ...(data.echoes || [])]);
      setCursor(data.next_cursor || null);
      setCaughtUp(!!data.caught_up);
    } catch {
      showToast("Couldn't load more", "error");
    }
    setLoadingMore(false);
  };

  const hide = (handle) => setHiddenHandles((s) => new Set(s).add(handle));

  // Safety actions
  const doMute = async (echo) => {
    try { await muteHandle(echo.handle); hide(echo.handle); setEchoes((p) => p.filter((e) => e.handle !== echo.handle)); showToast(`Muted @${echo.handle}`); }
    catch { showToast("Couldn't mute", "error"); }
  };
  const doBlock = async (echo) => {
    try { await blockHandle(echo.handle); hide(echo.handle); setEchoes((p) => p.filter((e) => e.handle !== echo.handle)); showToast(`Blocked @${echo.handle}`); }
    catch { showToast("Couldn't block", "error"); }
  };
  const submitReport = async (category) => {
    if (reportTarget?.reply) await reportReply(reportTarget.echo.id, reportTarget.reply.id, category);
    else await reportEcho(reportTarget.echo.id, category);
  };

  const activeEmo = emotion ? EMOTIONS[emotion] : null;

  return (
    <div className="echoes-page">
      <div className="ep-main">
        <header className="ep-masthead">
          <div>
            <div className="label-plain">The one public room</div>
            <h1 className="page-h1 ep-h1">Echoes</h1>
            <p className="page-dek ep-dek">
              No followers. No likes. Just what books did to people.
            </p>
          </div>
        </header>
        <div className="ep-phone-head">
          <span className="label-sm ep-phone-eyebrow">echo</span>
          <div className="ep-phone-actions">
            <button type="button" className="ep-phone-write" onClick={() => setComposing(true)}>
              Write one
            </button>
          </div>
        </div>

        {/* WHOSE — everyone vs your own. It composes with the feeling anchor in
            the rail: "your echoes" + "grief" is one query. */}
        <div className="ep-scope">
          {MINE_FILTER_SUPPORTED && (
            <div className="ep-seg" role="group" aria-label="Whose echoes">
              <button aria-pressed={!mine} onClick={() => setMine(false)}>everyone</button>
              <button aria-pressed={mine} onClick={() => setMine(true)}>your echoes</button>
            </div>
          )}
          {activeEmo && (
            <button
              className="ep-active-filter"
              onClick={() => setEmotion(null)}
              aria-label={`Clear the ${(activeEmo.name || emotion)} filter`}
            >
              <span className="swatch" style={{ background: activeEmo.color }} />
              {(activeEmo.name || emotion).toLowerCase()} ✕
            </button>
          )}
          {/* Phones only (CSS-hidden above 640, where the rail carries this).
              Same trigger+sheet shape as the Shelf's filter-by-feeling, so it's
              a pattern already learned rather than a new one. */}
          <button
            className="ep-feel-trigger"
            onClick={() => setFeelSheet(true)}
            aria-haspopup="dialog"
          >
            <span className="ep-feel-trigger-label">a feeling</span>
            <span className="ep-feel-trigger-value">
              {activeEmo ? (
                <>
                  <span className="swatch" style={{ background: activeEmo.color }} />
                  {(activeEmo.name || emotion).toLowerCase()}
                </>
              ) : "any"}
              <ChevronDown size={15} aria-hidden="true" />
            </span>
          </button>
          <p className="ep-order">Chronological</p>
        </div>

        {/* The private-counts promise, stated where the counts appear. */}
        {mine && (
          <p className="ep-mine-note">
            Your echoes, and what came back. Nobody else sees these numbers.
          </p>
        )}

        {loading ? (
          <div className="ep-skeleton" role="status" aria-label="Loading echoes">
            {[0, 1, 2].map((i) => <div key={i} className="ep-skel" />)}
          </div>
        ) : error ? (
          <div className="ep-notice error" role="alert">
            <div className="ep-notice-kicker">couldn't reach the room</div>
            <h2>That one's on us.</h2>
            <p>Our end broke, not yours. Nothing you wrote went anywhere.</p>
            <button className="btn" onClick={() => loadFirst(emotion, mine)}>Try again</button>
          </div>
        ) : echoes.length === 0 ? (
          <div className="ep-notice ep-notice--empty">
            <h2>
              {mine
                ? (emotion ? "You haven't echoed this feeling." : "You haven't said anything yet.")
                : (emotion ? "Nobody has echoed this feeling." : "Empty.")}
            </h2>
            {/* Your own empty shelf is not a silent room — don't tell the author to
                "go first" among their own echoes. */}
            <p className="italic">
              {mine
                ? "Whatever the last book did to you goes here."
                : "Someone has to go first and it may as well be you."}
            </p>
            <button className="btn brass" onClick={() => setComposing(true)}>Write an echo</button>
          </div>
        ) : (
          <div className="ep-feed">
            {echoes.map((echo) => (
              <EchoCard
                key={echo.id}
                echo={echo}
                onReadMore={setThreadEcho}
                onReport={(e) => setReportTarget({ echo: e })}
                onMute={doMute}
                onBlock={doBlock}
                onToast={showToast}
                hiddenHandles={hiddenHandles}
              />
            ))}

            {/* Feeds end. Explicit, calm terminus — no infinite scroll. */}
            {caughtUp ? (
              <div className="ep-caughtup">
                <div className="ep-caughtup-glyph" aria-hidden="true">◆</div>
                <div className="ep-caughtup-line">that's it. you're caught up.</div>
                {/* Naming the design as deliberate: the feed stopping is the feature. */}
                <div className="ep-caughtup-sub">go read something.</div>
                <button className="ep-caughtup-cta" onClick={() => setComposing(true)}>
                  Add your own →
                </button>
              </div>
            ) : (
              <button className="ep-more" onClick={loadMore} disabled={loadingMore}>
                {loadingMore ? "Loading…" : "Load older echoes"}
              </button>
            )}
          </div>
        )}
      </div>

      <FeelingRail
        entries={entries}
        emotion={emotion}
        onEmotion={setEmotion}
        onCompose={() => setComposing(true)}
      />

      {composing && (
        <Modal onClose={() => setComposing(false)} ariaLabel="Write an echo" className="ec-modal-card" backdropClassName="rr-modal-backdrop">
          <EchoComposer
            onPosted={(echo) => { if (!emotion || echo?.primary_emotion === emotion) setEchoes((p) => [echo, ...p]); showToast("Echo posted"); }}
            onClose={() => setComposing(false)}
          />
        </Modal>
      )}

      {threadEcho && (
        <Modal onClose={() => setThreadEcho(null)} ariaLabel="Echo thread" className="et-modal-card" backdropClassName="rr-modal-backdrop">
          <EchoThread
            echoId={threadEcho.id}
            onReport={(reply) => setReportTarget({ echo: threadEcho, reply })}
            onClose={() => setThreadEcho(null)}
          />
        </Modal>
      )}

      {reportTarget && (
        <Modal onClose={() => setReportTarget(null)} ariaLabel="Report content" className="rr-modal-card" backdropClassName="rr-modal-backdrop">
          <ReportModal onSubmit={submitReport} onClose={() => setReportTarget(null)} />
        </Modal>
      )}

      {toast && <div className={`toast toast-${toast.type}`} onClick={() => setToast(null)}>{toast.message}</div>}

      {feelSheet && (
        <Modal
          onClose={() => setFeelSheet(false)}
          ariaLabel="Filter by feeling"
          className="rr-modal-card"
          backdropClassName="rr-modal-backdrop"
        >
          <div className="ep-feel-sheet">
            <div className="label rr-sheet-head">a feeling</div>
            <button
              className={`chip ${!emotion ? "active" : ""}`}
              style={{ "--chip-c": "var(--ink)" }}
              onClick={() => { setEmotion(null); setFeelSheet(false); }}
            >
              <span className="swatch" />any feeling
            </button>
            {getEmotionFamilies().map(({ family, emotions }) => (
              <div className="ep-feel-sheet-fam" key={family}>
                <div className="ep-fam-name">{family}</div>
                <div className="ep-feel-sheet-chips">
                  {emotions.map(([id, e]) => (
                    <button
                      key={id}
                      className={`chip ${emotion === id ? "active" : ""}`}
                      style={chipStyle(e.color)}
                      onClick={() => { setEmotion(emotion === id ? null : id); setFeelSheet(false); }}
                    >
                      <span className="swatch" />
                      {(e.name || id).toLowerCase()}
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </Modal>
      )}

      {/* Phones only. Without it, tapping ECHO in the bottom bar navigated to a
          page with no bottom bar — a persistent control that vanished on use. */}
      <TabBar
        active="echoes"
        barOnly
        fab={
          <button
            className={`rr-fab ${fabHidden ? "is-hidden" : ""}`}
            onClick={() => setComposing(true)}
            aria-label="Write an echo"
          >
            <Plus size={26} aria-hidden="true" />
          </button>
        }
      />
    </div>
  );
}

/**
 * The rail. Two things: the one action this page has, and the feeling index.
 *
 * Grouped by family because "grief" and "boredom" are not siblings, and a flat
 * row of twenty-one chips asserted that they were. The families come from the
 * server's own vocabulary, so this never drifts from the tagging surfaces.
 */
const RAIL_CAP = 6;

function FeelingRail({ entries, emotion, onEmotion, onCompose }) {
  const families = getEmotionFamilies();
  // The reader's six most-tagged feelings first, counted the way the Shelf's
  // filter counts them, and the rest behind "More" (handoff D). With nothing
  // tagged there is nothing to rank, so the whole index shows.
  const [showAll, setShowAll] = useState(false);
  const countFor = (id) => (entries || []).filter((b) => b.emotions?.some((em) => em.emotion_id === id)).length;
  const ranked = families.flatMap((f) => f.emotions)
    .map(([id, e]) => [id, e, countFor(id)])
    .filter(([, , n]) => n > 0)
    .sort((a, b) => b[2] - a[2]);
  const top = ranked.filter(([id], i) => i < RAIL_CAP || id === emotion);
  const vocabSize = families.reduce((n, f) => n + f.emotions.length, 0);
  const collapsed = ranked.length > 0 && !showAll;
  const feel = ([id, e]) => (
    <button
      key={id}
      className="ep-feel"
      style={{ "--feel-c": e.color }}
      aria-pressed={emotion === id}
      onClick={() => onEmotion(emotion === id ? null : id)}
    >
      <span className="ep-feel-swatch" />
      {(e.name || id).toLowerCase()}
    </button>
  );
  const rail = useRef(null);
  // Sticky without a scrollbar of its own (UI brief): a rail taller than the
  // window sticks once its LAST item is in view (a negative top), so all of it
  // is reachable by scrolling the page; a shorter one sticks at the top.
  useEffect(() => {
    const el = rail.current;
    if (!el || typeof ResizeObserver === "undefined") return undefined;
    const place = () => el.style.setProperty("--rail-top", `${Math.min(0, window.innerHeight - el.offsetHeight)}px`);
    const ro = new ResizeObserver(place);
    ro.observe(el);
    window.addEventListener("resize", place);
    return () => { ro.disconnect(); window.removeEventListener("resize", place); };
  }, []);
  return (
    <aside className="ep-rail" ref={rail} aria-label="Write, and filter by feeling">
      <div className="ep-rail-inner">
        <div>
          <button className="ep-rail-write" onClick={onCompose}>
            <span>Write an echo</span>
            <span className="ep-rail-write-mark" aria-hidden="true">↵</span>
          </button>
          <p className="ep-rail-friction">What did it do to you? No one's grading this.</p>
        </div>

        <div className="ep-rail-rule" />

        <div className="ep-rail-feelings">
          <div>
            <div className="ep-rail-label">a feeling</div>
            <button
              className="ep-feel ep-feel-any"
              aria-pressed={!emotion}
              onClick={() => onEmotion(null)}
            >
              <span className="ep-feel-swatch" />
              any feeling
            </button>
          </div>
          {collapsed && (
            <div className="ep-fam">
              <div className="ep-fam-name">on your shelf most</div>
              {top.map(feel)}
              <button type="button" className="ep-feel ep-feel-more" aria-expanded={false} onClick={() => setShowAll(true)}>
                More ({vocabSize - top.length})
              </button>
            </div>
          )}
          {/* Expanded: the whole index once (not the top six again above it),
              and the way back at its end, where the reader has scrolled to. */}
          {!collapsed && families.map(({ family, emotions }) => (
            <div className="ep-fam" key={family}>
              <div className="ep-fam-name">{family}</div>
              {emotions.map(feel)}
            </div>
          ))}
          {showAll && ranked.length > 0 && (
            <button type="button" className="ep-feel ep-feel-more" aria-expanded onClick={() => setShowAll(false)}>
              Show fewer
            </button>
          )}
        </div>
      </div>
    </aside>
  );
}
