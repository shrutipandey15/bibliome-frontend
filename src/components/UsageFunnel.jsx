import { useEffect, useState } from "react";
import { getAdminEvents } from "../services/api";
import "./DigestClicks.css";

const NAMES = {
  signup_completed: "Signed up", book_saved: "Book saved", feeling_added: "Feeling added",
  dna_first_shown: "DNA first shown", dna_opened: "DNA opened", book_page_opened: "Book page opened",
  journal_unlocked: "Journal unlocked", digest_opened: "Digest opened", digest_section_tapped: "Digest section tapped",
  library_imported: "Library imported",
};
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
