import { useLayoutEffect, useRef, useState } from "react";
import { ArrowDown, Search, X } from "lucide-react";
import { OverflowMenu } from "./ChatMessage";
import "./chat.css";

export const REPORT_CATEGORIES = [
  { id: "harassment", label: "harassment" },
  { id: "hate", label: "hate" },
  { id: "spam", label: "spam" },
  { id: "self_harm", label: "concern for their safety" },
  { id: "pii", label: "personal information" },
  { id: "other", label: "something else" },
];

/**
 * The frame both conversations share: a header that always says who you are
 * talking to, one scrolling transcript, and a composer welded to the bottom.
 *
 * It fills the window below the app header. That is measured, because the header
 * differs by width, and from the visual viewport, because a phone's keyboard
 * shrinks that and not `dvh`.
 */
export default function ChatShell({
  back, cover, title, status, menu, menuLabel, search, filter, banner, chat, label, notice, composer, children,
}) {
  const shell = useRef(null);
  const [searching, setSearching] = useState(false);
  // A filter in force keeps its row on screen: hidden, it reads as lost messages.
  const showSearch = searching || !!search.value || filter?.active;

  useLayoutEffect(() => {
    const el = shell.current;
    const vv = window.visualViewport;
    const fit = () => {
      const top = el.getBoundingClientRect().top + window.scrollY;
      el.style.setProperty("--chat-h", `${Math.max(320, (vv?.height || window.innerHeight) - top)}px`);
    };
    fit();
    document.fonts?.ready.then(() => shell.current && fit());
    window.addEventListener("resize", fit);
    vv?.addEventListener("resize", fit);
    return () => { window.removeEventListener("resize", fit); vv?.removeEventListener("resize", fit); };
  }, []);

  const closeSearch = () => { setSearching(false); search.onChange(""); filter?.clear(); };

  return (
    <section className="chat-shell" ref={shell}>
      <header className="chat-head">
        {back}
        {cover && <img className="chat-head-cover" src={cover} alt="" />}
        <div className="chat-head-text">
          <h1 className="chat-head-title">{title}</h1>
          <p className="chat-head-status" aria-live="polite">{status}</p>
        </div>
        <button type="button" className="chat-act" aria-label="Search" aria-expanded={!!showSearch}
          onClick={() => (showSearch ? closeSearch() : setSearching(true))}>
          <Search size={18} aria-hidden="true" />
        </button>
        <OverflowMenu label={menuLabel} items={menu} />
      </header>

      {showSearch && (
        <div className="chat-search">
          <input type="search" autoFocus={searching} value={search.value} placeholder={search.label} aria-label={search.label}
            onChange={(e) => search.onChange(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Escape") closeSearch(); }} />
          {filter?.control}
          <button type="button" className="chat-act" aria-label="Close search" onClick={closeSearch}>
            <X size={16} aria-hidden="true" />
          </button>
        </div>
      )}
      {banner}

      <div className="chat-log-wrap">
        <div className="chat-log" ref={chat.scroll.scrollerRef} onScroll={chat.scroll.onScroll}
          role="log" aria-label={label} tabIndex={0}>
          <div className="chat-log-inner" ref={chat.scroll.contentRef}>
            {chat.loading ? <p className="chat-note">Opening…</p> : chat.failed ? (
              <div className="chat-note" role="alert">
                Couldn't open this conversation.{" "}
                <button type="button" className="chat-link" onClick={chat.reload}>Try again</button>
              </div>
            ) : (
              <>
                {chat.hasOlder && (
                  <button type="button" className="chat-link chat-older" onClick={chat.older}>
                    {search.value ? "Only what's loaded is searched. Load earlier" : "Load earlier"}
                  </button>
                )}
                {children}
              </>
            )}
            {notice}
          </div>
        </div>
        {chat.newBelow && (
          <button type="button" className="chat-jump" onClick={chat.jumpToNewest}>
            <ArrowDown size={14} aria-hidden="true" /> New messages
          </button>
        )}
      </div>

      {(chat.offline || chat.stale) && (
        <p className="chat-net" role="status">Reconnecting… messages still arrive, just slower.</p>
      )}
      {composer}
    </section>
  );
}
