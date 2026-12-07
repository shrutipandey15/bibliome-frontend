import { useState } from "react";
import { titleCase } from "../utils/titleCase";
import { isPlaceholderCover } from "./BookCard";
import "./Cover.css";

/** Display-only: "catriona ward" / "Catriona ward" → "Catriona Ward". A word that
 *  already carries a capital past its first letter ("McCarthy") is left alone. */
export const authorCase = (a) =>
  a ? a.split(" ").map((w) => (w.slice(1) !== w.slice(1).toLowerCase() ? w : w.charAt(0).toUpperCase() + w.slice(1))).join(" ") : a;

/**
 * The one cover (ui brief 2.4): the real scan when there is one, otherwise the
 * typographic cover — the book's strongest feeling as the cloth, author and title
 * set on it. Never a "no image" placeholder, never a bare colour block. It fills
 * its box; the caller sizes it. Text drops out on very small covers (a container
 * query), leaving the cloth and the glyph.
 */
export default function Cover({ url, title, author, color, glyph, className = "" }) {
  const [state, setState] = useState(url ? "loading" : "none");
  const showImg = url && state !== "none";
  return (
    <span className={`cover ${className}`} style={{ "--cv-color": color || "var(--accent)" }} aria-hidden="true">
      {state !== "loaded" && (
        <span className="cover-type">
          {glyph && <span className="cover-glyph">{glyph}</span>}
          {author && <span className="cover-author">{authorCase(author)}</span>}
          <span className="cover-title">{titleCase(title)}</span>
        </span>
      )}
      {showImg && (
        <img
          className="cover-img"
          src={url}
          alt=""
          loading="lazy"
          style={{ opacity: state === "loaded" ? 1 : 0 }}
          onLoad={(e) => setState(isPlaceholderCover(e.target) ? "none" : "loaded")}
          onError={() => setState("none")}
        />
      )}
    </span>
  );
}
