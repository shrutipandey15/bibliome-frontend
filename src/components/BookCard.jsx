import { EMOTIONS, getPrimaryEmotion } from "../services/emotions";
import "./BookCard.css";
import Cover, { authorCase } from "./Cover";
import { titleCase } from "../utils/titleCase";
import { shownIntensity } from "../services/shelfFigures";

/* `width` is a CAP, not a fixed size. It used to be applied literally, so a
   150px card sat inside whatever track the grid gave it — fine at desktop
   widths, but at 320px the 2-column track is ~134px and the card overflowed its
   own cell, scrolling the whole page sideways. Fluid with a max-width renders
   identically wherever the track is wider than the cap (every desktop
   breakpoint) and simply shrinks below it. */
/* A loaded image that isn't a cover: Open Library's 1×1 "no cover" pixel, or
   Google Books' "image not available" PNG, which is always 128×170 (zoom=1) or
   575×750 (zoom=2). Real Google covers are JPEGs at other sizes. */
export function isPlaceholderCover(img) {
  const w = img.naturalWidth, h = img.naturalHeight;
  return w < 10 || h < 10 || (w === 128 && h === 170) || (w === 575 && h === 750);
}

export default function BookCard({ entry, index = 0, onClick, width = 144, showCaption = true }) {

  const primary = getPrimaryEmotion(entry);
  const intensity = shownIntensity(entry);
  const unread = entry.status === "want_to_read";
  const emos = (entry.emotions || []).slice(0, 3);

  const coverColor = primary.color || "var(--accent)";

  return (
    <div
      className="book-cover-wrap anim-fadeup"
      style={{ width: "100%", maxWidth: width, "--cover-w": "100%", animationDelay: `${Math.min(index, 8) * 0.05}s` }}
    >
      <div
        className="book-cover"
        onClick={onClick}
        style={{ "--cover-w": "100%", "--cv-color": coverColor }}
        // A button only when it does something: inside the digest's own
        // button it is just a picture, and nesting two buttons breaks both.
        {...(onClick && {
          role: "button",
          tabIndex: 0,
          onKeyDown: (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onClick(e); } },
          "aria-label": `${titleCase(entry.title)}${entry.author ? ` · ${authorCase(entry.author)}` : ""}`,
        })}
      >
        <Cover
          className="book-cover-face"
          url={entry.cover_url}
          title={entry.title}
          author={entry.author}
          color={coverColor}
          glyph={primary.glyph || "§"}
        />

        <div className="int-strip">
          {/* No bar for an untagged or unread book: it has no intensity, not a 5. */}
          <div className="int-fill" style={{ width: `${(intensity ?? 0) * 10}%` }} />
        </div>
      </div>

      {showCaption && (
        <div className="book-caption">
          <div className="bc-title">{titleCase(entry.title)}</div>
          <div className="bc-author">{authorCase(entry.author)}</div>
          <div className="bc-emos" title={emos.length ? `Feelings: ${emos.map((e) => EMOTIONS[e.emotion_id]?.name).filter(Boolean).join(", ")}` : undefined}>
            {emos.map((e) => {
              const em = EMOTIONS[e.emotion_id];
              if (!em) return null;
              return <span key={e.emotion_id} className="bc-dot" style={{ background: em.color }} />;
            })}
            {unread ? null : (
              intensity != null ? (
                <span className="bc-int">{intensity}/10</span>
              ) : (
                <span className="bc-int bc-int--none" title={entry.felt_fine ? "You said it was fine — not scored" : undefined}>
                  <span aria-hidden="true">no score</span>
                  <span className="sr-only">No intensity logged</span>
                </span>
              )
            )}
          </div>
        </div>
      )}
    </div>
  );
}
