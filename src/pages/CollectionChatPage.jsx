import { useEffect, useState } from "react";
import { useParams, useLocation, Link } from "react-router-dom";
import { getJoinedCollections, getMyProfile } from "../services/api";
import CollectionChat from "../components/profile/CollectionChat";
import PushPrompt from "../components/PushPrompt";

/**
 * A collection's discussion, on its own page [#6]: one room, straight in.
 *
 * The title rides in on router state. A notification, a refresh or a shared link
 * has none, so it is looked up: in the collections you joined, then your own.
 */
export default function CollectionChatPage() {
  const { collectionId } = useParams();
  const { state } = useLocation();
  const [found, setFound] = useState(null); // { id, title }

  useEffect(() => {
    if (state?.title) return undefined;
    let live = true;
    (async () => {
      const mine = (c) => c.id === collectionId;
      const c = (await getJoinedCollections()).find(mine) || (await getMyProfile())?.collections?.find(mine);
      if (live && c) setFound(c);
    })().catch(() => { /* it stays "Discussion" */ });
    return () => { live = false; };
  }, [collectionId, state?.title]);

  return (
    <CollectionChat
      key={collectionId}
      collectionId={collectionId}
      title={state?.title || (found?.id === collectionId && found.title) || "Discussion"}
      back={<Link to="/collections" className="chat-back">← <span className="chat-back-word">Collections</span></Link>}
      notice={<PushPrompt />}
    />
  );
}
