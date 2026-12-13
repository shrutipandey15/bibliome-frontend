import { Fragment, useState, useEffect } from "react";
import { inkOf } from "../services/contrast";
import { EMOTIONS, EMO_LIST } from "../services/emotions";
import "./Panels.css";
import { titleCase } from "../utils/titleCase";

/**
 * How many books the matrix draws before it offers the rest.
 *
 * Books are the only unbounded axis here — emotions are fixed at 18 and
 * intensity at 1–10 — so bounding books is the only thing that stops this
 * growing forever. It was unbounded on BOTH platforms: the desktop grid is
 * `160px + books × 28px`, which passed a 1440px screen at 45 books and is
 * already ~2100px at 69. Mobile only made it obvious sooner.
 *
 * 24 fills roughly one desktop screen and a comfortable phone scroll, and the
 * window is recent-first so it stays current as you read.
 */
const HEATMAP_WINDOW = 24;

/**
 * The same matrix with its axes swapped, for phones.
 *
 * The desktop grid is `160px + books × 28px`. At 69 books that is 2092px — 6.2
 * screens of sideways scrolling on a 375px phone, and it gets worse with every
 * book logged, because BOOKS is the unbounded axis and it was the horizontal
 * one. Emotions are fixed at 18 forever.
 *
 * So transpose: books run down (vertical scroll is free on a phone), emotions
 * run across (18 columns fit one screen, permanently). Book titles stop being
 * rotated 90° and become ordinary left-aligned labels you can read.
 *
 * Cells carry no numeral — at ~13px wide there is no room, and the intensity is
 * already in the opacity. The colour IS the emotion, same as everywhere else in
 * the app, and the key underneath names each column in order.
 */
/* One mapping for cells and legend alike (UI brief): the feeling's own colour,
 * readable in both themes (inkOf), at a strength that grows with intensity and
 * never drops below a visible floor. Mixed into the background rather than set
 * as `opacity`, so a cell's border and title aren't faded with it. */
const MIN_ALPHA = 30;
export const cellAlpha = (v) => Math.round(MIN_ALPHA + ((v - 1) / 9) * (100 - MIN_ALPHA));
const cellFill = (color, v) => `color-mix(in srgb, ${inkOf(color) || "var(--ink-soft)"} ${cellAlpha(v)}%, transparent)`;

function CompactMatrix({ books, emos, cellMap }) {
  return (
    <>
      <div
        className="hmc"
        style={{ gridTemplateColumns: `var(--hmc-title) repeat(${emos.length}, minmax(0, 1fr))` }}
      >
        <div />
        {emos.map((eid) => (
          <div
            key={eid}
            className="hmc-head"
            style={{ background: inkOf(EMOTIONS[eid]?.color) }}
            title={EMOTIONS[eid]?.name}
          />
        ))}
        {books.map((b) => (
          <Fragment key={b.entry_id}>
            <div className="hmc-title" title={titleCase(b.title)}>{titleCase(b.title)}</div>
            {emos.map((eid) => {
              const v = cellMap[`${b.entry_id}-${eid}`];
              const e = EMOTIONS[eid];
              return (
                <div
                  key={eid}
                  className="hmc-cell"
                  title={v ? `${titleCase(b.title)} · ${e?.name} ${v}/10` : undefined}
                  style={{ background: v ? cellFill(e?.color, v) : "transparent" }}
                />
              );
            })}
          </Fragment>
        ))}
      </div>
      {/* Without this the columns are unlabelled colour — the swatch row up top
          says which is which only if you already know the palette. */}
      <div className="hmc-key">
        {emos.map((eid) => (
          <span key={eid} className="hmc-key-item">
            <span className="hmc-key-dot" style={{ background: inkOf(EMOTIONS[eid]?.color) }} />
            {EMOTIONS[eid]?.name}
          </span>
        ))}
      </div>
    </>
  );
}

