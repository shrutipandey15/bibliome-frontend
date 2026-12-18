import { useState } from "react";
import { EMOTIONS, EMO_LIST } from "../../services/emotions";
import { inkOf } from "../../services/contrast";
import DNACard from "../DNACard";
import BasisLine from "../card/BasisLine";
import ShareSheet from "../card/ShareSheet";
import { applyChoices, seasonJustTurned } from "../card/cardModel";
import DNAGate from "./DNAGate";
import Insight, { basisKey } from "./Insight";
import EvolutionView from "./EvolutionView";
import Moments from "./Moments";
import ShiftCard from "./ShiftCard";
import { MIN_BOOKS } from "./constants";
import { formatAvg } from "../../services/shelfFigures";
import "./DNAView.css";

/**
 * The DNA / Insight view. [Phase 7]
 *
 * Renders the backend's private "v2" mirror (app/services/dna_insights.build_dna):
 * gate on `enough`, then most-specific-first — insights, evolution, the shape of
 * you, and the archetype DEMOTED to a shorthand at the bottom. NO mystical framing;
 * facts with their receipts. All prose is server-templated — we render, never author.
 */

// Analytics/prose surfaces use the plain word ("heartbreak"), which reads
// grammatically inline ("you read toward heartbreak"); the first-person phrase
// is for the tagging surfaces. [VISION §4 — `name` is the single-word form.]
const emoLabel = (slug) => EMOTIONS[slug]?.name?.toLowerCase() || slug;
const emoColor = (slug) => EMOTIONS[slug]?.color || "var(--ink)";

// THE SHAPE OF YOU — the composition portrait (recency-weighted), not the label.
//
// Only the three feelings the reader reaches for most, then a way to the full
// ledger on Patterns (handoff D). The rankings used to print twice — all
// twenty-one here and again on Patterns. The blanks (feelings never recorded)
// live on Patterns now, where each one can start a book.
//
// Leader dots, not bars, and the figure is a BOOK COUNT (`counts`), a fact the
// reader can verify on their own shelf. [F-DNA-9 / F7.8]
const PORTRAIT_TOP = 3;
function Portrait({ counts, current, onSeeAll }) {
  const tally = counts || {};
  const vec = current || {};
  const hasCounts = Object.keys(tally).length > 0;
  // Fall back to the weighted vector only if the counts ledger hasn't loaded, so
  // the section still renders (with shares) rather than vanishing.
  const value = (slug) => (hasCounts ? tally[slug] || 0 : Math.round((vec[slug] || 0) * 100));

  const all = EMO_LIST.map(([slug]) => ({ slug, n: value(slug) }));
  const reachedRows = all.filter((r) => r.n > 0).sort((a, b) => b.n - a.n);
  if (!reachedRows.length) return null;

  return (
    <section className="dna-portrait" aria-labelledby="dna-portrait-title">
      <h2 id="dna-portrait-title" className="dna-section-label">The shape of you</h2>
      <ul className="dna-portrait-list">
        {reachedRows.slice(0, PORTRAIT_TOP).map((r) => (
          <li key={r.slug} className="dna-portrait-row">
            <span className="dna-portrait-mark" aria-hidden="true" style={{ color: inkOf(emoColor(r.slug)) }}>◆</span>
            <span className="dna-portrait-name">{emoLabel(r.slug)}</span>
            <span className="dna-portrait-leader" aria-hidden="true" />
            <span className="dna-portrait-count">{r.n}</span>
          </li>
        ))}
      </ul>
      <p className="dna-portrait-note">
        {reachedRows.length} of {all.length} reached for
        {hasCounts ? " · figures are book counts" : " · figures are shares of your recent reading"}.
        {onSeeAll && (
          <>
            {" "}
            <button type="button" className="dna-readfor-edit" onClick={onSeeAll}>See all in Patterns →</button>
          </>
        )}
      </p>
    </section>
  );
}

