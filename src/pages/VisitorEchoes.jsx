import { useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { getPublicEchoes } from "../services/api";
import { stashReturn } from "../services/pendingInvite";
import { countOnce } from "../services/visitCounts";
import { useHead } from "../hooks/useHead";
import Modal from "../components/Modal";
import EchoCard from "../components/echo/EchoCard";
import EchoThread from "../components/echo/EchoThread";
import { VisitorBar } from "./VisitorBooks";
import "./BookPage.css";
import "./EchoesPage.css";

const SUPPORT_EMAIL = import.meta.env.VITE_SUPPORT_EMAIL;

/**
 * Echoes without an account: the ones whose authors chose "anyone". Reading is
 * open and so is writing a reply; posting it is what needs an account, and the
 * words are waiting in the thread on the other side of the form (EchoesPage).
 */
export default function VisitorEchoesPage() {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const open = params.get("echo");
  const [feed, setFeed] = useState({ echoes: [], next_cursor: null });
  const [status, setStatus] = useState("loading");    // loading | ready | error

  useHead({
    title: "Echoes: what books did to people — Bibliome",
    description: "Short notes from readers about what a book did to them. No stars, no likes, no follower counts. Read them without an account.",
    canonical: "/echoes",
  });

  const load = async (cursor = null) => {
    setStatus("loading");
    try {
      const page = await getPublicEchoes({ cursor });
      setFeed((f) => ({ ...page, echoes: cursor ? [...f.echoes, ...page.echoes] : page.echoes }));
      setStatus("ready");
    } catch { setStatus("error"); }
  };
  useEffect(() => { countOnce("visit", "other"); load(); }, []);

  const signUpToReply = (echoId, body) => {
    stashReturn(`/echoes?echo=${echoId}`, { then: "reply", echoId, body });
    navigate("/login?mode=register");
  };
  const signUpToWrite = () => { stashReturn("/echoes"); navigate("/login?mode=register"); };

  return (
    <div className="bk">
      <VisitorBar search />
      <main className="vb-main">
        <h1 className="bk-title vb-h1">Echoes</h1>
        <p className="bk-author">What books did to people, in their own words.</p>
        <button type="button" className="btn secondary" onClick={signUpToWrite}>Write one</button>

        <div className="ep-feed">
          {feed.echoes.map((echo) => (
            <EchoCard key={echo.id} echo={echo} onSignInToReply={signUpToReply} onReadMore={(e) => setParams({ echo: e.id })} />
          ))}
        </div>

        <div aria-live="polite">
          {status === "loading" && <p className="bk-muted" role="status">Loading…</p>}
          {status === "error" && (
            <p className="bk-empty" role="alert">
              Couldn’t load the echoes. <button type="button" className="bk-link" onClick={() => load(feed.next_cursor)}>Try again</button>
            </p>
          )}
          {status === "ready" && !feed.echoes.length && (
            <p className="bk-empty">Nobody has opened an echo to everyone yet. Signed-in readers can see the rest.</p>
          )}
        </div>
        {status === "ready" && feed.next_cursor && (
          <button type="button" className="ep-more" onClick={() => load(feed.next_cursor)}>Load older echoes</button>
        )}
        {status === "ready" && !!feed.echoes.length && !feed.next_cursor && (
          <p className="bk-muted bk-small">
            That’s it. Some echoes are only for signed-in readers: whoever wrote it decides.
            {SUPPORT_EMAIL && <> Something wrong with one? <a href={`mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent("Report an echo")}`}>Tell us</a>.</>}
          </p>
        )}
        <Link className="bk-link" to="/books">Look up a book</Link>
      </main>

      {open && (
        <Modal onClose={() => setParams({})} ariaLabel="Echo thread" className="et-modal-card" backdropClassName="rr-modal-backdrop">
          <EchoThread key={open} echoId={open} onSignInToReply={signUpToReply} onClose={() => setParams({})} />
        </Modal>
      )}
    </div>
  );
}
