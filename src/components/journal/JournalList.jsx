import { Fragment, useDeferredValue, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Search } from "lucide-react";
import { usePrivateJournal } from "../../contexts/PrivateJournalContext";
import { entryHeading } from "../../services/journalEntryBody";
import { countWords, dayHeading, monthHeading, timeOf } from "./format";

/**
 * The journal's home: Write, search, and every entry newest first, grouped by
 * month then day. Everything here is decrypted already; search is a filter over
 * this tab's pages (contract §4: the server can't search sealed text).
 */
export default function JournalList() {
  const { pages, search, loading, unreadable } = usePrivateJournal();
  const [query, setQuery] = useState("");
  const q = useDeferredValue(query).trim();
  const shown = useMemo(() => (q ? search(q) : pages), [q, search, pages]);
  const groups = useMemo(() => group(shown), [shown]);

  return (
    <div className="jr-home">
      <div className="jr-home-head">
        <Link to="/journal/new" className="jr-primary jr-write">Write</Link>
        <label className="jr-search-box">
          <Search size={16} aria-hidden="true" />
          <input
            className="jr-input"
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search your journal"
            autoComplete="off"
            aria-label="Search your journal"
          />
        </label>
        <p className="jr-fineprint">Searched on this device only. The server holds sealed text it can't read.</p>
      </div>

      {loading ? (
        <div className="jr-quiet">Opening your journal…</div>
      ) : !pages.length ? (
        <div className="jr-quiet">Nothing written yet.</div>
      ) : q && !shown.length ? (
        <div className="jr-quiet">No entry on this device contains that.</div>
      ) : (
        groups.map(({ month, days }) => (
          <section key={month} className="jr-month" aria-label={monthHeading(month)}>
            <h2 className="jr-month-head">{monthHeading(month)}</h2>
            {days.map(({ date, items }) => (
              <Fragment key={date}>
                <h3 className="jr-day-head">{dayHeading(date)}</h3>
                <ul className="jr-rows">
                  {items.map((p) => <Row key={p.id} page={p} q={q} />)}
                </ul>
              </Fragment>
            ))}
          </section>
        ))
      )}

      {unreadable.length > 0 && (
        // Silence here would be a lie by omission: these entries exist, they're
        // just not openable with the key in this tab.
        <p className="jr-unreadable">
          {unreadable.length} {unreadable.length === 1 ? "entry" : "entries"} couldn&rsquo;t be
          opened with this key. They&rsquo;re still on the server, sealed.
        </p>
      )}
    </div>
  );
}

function Row({ page, q }) {
  const heading = entryHeading(page);
  // With no title the heading is the first line, so the preview starts after it.
  const body = page.title?.trim() ? page.text : page.text.trim().split("\n").slice(1).join(" ");
  const words = countWords(page.text);
  return (
    <li>
      <Link to={`/journal/${page.id}`} className="jr-row">
        <span className="jr-row-time">{timeOf(page.created_at)}</span>
        <span className="jr-row-title"><Mark text={heading} q={q} /></span>
        {body.trim() && <span className="jr-row-preview"><Mark text={preview(body, q)} q={q} /></span>}
        <span className="jr-row-meta">
          {words} {words === 1 ? "word" : "words"}
          {page.book && <> · <Mark text={page.book.title} q={q} /></>}
        </span>
      </Link>
    </li>
  );
}

/** With a search on, start the preview near the first match so it shows. */
function preview(text, q) {
  const flat = text.replace(/\s+/g, " ").trim();
  const at = q ? flat.toLowerCase().indexOf(q.toLowerCase()) : -1;
  return at > 60 ? `…${flat.slice(at - 40)}` : flat;
}

export function Mark({ text, q }) {
  if (!q) return text;
  const lower = text.toLowerCase();
  const needle = q.toLowerCase();
  const out = [];
  let i = 0;
  for (let at = lower.indexOf(needle); at !== -1; at = lower.indexOf(needle, i)) {
    if (at > i) out.push(text.slice(i, at));
    out.push(<mark key={at}>{text.slice(at, at + q.length)}</mark>);
    i = at + q.length;
  }
  out.push(text.slice(i));
  return out;
}

/** pages are newest first already; keep that order inside each group. */
function group(pages) {
  const months = [];
  for (const p of pages) {
    const month = p.entry_date.slice(0, 7) + "-01";
    let m = months[months.length - 1];
    if (!m || m.month !== month) months.push((m = { month, days: [] }));
    let d = m.days[m.days.length - 1];
    if (!d || d.date !== p.entry_date) m.days.push((d = { date: p.entry_date, items: [] }));
    d.items.push(p);
  }
  return months;
}