export default function DNAView({ profile, onEditReadFor, onSeePatterns, bookCount = 0, firstFeelings = [], stats = null, onShiftSeen }) {
  // Which format the share sheet opened on, or null while it's closed.
  const [sharing, setSharing] = useState(null);
  // The switches as the reader last left them in the sheet, until the profile
  // is next fetched — the card here shows what strangers see.
  const [choices, setChoices] = useState(null);
  const count = profile?.book_count ?? bookCount;
  const needed = profile?.needed ?? MIN_BOOKS;
  // The mirror auto-computes on read; `enough` is the honest gate. Present
  // insights still count as enough, so a stale cache never hides real data — but
  // `archetype` no longer does: it can legitimately be null on an `enough: true`
  // payload now (the engine is allowed to abstain), and treating it as the signal
  // would have flipped the gate the wrong way for a reader with nothing to name.
  const enough = profile?.enough === true || !!(profile?.insights?.length);

  // Snapshot history for "what's changed" now rides along on the profile payload
  // (B: `snapshot_count`/`has_two_snapshots`, present on BOTH branches), so this
  // no longer costs a second request. Undefined on a payload cached before the
  // field existed — left as null in that case so the section says nothing rather
  // than wrongly claiming "no history". [F-DNA-4]
  const snapshotCount = profile?.snapshot_count ?? null;

  // Below the gate — the honest empty state. NEVER a fabricated insight. [F7.1]
  if (!enough) {
    // The server's own line repeats the count the heading now gives, so the
    // gate speaks for itself; the count is books with a feeling either way.
    return <DNAGate bookCount={profile?.tagged_count ?? bookCount} minBooks={needed} firstFeelings={firstFeelings} />;
  }

  const insights = profile.insights || [];        // already ranked by surprise (backend)
  // A contradiction (what you say you read for against what your shelf shows)
  // is the reading working as intended, not the page disagreeing with itself —
  // so it gets its own frame instead of sitting unexplained beside the
  // archetype (fix brief #30).
  const contradiction = insights.find((i) => i.category === "contradiction") || null;
  const [headline, ...rest] = insights.filter((i) => i !== contradiction);
  const readFor = profile.reads_for || [];
  const arch = profile.archetype;
  // From the profile itself, computed by the same definition as every other
  // average (shelf_figures). It used to ride the separately-cached stats call,
  // which only loads with Patterns and could sit stale behind it.
  const avgIntensity = profile?.avg_intensity ?? stats?.avg_intensity ?? null;

  // The card is the backend's own card payload (dna_card), merged onto this
  // profile by the /dna/profile route: the same bloom, numbers and lines the
  // posted image, the profile page and the share link draw. The owner's copy
  // carries their two switches, and the card here shows what strangers see.
  const card = profile.card ? { ...profile.card, choices: choices || profile.card.choices } : null;
  const turned = seasonJustTurned(applyChoices(card), profile.seasons);

  const archetypeBody = !arch ? (
    <p className="dna-arch-none">
      Not enough tagged books to name a shorthand yet. The findings above
      are still yours — the label is the one thing that needs a clear
      favourite, and yours is still a tie.
    </p>
  ) : card && (
    <DNACard card={card}>
      <div className="dnacard-actions">
        <button type="button" className="btn primary dnacard-share" onClick={() => setSharing("story")}>
          Share my card
        </button>
      </div>
      {/* The season moment: one line, no push. Opens the sheet on the season
          story, the re-share. */}
      {turned && (
        <button type="button" className="dnacard-season-turned" onClick={() => setSharing("season")}>
          Lately (your last 6 books), your season turned — new card ready
        </button>
      )}
      {/* The receipt. The name is a headline for a number the reader can go and
          check against their own shelf. */}
      <BasisLine basis={profile.basis} />
      {arch.description && <p className="dna-arch-desc">{arch.description}</p>}
    </DNACard>
  );
  const evolution = (
    <EvolutionView
      profiles={profile.profiles} drift={profile.drift} snapshotCount={snapshotCount}
      seasons={profile.seasons} eras={profile.eras}
    />
  );
  const portrait = (
    <Portrait
      // Same tally the card's fingerprint draws, off THIS payload — not
      // `stats.emotion_counts`, which rides the separately-cached /dna/stats
      // call that is only fetched when the Patterns section is opened. A reader
      // who never left "the read" had no counts to show, so this section
      // silently fell back to percentage shares of the recency vector.
      counts={profile.emotion_counts}
      current={profile.profiles?.current}
      onSeeAll={onSeePatterns}
    />
  );

  return (
    <div className="dna-view">
      {/* Running head — the volume line, set like a page header rather than a
          stat card. Intensity only appears once the ledger has loaded. */}
      <header className="dna-runhead">
        <span>Your DNA</span>
        <span>
          {count} {count === 1 ? "book" : "books"}
          {avgIntensity != null && ` · avg intensity ${formatAvg(avgIntensity)}`}
        </span>
      </header>

      {readFor.length === 0 && onEditReadFor && (
        <p className="dna-readfor-line">
          <button className="dna-readfor-edit" onClick={onEditReadFor}>Tell us what you read for →</button>
        </p>
      )}

      {/* Two columns: the argument on the left, the shorthand it argues toward
          on the right. The card follows the reader down the evidence (sticky)
          rather than sitting at the end of it. Headings carry the structure —
          each section is marked by a brass rule + label (no more Roman numerals,
          no ◆ ◆ ◆); the label carries the boundary, so there's no separate
          hairline fighting it. */}
      <div className="dna-body">
        <div className="dna-col">
          {/* A changed archetype gets its moment first, once. [Aliveness F5] */}
          {profile.shift_unseen && <ShiftCard eras={profile.eras} onSeen={onShiftSeen} />}
          {headline && (
            <section className="dna-headline" aria-labelledby="dna-reading-title" aria-live="polite">
              <h2 id="dna-reading-title" className="dna-section-label">What your reading says</h2>
              <Insight insight={headline} headline statedFor={contradiction ? [] : readFor.map(emoLabel)} />
            </section>
          )}

          {contradiction && (
            <section className="dna-contradiction" aria-labelledby="dna-contra-title">
              <h2 id="dna-contra-title" className="dna-section-label">Your contradiction</h2>
              <Insight insight={contradiction} statedFor={readFor.map(emoLabel)} showBasis={basisKey(contradiction) !== basisKey(headline)} />
              {onEditReadFor && <button className="dna-readfor-edit" onClick={onEditReadFor}>Edit what you read for</button>}
            </section>
          )}

          {evolution}
          {portrait}
          <Moments moments={profile.moments} />

          {rest.length > 0 && (
            <section className="dna-more" aria-labelledby="dna-more-title">
              <h2 id="dna-more-title" className="dna-section-label">Other findings</h2>
              <ul className="dna-more-list">
                {rest.map((i) => (
                  <li key={`${i.category}-${i.variant}`}><Insight insight={i} showBasis={basisKey(i) !== basisKey(headline)} /></li>
                ))}
              </ul>
            </section>
          )}
        </div>

        <aside className="dna-aside" aria-labelledby="dna-arch-title">
          <h2 id="dna-arch-title" className="dna-section-label">The shorthand · the long run</h2>
          {/* No archetype is a real answer, not a loading state — past the gate,
              a reader's tally can still name nobody, and saying so beats the
              label the engine used to hand out by list order. */}
          {archetypeBody}
        </aside>
      </div>
      {sharing && card && (
        <ShareSheet
          card={card}
          initialFormat={sharing}
          onClose={(c) => { if (c) setChoices(c); setSharing(null); }}
        />
      )}
    </div>
  );
}
