import { useCallback, useEffect, useState } from "react";
import { useJournal } from "../contexts/JournalContext";
import { getMyProfile } from "../services/api";
import CollectionsEditor from "../components/profile/CollectionsEditor";
import JoinedCollections from "../components/profile/JoinedCollections";
import "./ProfilePage.css";

/**
 * /collections (UI brief, Phase 6): every collection you made, then the ones
 * you joined. The same editor the profile section uses, shown whole rather than
 * capped. Collections ride on the profile payload, so that is what loads here.
 */
export default function CollectionsPage() {
  const { entries } = useJournal();
  const [collections, setCollections] = useState(null);
  const [failed, setFailed] = useState(false);

  const load = useCallback(async () => {
    try {
      const p = await getMyProfile();
      setCollections(p?.collections || []);
    } catch {
      setFailed(true);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  return (
    <div className="pf-page pf-page--wide">
      <h1 className="page-h1">Collections</h1>
      {failed ? (
        <p className="page-dek" role="alert">Couldn’t load your collections. Try again in a moment.</p>
      ) : collections === null ? (
        <p className="page-dek">Loading…</p>
      ) : (
        <>
          <section className="pf-section">
            <CollectionsEditor collections={collections} shelf={entries} onChanged={load} all />
          </section>
          <section className="pf-section pf-section--joined">
            <JoinedCollections />
          </section>
        </>
      )}
    </div>
  );
}