export function Heatmap({ data }) {
  // Above the early return: hooks cannot run conditionally.
  const [shown, setShown] = useState(HEATMAP_WINDOW);
  useEffect(() => { setShown(HEATMAP_WINDOW); }, [data]);

  if (!data || data.total_books < 2) {
    return (
      <div className="empty-state">
        <div className="empty-title">Add at least 2 books to see your heatmap</div>
        <div className="empty-sub">The matrix needs a little gravity.</div>
      </div>
    );
  }
  const { books, active_emotions, cells } = data;
  const cellMap = {};
  const emoTotals = {};
  cells.forEach((c) => {
    cellMap[`${c.entry_id}-${c.emotion_id}`] = c.intensity;
    emoTotals[c.emotion_id] = (emoTotals[c.emotion_id] || 0) + 1;
  });
  const emos = [...active_emotions].sort((a, b) => (emoTotals[b] || 0) - (emoTotals[a] || 0));

  // The backend returns entries `created_at ASC` (dna.py `_get_user_entries`),
  // so the most recent books are at the END of this array. Reversed, the window
  // is "your most recent N" and — the reason it's reversed rather than sliced
  // from the tail — "show older" appends BELOW the fold instead of prepending
  // above it, so expanding never yanks the scroll position.
  const ordered = [...books].reverse();
  const visibleBooks = ordered.slice(0, shown);
  const remaining = ordered.length - visibleBooks.length;

  return (
    <div className="hm-page paper">
      <div className="hm-masthead">
        <div>
          <h1 className="page-h1 hm-h1">Patterns</h1>
          {/* Was "Every book × every emotion you assigned to it" — no longer
              true once the matrix draws a window, and the corner caption saying
              "your last 24 of 69" directly under a promise of "every book" is
              worse than either statement alone. */}
          {/* Rows and columns swap with the layout: books run down on a phone,
              across on a wide screen (see CompactMatrix). */}
          <p className="page-dek hm-dek">
            One square for each book and feeling. Deeper colour, stronger feeling. Yes, you have a type.
          </p>
        </div>
        <div className="label hm-corner">
          {remaining > 0
            ? <>your last {visibleBooks.length} of {books.length} books × {emos.length} emotions</>
            : <>{books.length} books × {emos.length} emotions</>}
          <br />newest first
        </div>
      </div>

      <div className="rule-dbl" style={{ marginBottom: 26 }} />

      <div className="hm-matrix-wrap">
          {/* Books down, feelings across at every width: titles read
              horizontally instead of rotated and cut (UI brief). */}
          <CompactMatrix books={visibleBooks} emos={emos} cellMap={cellMap} />

          {remaining > 0 && (
            <div className="hm-more">
              <button className="hm-more-btn" onClick={() => setShown((n) => n + HEATMAP_WINDOW)}>
                Show {Math.min(remaining, HEATMAP_WINDOW)} older
              </button>
              <span className="label-sm">{visibleBooks.length} of {books.length} books</span>
            </div>
          )}

          <div className="hm-legend">
            <div className="label-sm">Intensity · stronger feelings fill deeper</div>
            <div className="hm-legend-row">
              {[1, 4, 7, 10].map((n) => (
                <div className="hm-legend-item" key={n}>
                  <div className="hm-legend-swatch" style={{ background: cellFill(EMOTIONS[emos[0]]?.color, n) }} />
                  <span>{n}</span>
                </div>
              ))}
            </div>
          </div>
      </div>
    </div>
  );
}

/**
 * Shelf-wide aggregates the Patterns page shows beside the ledger: the strongest
 * co-occurring pair, and every register never once tagged. Computed over ALL
 * books, not the heatmap's window — windowing them would make "most often
 * together" silently change every time someone pressed "show older".
 */
export function heatmapAggregates(heatmap) {
  if (!heatmap?.cells || !heatmap?.books) return { bestPair: null, bestCount: 0, untagged: [] };
  const cellMap = {};
  heatmap.cells.forEach((c) => { cellMap[`${c.entry_id}-${c.emotion_id}`] = c.intensity; });
  const emos = [...(heatmap.active_emotions || [])];
  let bestPair = null, bestCount = 0;
  for (let i = 0; i < emos.length; i++) {
    for (let j = i + 1; j < emos.length; j++) {
      const a = emos[i], b = emos[j];
      const n = heatmap.books.filter((bk) => cellMap[`${bk.entry_id}-${a}`] && cellMap[`${bk.entry_id}-${b}`]).length;
      if (n > bestCount) { bestCount = n; bestPair = [a, b]; }
    }
  }
  const present = new Set(emos);
  return { bestPair, bestCount, untagged: EMO_LIST.filter(([id]) => !present.has(id)) };
}

