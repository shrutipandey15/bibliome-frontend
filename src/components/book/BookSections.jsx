import { useRef } from "react";
import { Link } from "react-router-dom";
import { inkOf, chipStyle } from "../../services/contrast";
import Cover from "../Cover";
import { useJournalEntriesAbout } from "../../contexts/PrivateJournalContext";
import { entryHeading } from "../../services/journalEntryBody";
import { DNF_OPTIONS } from "../EntryModal";
import {
  dateLine, dayLabel, diffAmount, landBadge, lineSizePx, notesParagraphs, readLabel,
  stoppedLine, titleSizePx,
} from "../../services/bookPage";

// The sections of the book page, top to bottom. Each is presentational: the page
// owns the data and the actions. Section labels are <h2>, styled small.

const Label = ({ id, children }) => <h2 className="bk-label" id={id}>{children}</h2>;

/** An outline or filled pill; never a clickable div. */
export const LandPill = ({ read }) => {
  const badge = landBadge(read);
  return badge ? <span className={`bk-pill ${badge.filled ? "bk-pill--filled" : ""}`}>{badge.text}</span> : null;
};

export function BookHeader({ view, read }) {
  const { entry } = view;
  const reread = view.read_count > 1;
  return (
    <header className="bk-header">
      <Cover className="bk-cover" url={entry.cover_url} title={entry.title} author={entry.author} color={read.feelings[0]?.color} />
      <div className="bk-headtext">
        <h1 className="bk-title" style={{ fontSize: `${titleSizePx(entry.title)}px` }}>{entry.title}</h1>
        {entry.author && <div className="bk-author">{entry.author}</div>}
        <div className="bk-dateline">{dateLine(view, read)}</div>
        {/* On a reread the land belongs to the read, and sits beside its feelings. */}
        {!reread && <LandPill read={read} />}
      </div>
    </header>
  );
}

/** One segment per read, newest first: a real tablist with arrow keys. */
export function ReadSwitcher({ reads, selected, onSelect }) {
  const refs = useRef([]);
  const move = (e, i) => {
    const next = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: reads.length - 1 }[e.key];
    if (next === undefined) return;
    e.preventDefault();
    const j = (next + reads.length) % reads.length;
    onSelect(reads[j].read_number);
    refs.current[j]?.focus();
  };
  return (
    <div className="bk-tabs" role="tablist" aria-label="Which read">
      {reads.map((r, i) => {
        const on = r.read_number === selected;
        return (
          <button key={r.read_number} ref={(el) => { refs.current[i] = el; }} type="button" role="tab"
            id={`bk-tab-${r.read_number}`} aria-selected={on} aria-controls="bk-panel"
            tabIndex={on ? 0 : -1} className={`bk-tab ${on ? "bk-tab--on" : ""}`}
            onClick={() => onSelect(r.read_number)} onKeyDown={(e) => move(e, i)}>
            {readLabel(r)}
          </button>
        );
      })}
    </div>
  );
}

export function ReadDiff({ diff }) {
  if (!diff) return null;
  return (
    <section className="bk-card bk-diff" aria-labelledby="bk-diff-h">
      <Label id="bk-diff-h">How it hit differently</Label>
      {diff.rows.map((r) => (
        <div className="bk-diff-row" key={r.slug}>
          <span className="bk-diff-phrase">{r.phrase}</span>
          <span className={`bk-diff-amt ${r.kind === "new" ? "bk-diff-amt--new" : ""}`}>{diffAmount(r)}</span>
        </div>
      ))}
      <p className="bk-takeaway">{diff.takeaway}</p>
    </section>
  );
}

export function SetDownReasons({ read }) {
  const reason = DNF_OPTIONS.find((o) => o.value === read.dnf_reason);
  const stopped = stoppedLine(read);
  if (read.status !== "abandoned" || (!reason && !stopped)) return null;
  return (
    <section className="bk-section" aria-labelledby="bk-down-h">
      <Label id="bk-down-h">Why you put it down</Label>
      <div className="bk-chips">
        {reason && <span className="bk-pill">{reason.label}</span>}
      </div>
      {stopped && <p className="bk-muted">{stopped}</p>}
    </section>
  );
}

export function FeelingsList({ read, reread, onAdd }) {
  const label = reread ? `What it did to you · Read ${read.read_number}` : "What it did to you";
  return (
    <section className="bk-section" aria-labelledby="bk-feel-h">
      <div className="bk-labelrow">
        <Label id="bk-feel-h">{label}</Label>
        {reread && <LandPill read={read} />}
      </div>
      {read.feelings.length === 0 ? (
        <>
          <p className="bk-empty">
            {read.felt_fine
              ? "You said it was fine. It isn't counted in your DNA."
              : "You didn’t log a feeling. It isn’t counted in your DNA."}
          </p>
          <button type="button" className="bk-link" onClick={onAdd}>Add how it left you →</button>
        </>
      ) : (
        read.feelings.map((f) => (
          // Family and name show on hover or tap (focus) only; handoff §5.
          <div className="bk-feeling" key={f.slug} tabIndex={0}>
            <div className="bk-feeling-top">
              <div className="bk-feeling-phrase">{f.phrase}</div>
              <div className="bk-feeling-n">{f.intensity}/10</div>
            </div>
            <div className="bk-bar" role="img" aria-label={`${f.phrase}, ${f.intensity} out of 10`}>
              <div className="bk-bar-fill" style={{ width: `${f.intensity * 10}%`, background: inkOf(f.color) || "var(--ink-faint)" }} />
            </div>
            <div className="bk-feeling-sub">{f.family_phrase ? `${f.family_phrase} · ${f.name}` : f.name}</div>
          </div>
        ))
      )}
    </section>
  );
}

