import { useEffect, useState } from "react";
import { getAdminEvents } from "../services/api";
import "./DigestClicks.css";

const NAMES = {
  signup_completed: "Signed up", book_saved: "Book saved", feeling_added: "Feeling added",
  dna_first_shown: "DNA first shown", dna_opened: "DNA opened", book_page_opened: "Book page opened",
  journal_unlocked: "Journal unlocked", digest_opened: "Digest opened", digest_section_tapped: "Digest section tapped",
  library_imported: "Library imported",
};
// Visits without an account: each row against the one it should be judged by.
const sum = (o) => Object.values(o || {}).reduce((a, b) => a + b, 0);
const PAGES = { landing: "Landing page", book: "Book page", search: "Search", card: "Shared card", dna: "Reading DNA page", other: "Elsewhere" };
function Visitors({ web, days }) {
  const n = (k) => sum(web[k]);
  const rows = [
    ["Visits", n("visit")],
    ["Searched, or opened a second book", n("explored"), n("visit")],
    ["Opened a book page", n("saw_book"), n("visit")],
    ["Logged a book without an account", n("guest_log"), n("visit")],
    ["Saw the sign-up form", n("form_shown"), n("visit")],
    ["Started filling it in", n("form_started"), n("form_shown")],
    ["Signed up", n("signup"), n("form_started")],
    ["Signed up from a book, of those who opened one", web.signup?.book || 0, n("saw_book")],
  ];
  return (
    <>
      <table className="dc-table">
        <caption className="label-sm">without an account, last {days} days</caption>
        <thead><tr><th scope="col">Step</th><th scope="col">Times</th></tr></thead>
        <tbody>
          {rows.map(([label, got, of]) => (
            <tr key={label}>
              <th scope="row">{label}</th>
              <td className="dc-val">{got}{of ? <small> {pct(got, of)}% of {of}</small> : null}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <table className="dc-table">
        <caption className="label-sm">by page</caption>
        <thead><tr><th scope="col">Page</th><th scope="col">Visits began</th><th scope="col">Sign-ups</th></tr></thead>
        <tbody>
          {Object.entries(PAGES).map(([k, label]) => (
            <tr key={k}><th scope="row">{label}</th><td className="dc-val">{web.visit?.[k] || 0}</td><td className="dc-val">{web.signup?.[k] || 0}</td></tr>
          ))}
        </tbody>
      </table>
      <p className="dc-note">
        A visit is one browser tab, so one person can be several. {n("book_page")} book pages opened and {n("search")} searches
        everywhere, repeats included. Totals only: nobody is followed from one step to the next. Worth aiming for: 1 in 4
        searching or opening a second book, 1 in 20 signing up from a book.
      </p>
    </>
  );
}
const pct = (n, d) => (d ? Math.round((100 * n) / d) : 0);

/**
 * Admin: the sign-up funnel and first-party usage counts (handoff E). Book steps
 * come from the shelf, so they cover every account; week 2 can only see usage
 * events from when they began. Aggregates only, no readers.
 */
export default function UsageFunnel() {
  const [month, setMonth] = useState("");
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    setData(null);
    getAdminEvents(month || undefined).then(setData).catch((e) => setError(e.kind || "error"));
  }, [month]);

  if (error) return <div className="admin-section">Couldn't load usage ({error}).</div>;
  const steps = data?.funnel.steps || [];
  const total = steps[0]?.count || 0;
  return (
    <div className="admin-section dc">
      <div className="dc-filter" role="group" aria-label="Which sign-ups">
        <button className={`dc-chip${!month ? " is-on" : ""}`} aria-pressed={!month} onClick={() => setMonth("")}>All time</button>
        <label className="label-sm">
          Signed up in{" "}
          <input type="month" value={month} onChange={(e) => setMonth(e.target.value)} />
        </label>
      </div>
      {!data ? <p>Loading…</p> : (
        <>
          {data.web && <Visitors web={data.web} days={data.days} />}
          <table className="dc-table">
            <caption className="label-sm">sign-up funnel</caption>
            <thead><tr><th scope="col">Step</th><th scope="col">Of signed up</th></tr></thead>
            <tbody>
              {steps.map((s) => {
                const r = pct(s.count, total);
                return (
                  <tr key={s.key}>
                    <th scope="row">{s.label}</th>
                    <td>
                      <div className="dc-bar"><span style={{ width: `${r}%` }} /></div>
                      <span className="dc-val">{r}% <small>{s.count} of {total}</small></span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <p className="dc-note">Week 2 = any use 7–14 days after sign-up. Before usage events began (Dec 2026) it can only see books added, so older months read low.</p>
          {data.funnel.first_week && (
            <table className="dc-table">
              <caption className="label-sm">first week</caption>
              <thead><tr><th scope="col">Reader</th><th scope="col">Of signed up</th></tr></thead>
              <tbody>
                {data.funnel.first_week.map((s) => {
                  const r = pct(s.count, total);
                  return (
                    <tr key={s.key}>
                      <th scope="row">{s.label}</th>
                      <td>
                        <div className="dc-bar"><span style={{ width: `${r}%` }} /></div>
                        <span className="dc-val">{r}% <small>{s.count} of {total}</small></span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
          <p className="dc-note">Day one counts imports too, which is why imports are shown beside it. DNA within 7 days and imports can only be seen from Dec 2026.</p>
          <table className="dc-table">
            <caption className="label-sm">events, last {data.days} days</caption>
            <thead><tr><th scope="col">Event</th><th scope="col">Times</th><th scope="col">Readers</th></tr></thead>
            <tbody>
              {data.events.map((e) => (
                <tr key={e.name}>
                  <th scope="row">{NAMES[e.name] || e.name}</th>
                  <td className="dc-val">{e.count}</td>
                  <td className="dc-led">{e.readers}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
    </div>
  );
}