// Patterns — the merged "what does my reading look like in aggregate?" view.
// One scroll: headline figures → heatmap → emotion ledger → rail. [F5.2]
//
// `embedded` renders it as the closing section of the DNA tab rather than a page
// of its own: the heading drops to an h2 (the DNA view owns the h1) and the empty
// state stays silent, since the DNA gate above it already says "not enough yet".
export function Patterns({ stats, heatmap, embedded = false, hideMasthead = false, onAddWithFeeling, blindSpots = [] }) {
  if (!stats || stats.total_books === 0) {
    if (embedded) return null;
    return (
      <div className="empty-state">
        <div className="empty-title">Not enough yet</div>
        <div className="empty-sub">Shelve a few books and your patterns will appear here.</div>
      </div>
    );
  }

  const top = EMOTIONS[stats.most_common_emotion];
  const hardest = stats.highest_intensity_book;
  const { bestPair, bestCount, untagged } = heatmapAggregates(heatmap);
  const heatBookCount = heatmap?.books?.length ?? 0;
  const counts = stats.emotion_counts || {};
  const ranked = EMO_LIST
    .map(([id, e]) => [id, e, counts[id] || 0])
    .filter(([, , n]) => n > 0)
    .sort((a, b) => b[2] - a[2]);
  const totalBooks = stats.total_books;

  return (
    <div className="st-page">
      {/* `hideMasthead` — the mobile fold's own <summary> (App.jsx) already
          shows this exact heading, inline with its Open/Hide toggle, before
          this component ever mounts open. Rendering it again here would be
          the same words twice a couple hundred pixels apart; the h2 case only
          exists on a phone, where the summary's copy is the one that stays. */}
      {!hideMasthead && (
        <>
          <div className="st-masthead">
            <div>
              <div className="label" style={{ marginBottom: 14 }}>fig. 03 · the patterns</div>
              {embedded
                ? <h2 className="page-h1 st-h1">Patterns</h2>
                : <h1 className="page-h1 st-h1">Patterns</h1>}
            </div>
            <div className="label">your shelf · in aggregate</div>
          </div>
          {/* Why this section sits outside the 5-book DNA gate, said plainly — so
              a reader with three books doesn't take "strongest pairing" here as
              the mirror contradicting its own "needs five before it can say
              anything true" a screen above. */}
          <p className="page-dek st-dek">
            Straight counts off your shelf — no gate, no interpretation. The mirror
            up top stays quiet until 5 books because it's trying to describe
            <em> you</em>. This is just arithmetic, and arithmetic works from book one.
          </p>
          <div className="rule-dbl" style={{ marginBottom: 32 }} />
        </>
      )}

      {/* No dashboard stat cards here [F-DNA-9]. The counts they showed (books
          logged, avg intensity, books/month, diversity) are figures, not
          insight — the page leads with the heatmap and the ledger instead. */}
      {heatmap && (
        <div className="st-heatmap-slot">
          <Heatmap data={heatmap} />
        </div>
      )}

      <div className="st-bottom">
        <div className="card editorial st-ledger">
          <div className="label" style={{ marginBottom: 18 }}>emotion rankings · the full ledger</div>
          {ranked.length === 0 && (
            <div className="st-ledger-empty">
              No emotions tagged yet — tag a few books and the ledger fills in.
            </div>
          )}
          {ranked.map(([id, e, n], i) => {
            const pct = (n / totalBooks) * 100;
            return (
              <div key={id} className="st-ledger-row" style={{ borderBottom: i < ranked.length - 1 ? "1px solid var(--rule-soft)" : "none" }}>
                <span className="st-ledger-no">{i + 1}.</span>
                <span className="st-ledger-dot" style={{ background: e.color }} />
                <span className="st-ledger-name">{e.name}</span>
                <span className="st-ledger-bar">
                  <span style={{ width: `${pct}%`, background: e.color }} />
                </span>
                <span className="st-ledger-count">{n}/{totalBooks}</span>
              </div>
            );
          })}
        </div>

        {/* The small shelf-wide facts, stacked beside the ledger — the pairing
            tally and never-tagged list moved here from a rail beside the heatmap
            (one short card next to a 2000px matrix, all whitespace). */}
        <div className="st-rail">
          {bestPair && bestCount >= 2 && (
            <div className="card editorial">
              <div className="label" style={{ marginBottom: 10 }}>most often together</div>
              <div className="hm-rail-pair">
                <em style={{ color: inkOf(EMOTIONS[bestPair[0]]?.color) }}>{EMOTIONS[bestPair[0]]?.name}</em>
                {" + "}
                <em style={{ color: inkOf(EMOTIONS[bestPair[1]]?.color) }}>{EMOTIONS[bestPair[1]]?.name}</em>
              </div>
              <div className="hm-rail-sub">
                on the same book {bestCount} time{bestCount === 1 ? "" : "s"}, out of {heatBookCount}
              </div>
              <div className="hm-rail-aside">
                {heatBookCount < 15
                  ? "Could be a real pair, could just be a short shelf. Ask again in a few books."
                  : "These two tend to arrive as a set."}
              </div>
            </div>
          )}

          {top && (
            <div className="card editorial st-card-mostfelt">
              <div className="label" style={{ marginBottom: 12 }}>most felt emotion</div>
              <div className="st-most">
                <div className="st-most-circle" style={{ background: top.color }}>{top.glyph}</div>
                <div>
                  <div className="st-most-name">{top.name}</div>
                  <div className="label-sm">
                    in {stats.most_common_emotion_count} book{stats.most_common_emotion_count === 1 ? "" : "s"}
                    {totalBooks ? ` · ${Math.round((stats.most_common_emotion_count / totalBooks) * 100)}%` : ""}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Gated at 3: with two books "most intense read" is just "the higher
              of your two", which isn't worth a card. */}
          {hardest && totalBooks >= 3 && (
            <div className="card editorial st-card-hardest">
              <div className="label" style={{ marginBottom: 12 }}>most intense read</div>
              <div className="st-hardest-title">{titleCase(hardest.title)}</div>
              <div className="label-sm">
                {[hardest.author, `intensity ${hardest.intensity}/10`].filter(Boolean).join(" · ")}
              </div>
              {/* Ties go to the most recently read (dna_engine.most_intense), and
                  the card says so — otherwise one of eight 10s reads as the
                  only one. */}
              {hardest.tied > 1 && (
                <div className="label-sm st-hardest-tied">
                  the most recent of {hardest.tied} books at {hardest.intensity}/10
                </div>
              )}
              {hardest.quote && (
                <div className="st-hardest-echo">“{hardest.quote}”</div>
              )}
            </div>
          )}

          {untagged.length > 0 && (
            <div className="card editorial" style={{ borderTop: "3px solid var(--ink-faint)" }}>
              <div className="label" style={{ marginBottom: 10 }}>not tagged yet</div>
              <div className="hm-blind-list">
                {/* Each one opens Add book with that feeling already chosen
                    (handoff D) — a blank is an invitation, not just a gap. */}
                {untagged.map(([id, e]) => {
                  const inner = (
                    <>
                      <span className="hm-blind-dot" style={{ background: e.color }} />
                      <span className="hm-blind-name">{e.name}</span>
                      {/* A blank the archetype itself names — moved here with the
                          blanks from the read's portrait. */}
                      {(blindSpots || []).includes(id) && <span className="hm-blind-flag">your type's blind spot</span>}
                      <span className="hm-blind-count">0 / {heatBookCount}</span>
                    </>
                  );
                  return onAddWithFeeling ? (
                    <button type="button" className="hm-blind-row hm-blind-row--add" key={id}
                      onClick={() => onAddWithFeeling(id)} aria-label={`Add a book that felt like ${e.name}`}>
                      {inner}
                    </button>
                  ) : <div className="hm-blind-row" key={id}>{inner}</div>;
                })}
              </div>
              <div className="hm-rail-aside">
                {heatBookCount < 10
                  ? "Every feeling you haven't reached for yet. This early it mostly means you haven't hit that book."
                  : "feelings you're actively avoiding. we noticed. we always notice."}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
