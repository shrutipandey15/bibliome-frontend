import { useState, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { addCollectionItem, createCollection, importLibrary } from "../services/api";
import "./ImportModal.css";

/**
 * Import a Goodreads / StoryGraph CSV export. [F2.6 / B2.7]
 *
 * The cold-start path so a new reader isn't staring at an empty shelf. Picks a
 * .csv, uploads it, and shows an honest result (parsed / imported / skipped +
 * any row errors). Imported books carry no emotions — the reader's review and
 * notes come along, and "Sort your shelf" is where feelings get added (G).
 * Goodreads shelves are offered as collections; none is made without a yes.
 */

// "book-club-2023" → "Book club 2023": Goodreads shelf names are slugs.
export const shelfTitle = (name) => {
  const t = name.replace(/[-_]+/g, " ").trim();
  return (t.charAt(0).toUpperCase() + t.slice(1)).slice(0, 120);
};
export default function ImportModal({ onClose, onImported }) {
  const [file, setFile] = useState(null);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState("");
  const inputRef = useRef(null);
  const navigate = useNavigate();
  // Shelves ticked for collections, and how making them went.
  const [chosen, setChosen] = useState(new Set());
  const [made, setMade] = useState(null);     // null | "making" | "made" | "error"

  const makeCollections = async () => {
    setMade("making");
    try {
      for (const sh of result.shelves.filter((x) => chosen.has(x.name))) {
        const c = await createCollection({ title: shelfTitle(sh.name) });
        for (const id of sh.entry_ids) await addCollectionItem(c.id, id);
      }
      setMade("made");
    } catch { setMade("error"); }
  };
  const toggle = (name) => setChosen((cur) => {
    const next = new Set(cur);
    if (next.has(name)) next.delete(name); else next.add(name);
    return next;
  });

  const pick = (f) => {
    if (!f) return;
    if (!/\.csv$/i.test(f.name)) { setError("Please choose a .csv export."); return; }
    setError("");
    setFile(f);
  };

  const run = async () => {
    if (!file || busy) return;
    setError("");
    setBusy(true);
    try {
      const res = await importLibrary(file);
      // The shelf reloads before the result shows, so "Sort your shelf" opens
      // on the imported books rather than the shelf as it was.
      if (res.imported > 0) await Promise.resolve(onImported?.()).catch(() => {});
      setResult(res);
    } catch (err) {
      setError(err.message || "Import failed. Check the file and try again.");
    }
    setBusy(false);
  };

  return (
    <div className="imp">
      <div className="imp-head">
        <div className="label">cold start</div>
        <h2 className="imp-title">Bring your shelf with you.</h2>
        <p className="imp-sub">
          Export your library from <strong>Goodreads</strong> or <strong>StoryGraph</strong> as CSV,
          then drop it here. We dedupe against what's already shelved. Your reviews and notes
          come with your books; the feelings are yours to add, a few at a time.
        </p>
      </div>

      {result ? (
        <div className="imp-result" role="status" aria-live="polite">
          <div className="imp-stat-row">
            <div className="imp-stat"><span className="imp-stat-n">{result.imported}</span><span className="imp-stat-l">imported</span></div>
            <div className="imp-stat"><span className="imp-stat-n">{result.skipped}</span><span className="imp-stat-l">skipped (dupes)</span></div>
            <div className="imp-stat"><span className="imp-stat-n">{result.parsed}</span><span className="imp-stat-l">rows read</span></div>
          </div>
          {result.errors?.length > 0 && (
            <details className="imp-errors">
              <summary>{result.errors.length} row{result.errors.length === 1 ? "" : "s"} couldn't be read</summary>
              <ul>{result.errors.map((e, i) => <li key={i}>{e}</li>)}</ul>
            </details>
          )}
          {result.shelves?.length > 0 && made !== "made" && (
            <fieldset className="imp-shelves">
              <legend className="imp-shelves-head">Make your Goodreads shelves into collections?</legend>
              {result.shelves.map((sh) => (
                <label key={sh.name} className="imp-shelf">
                  <input type="checkbox" checked={chosen.has(sh.name)} onChange={() => toggle(sh.name)} />
                  <span>{shelfTitle(sh.name)}</span>
                  <span className="imp-shelf-n">{sh.entry_ids.length} {sh.entry_ids.length === 1 ? "book" : "books"}</span>
                </label>
              ))}
              {made === "error" && <p className="imp-error" role="alert">Couldn’t make all of them. Try again.</p>}
              <button type="button" className="btn secondary" onClick={makeCollections}
                disabled={!chosen.size || made === "making"}>
                {made === "making" ? "Making…" : "Make collections"}
              </button>
            </fieldset>
          )}
          {made === "made" && <p className="imp-made" role="status">Collections made. They’re private until you share them.</p>}
          <div className="imp-footer">
            {result.imported > 0 ? (
              <>
                <button className="btn ghost" onClick={onClose}>See my shelf</button>
                <button className="btn brass" onClick={() => { onClose(); navigate("/sort"); }}>Sort your shelf</button>
              </>
            ) : (
              <button className="btn brass" onClick={onClose}>Done</button>
            )}
          </div>
        </div>
      ) : (
        <>
          <button
            type="button"
            className={`imp-drop ${file ? "has-file" : ""}`}
            onClick={() => inputRef.current?.click()}
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => { e.preventDefault(); pick(e.dataTransfer.files?.[0]); }}
          >
            <span className="imp-drop-glyph" aria-hidden="true">⇪</span>
            <span className="imp-drop-text">
              {file ? file.name : "choose a CSV, or drop it here"}
            </span>
          </button>
          <input
            ref={inputRef}
            type="file"
            accept=".csv,text/csv"
            className="imp-file-input"
            onChange={(e) => pick(e.target.files?.[0])}
          />

          {error && <div className="imp-error" role="alert" aria-live="assertive">{error}</div>}

          <div className="imp-footer">
            <button className="btn ghost" onClick={onClose} disabled={busy}>Cancel</button>
            <button className="btn brass" onClick={run} disabled={!file || busy}>
              {busy ? "Importing… a big library takes a moment" : "Import library"}
            </button>
          </div>
        </>
      )}
    </div>
  );
}