export function KeptLine({ read, onAdd }) {
  const text = read.line;
  return (
    <section className="bk-line" aria-labelledby="bk-line-h">
      <Label id="bk-line-h">The line that lives in your head</Label>
      {text ? (
        <>
          <p className="bk-quote" style={{ fontSize: `${lineSizePx(text)}px` }}>&ldquo;{text}&rdquo;</p>
          {read.line_from_read && <div className="bk-muted bk-small">Saved on Read {read.line_from_read}</div>}
        </>
      ) : (
        <>
          <p className="bk-empty bk-empty--line">No line stayed with you this time.</p>
          <button type="button" className="bk-link" onClick={onAdd}>Add one if it comes back →</button>
        </>
      )}
    </section>
  );
}

export function NotesBody({ read, reread, onAdd }) {
  const paras = notesParagraphs(read.notes);
  return (
    <section className="bk-section" aria-labelledby="bk-notes-h">
      <Label id="bk-notes-h">{reread ? `Your notes · Read ${read.read_number}` : "Your notes"}</Label>
      {paras.length ? (
        <div className="bk-notes">{paras.map((p, i) => <p key={i}>{p}</p>)}</div>
      ) : (
        <>
          <p className="bk-empty">Nothing written.</p>
          <button type="button" className="bk-link" onClick={onAdd}>Write a note →</button>
        </>
      )}
    </section>
  );
}

/** A read that isn't the selected one: its top feelings, a taste of its notes,
 *  and a way to open it. */
export function EarlierReadCard({ read, onOpen }) {
  const notes = (read.notes || "").trim();
  const taste = notes.length > 140 ? `${notes.slice(0, 140).trimEnd()}…` : notes;
  return (
    <section className="bk-section" aria-labelledby={`bk-earlier-${read.read_number}`}>
      <Label id={`bk-earlier-${read.read_number}`}>{readLabel(read)}</Label>
      <div className="bk-card bk-card--plain">
        {read.feelings.length > 0 && (
          <div className="bk-chips">
            {read.feelings.slice(0, 3).map((f) => (
              <span className="bk-tag" key={f.slug} style={chipStyle(f.color)}>{f.phrase} {f.intensity}</span>
            ))}
          </div>
        )}
        {taste && <p className="bk-taste">{taste}</p>}
        <button type="button" className="bk-link bk-link--block" onClick={() => onOpen(read.read_number)}>
          Open Read {read.read_number} →
        </button>
      </div>
    </section>
  );
}

export function EchoList({ echoes, reread, onWrite }) {
  return (
    <section className="bk-section" aria-labelledby="bk-echo-h">
      <Label id="bk-echo-h">What you said in public</Label>
      {echoes.length === 0 ? (
        <div className="bk-card bk-card--dashed">
          <p className="bk-empty">You haven&rsquo;t echoed this one.</p>
          <button type="button" className="bk-link" onClick={onWrite}>Write an Echo →</button>
        </div>
      ) : echoes.map((e) => (
        <Link key={e.id} to={`/echoes?echo=${e.id}`} className="bk-card bk-echo">
          <p className="bk-echo-text">{e.text}</p>
          <div className="bk-echo-foot">
            <div className="bk-chips">
              {e.tags.map((t) => <span className="bk-tag" key={t.slug} style={chipStyle(t.color)}>{t.name}</span>)}
            </div>
            <div className="bk-muted bk-small">
              Echo · {dayLabel(e.created_at.slice(0, 10))} · {e.reply_count ? `${e.reply_count} ${e.reply_count === 1 ? "reply" : "replies"}` : "no replies"}
              {reread && e.read_number ? ` · Read ${e.read_number}` : ""}
            </div>
          </div>
        </Link>
      ))}
    </section>
  );
}

export function Firsts({ firsts, selectedRead }) {
  if (!firsts.length) return null;
  return (
    <section className="bk-section" aria-labelledby="bk-firsts-h">
      <Label id="bk-firsts-h">Firsts this book gave you</Label>
      {firsts.map((f) => (
        <div className="bk-first" key={`${f.slug}-${f.read_number}`}>
          <div>Your first &ldquo;{f.phrase}&rdquo;{selectedRead && f.read_number !== selectedRead && <span className="bk-first-read"> · on Read {f.read_number}</span>}</div>
        </div>
      ))}
    </section>
  );
}

/** The one main action, when there is one. Edit lives in the top bar only
 *  (§11 item 5: two Edits did the same thing). */
export function BookActions({ main }) {
  if (!main) return null;
  return (
    <div className="bk-actions">
      <button type="button" className="btn primary" onClick={main.onClick} disabled={main.busy}>{main.label}</button>
    </div>
  );
}

/** "Your journal entries about this book": only while the journal is unlocked,
 *  because the link is sealed inside each entry. Locked, nothing renders. */
export function JournalAbout({ bookId }) {
  const about = useJournalEntriesAbout(bookId);
  if (!about.length) return null;
  return (
    <section className="bk-section" aria-labelledby="bk-journal-h">
      <Label id="bk-journal-h">Your journal entries about this book</Label>
      <ul className="bk-journal">
        {about.map((p) => (
          <li key={p.id}>
            <Link to={`/journal/${p.id}`} className="bk-link">{entryHeading(p)}</Link>
            <span className="bk-muted bk-small"> · {dayLabel(p.entry_date)}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
