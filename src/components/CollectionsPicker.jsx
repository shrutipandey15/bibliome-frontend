import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { addCollectionItem, getMyProfile, removeCollectionItem } from "../services/api";

/**
 * "Which of your collections is this book in?" — inside the book form, so a
 * book can be filed where it's being logged. Collections used to be reachable
 * only from /me (fix brief #20).
 *
 * An existing entry is filed immediately. A new one has no id yet, so the
 * choice is handed up (`onPendingChange`) and applied once it's shelved.
 */
export default function CollectionsPicker({ entryId, onPendingChange }) {
  const [collections, setCollections] = useState(null);
  const [inIds, setInIds] = useState(new Set());
  const [error, setError] = useState("");

  useEffect(() => {
    let live = true;
    getMyProfile().then((p) => {
      if (!live) return;
      const mine = p?.collections || [];
      setCollections(mine);
      setInIds(new Set(entryId
        ? mine.filter((c) => (c.books || []).some((b) => b.entry_id === entryId)).map((c) => c.id)
        : []));
    }).catch(() => live && setCollections([]));
    return () => { live = false; };
  }, [entryId]);

  if (collections === null) return null;
  if (collections.length === 0) {
    return <p className="em-collections-none"><Link to="/me?tab=lists">make a collection →</Link></p>;
  }

  const toggle = async (id) => {
    const on = !inIds.has(id);
    const next = new Set(inIds);
    if (on) next.add(id); else next.delete(id);
    setInIds(next);
    setError("");
    if (!entryId) { onPendingChange?.([...next]); return; }
    try {
      await (on ? addCollectionItem(id, entryId) : removeCollectionItem(id, entryId));
    } catch (err) {
      setInIds(inIds);
      setError(err.message || "Couldn't update that collection.");
    }
  };

  return (
    <div className="em-collections">
      {collections.map((c) => (
        <button key={c.id} type="button" className={`chip ${inIds.has(c.id) ? "active" : ""}`}
          aria-pressed={inIds.has(c.id)} onClick={() => toggle(c.id)}>
          {c.title}
        </button>
      ))}
      {error && <p className="em-error" role="alert">{error}</p>}
    </div>
  );
}
