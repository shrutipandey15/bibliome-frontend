/**
 * A chat reaction, drawn like an old two-colour print: an ink line over a wash
 * that sits slightly off its edge. The colours live in chat.css.
 */
const FACE = <circle cx="16" cy="16" r="11" />;
const TEAR = "M0 0c1.7 2.3 2.5 3.5 2.5 4.800a2.5 2.5 0 0 1-5 0C-2.5 3.5-1.7 2.3 0 0Z";

const MARKS = {
  love: { shape: <path d="M16 26.500C10 21.8 5.5 17.8 5.5 12.6 5.5 9.2 8 6.8 11 6.800c2.1 0 3.9 1.1 5 3 1.1-1.9 2.9-3 5-3 3 0 5.5 2.4 5.5 5.8 0 5.2-4.5 9.2-10.5 13.900Z" /> },
  funny: {
    shape: FACE,
    lines: (
      <>
        <path d="M8.8 13.600c1-1.9 3.4-1.9 4.4 0M18.8 13.600c1-1.9 3.4-1.9 4.4 0" />
        <path className="rx-ink" d="M9.8 17.500h12.400c-.4 3.9-2.9 6.3-6.2 6.300s-5.8-2.4-6.2-6.300Z" />
      </>
    ),
  },
  crying: {
    shape: FACE,
    lines: (
      <>
        <path d="M8.8 12.600c1 1.5 3.3 1.5 4.3 0M18.9 12.600c1 1.5 3.3 1.5 4.3 0" />
        <ellipse className="rx-ink" cx="16" cy="19.6" rx="2.3" ry="2.7" />
        <path className="rx-tear" transform="translate(9.7 16) scale(.95 1.15)" d={TEAR} />
        <path className="rx-tear" transform="translate(22.3 16) scale(.95 1.15)" d={TEAR} />
      </>
    ),
  },
  whoa: {
    shape: FACE,
    lines: (
      <>
        <path d="M8.7 9.700c.8-.9 2.3-1.3 3.5-.9M23.3 9.700c-.8-.9-2.3-1.3-3.5-.9" />
        <circle className="rx-ink" cx="11.3" cy="13.7" r="1.5" />
        <circle className="rx-ink" cx="20.7" cy="13.7" r="1.5" />
        <ellipse className="rx-ink" cx="16" cy="21" rx="2.7" ry="3.5" />
      </>
    ),
  },
  yes: { solid: true, width: 40, shape: <text x="1" y="22">yes</text> },
  exactly: {
    solid: true,
    shape: (
      <>
        <path d="M10.2 5.500h4l-.8 13h-2.400ZM18.2 5.500h4l-.8 13h-2.400Z" />
        <circle cx="12.2" cy="23.9" r="2.1" />
        <circle cx="20.2" cy="23.9" r="2.1" />
      </>
    ),
  },
};

export default function ReactionMark({ kind }) {
  const { shape, lines, solid, width = 32 } = MARKS[kind];
  return (
    <svg className={`rx rx--${kind}`} viewBox={`0 0 ${width} 32`} aria-hidden="true">
      <g className="rx-wash" transform="translate(1.3 1.3)">{shape}</g>
      <g className={solid ? "rx-solid" : "rx-line"}>{shape}{lines}</g>
    </svg>
  );
}
