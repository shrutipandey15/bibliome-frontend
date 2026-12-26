import { useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import {
  ArrowRight, CircleDashed, CloudSun, Compass, Eye, Fingerprint, Hourglass, Mail, MessageCircleQuestion,
  PenLine, Share2, Sparkles,
} from "lucide-react";
import { answerQuestion, getDigest, recordDigestClick } from "../services/api";
import { getCachedDigest, setCachedDigest } from "../services/offline";
import ThemeToggle from "../components/ThemeToggle";
import { EMOTIONS } from "../services/emotions";
import { useAuth } from "../contexts/AuthContext";
import { useJournal } from "../contexts/JournalContext";
import BookCard from "../components/BookCard";
import { titleCase } from "../utils/titleCase";
import "./DigestPage.css";

/**
 * One week's digest, drawn as a tiny private magazine: a cover (the lead, its
 * book, one big number), an "in this issue" strip to jump around, and each
 * section as its own object on the desk — a specimen card for the feeling, an
 * index card for a past note, a postcard for the weather, a sealed letter.
 *
 * The notification (and push) carries the subject and the lead's teaser; this
 * page reveals everything. Section ids are the deep-link anchors.
 */
export default function DigestPage() {
  const { period } = useParams();
  const { hash, search } = useLocation();
  const source = new URLSearchParams(search).get("from") === "push" ? "push" : "app";
  const { user } = useAuth();
  const [digest, setDigest] = useState(() => getCachedDigest(period));
  const [state, setState] = useState(digest ? "ready" : "loading"); // loading | ready | missing | offline
  const [stale, setStale] = useState(false);

  useEffect(() => {
    let live = true;
    getDigest(period)
      .then((d) => {
        if (!live) return;
        setDigest(d);
        setStale(false);
        setState("ready");
        setCachedDigest(period, d);
        recordDigestClick(period, "open", source);
      })
      .catch((e) => {
        if (!live) return;
        // Offline (an installed app opened from a push with no signal): show the
        // copy we kept if it's this week's, and say so; never "it isn't here".
        if (e?.kind === "offline") {
          const kept = getCachedDigest(period);
          if (kept) { setDigest(kept); setStale(true); setState("ready"); }
          else setState("offline");
        } else setState("missing");
      });
    return () => { live = false; };
  }, [period]);

  useEffect(() => {
    if (state === "ready" && hash) document.getElementById(hash.slice(1))?.scrollIntoView({ block: "start" });
  }, [state, hash]);

  return (
    <div className="dg-page">
      <div className="dg-bar">
        <ThemeToggle className="rr-theme-toggle" />
      </div>
      {state === "loading" && <p className="dg-quiet dg-center">Opening this week's issue…</p>}
      {state === "missing" && <p className="dg-quiet dg-center">That week's letter isn't here.</p>}
      {state === "offline" && (
        <p className="dg-quiet dg-center">You're offline. This week's letter will open once you're back.</p>
      )}
      {state === "ready" && (
        <>
          {stale && <p className="dg-stale">Offline · showing the copy saved on this device</p>}
          <DigestView digest={digest} period={period} name={user?.display_name || user?.handle || user?.username} />
        </>
      )}
    </div>
  );
}

// "2026-41" → "5 – 11 October 2026" (the ISO week, Monday to Sunday).
export function weekRange(period) {
  const m = /^(\d{4})-(\d{1,2})$/.exec(period || "");
  if (!m) return null;
  const [year, week] = [Number(m[1]), Number(m[2])];
  const jan4 = new Date(Date.UTC(year, 0, 4));
  const monday = new Date(jan4);
  monday.setUTCDate(jan4.getUTCDate() - ((jan4.getUTCDay() + 6) % 7) + (week - 1) * 7);
  const sunday = new Date(monday);
  sunday.setUTCDate(monday.getUTCDate() + 6);
  const day = (d, opts) => d.toLocaleDateString("en-GB", { timeZone: "UTC", ...opts });
  const sameMonth = monday.getUTCMonth() === sunday.getUTCMonth();
  return sameMonth
    ? `${day(monday, { day: "numeric" })} – ${day(sunday, { day: "numeric", month: "long", year: "numeric" })}`
    : `${day(monday, { day: "numeric", month: "short" })} – ${day(sunday, { day: "numeric", month: "short", year: "numeric" })}`;
}

// The days the issue actually counted ("2026-12-13", "2026-12-19" → "13 – 19 December 2026");
// older issues carry no dates, so they fall back to the ISO week.
export function issueRange(data, period) {
  if (!data?.start || !data?.end) return weekRange(period);
  const [a, b] = [new Date(`${data.start}T00:00:00Z`), new Date(`${data.end}T00:00:00Z`)];
  const day = (d, opts) => d.toLocaleDateString("en-GB", { timeZone: "UTC", ...opts });
  return a.getUTCMonth() === b.getUTCMonth()
    ? `${day(a, { day: "numeric" })} – ${day(b, { day: "numeric", month: "long", year: "numeric" })}`
    : `${day(a, { day: "numeric", month: "short" })} – ${day(b, { day: "numeric", month: "short", year: "numeric" })}`;
}

const ICON = {
  past_self: PenLine, archetype_letter: Mail, weather: CloudSun, while_away: Hourglass,
  emotion_of_week: Sparkles, drift: Compass, dna_waiting: Fingerprint, revealed: Eye,
  weekly_question: MessageCircleQuestion,
};

// Where a section's link goes, said plainly.
const GO = {
  change: "Have a look",
  drift: "See your DNA",
  archetype_letter: "Pin it to your DNA page",
  while_away: "Open the book",
  dna_waiting: "Add a book",
  revealed: "Meet yourself",
};

// The lead's first line can be the subject again ("Someone is forming here.");
// the headline has already said it.
const norm = (t) => t.trim().replace(/[.!]$/, "").toLowerCase();
function dropEcho(s, subject) {
  const [first, ...rest] = s.body.split("\n");
  return rest.length && norm(first) === norm(subject) ? { ...s, body: rest.join("\n") } : s;
}

// The one big number on the cover, when the lead has one.
function bigFigure(s) {
  const d = s.data || {};
  if (s.kind === "while_away" && d.type === "spike") return { n: `${d.x}×`, unit: "the usual views" };
  if (s.kind === "while_away" && d.type === "published") return { n: d.years, unit: "years since it came out" };
  if (s.kind === "while_away" && d.type === "author_born") return { n: d.years, unit: d.alive ? "years old this week" : "years since they were born" };
  if (s.kind === "while_away" && d.years) return { n: d.years, unit: d.years === 1 ? "year ago" : "years ago" };
  if (s.kind === "past_self" && s.data.when) return { words: `${s.data.when} ago` };
  return null;
}

/**
 * The issue itself. `preview` is the admin's read-only view of someone else's
 * digest: no reveals (they're the reader's own notes), no taps, no clicks.
 *
 * Issues from H on open on the reader's own week ("this_week"): a cover with
 * the week's headline and covers, the week told on paper, what changed, a line
 * from their past self, then the back pages. Older issues keep their old cover.
 */
export function DigestView({ digest, period, name, preview = false }) {
  const track = (section) => { if (!preview) recordDigestClick(period, section); };
  const ref = useReveal();
  const [first, ...rest] = digest.sections;
  const weekly = first.kind === "this_week";
  const issue = Number((period || "").split("-")[1]) || null;
  const front = rest.filter((s) => FRONT.has(s.kind));
  const back = rest.filter((s) => !FRONT.has(s.kind) && s.kind !== "weekly_question");
  const question = rest.find((s) => s.kind === "weekly_question");

  return (
    <article className="dg" ref={ref}>
      {weekly
        ? <WeekCover digest={digest} s={first} issue={issue} period={period} name={name} />
        : <Cover digest={digest} lead={dropEcho(first, digest.subject)} issue={issue} period={period}
            name={name} preview={preview} track={track} />}
      {weekly && <ThisWeek s={first} preview={preview} track={track} />}

      {front.map((s) => <Front key={s.kind} s={s} period={period} preview={preview} track={track} />)}

      {back.length > 0 && (
        <section className="dg-back dg-rise" aria-labelledby="dg-back-h">
          <h2 id="dg-back-h" className="dg-kicker">also in this issue</h2>
          <div className="dg-back-grid">
            {back.map((s) => <Piece key={s.kind} s={s} period={period} preview={preview} track={track} />)}
          </div>
        </section>
      )}

      {question && <div className="dg-rise"><Piece s={question} period={period} preview={preview} track={track} /></div>}

      {digest.action && (
        <aside className="dg-action dg-rise">
          <span className="dg-action-ring" aria-hidden="true" />
          <div>
            <div className="label-sm">one small thing · under ten seconds</div>
            {preview
              ? <div className="dg-action-label">{digest.action.label}</div>
              : <Link className="dg-action-label" to={digest.action.link} onClick={() => track("action")}>{digest.action.label}</Link>}
          </div>
          <ArrowRight className="dg-action-arrow" size={20} aria-hidden="true" />
        </aside>
      )}

      <footer className="dg-foot">
        <p className="dg-hand dg-signoff">Until next week.</p>
        {!preview && <Link className="dg-settings" to="/settings?section=notifications">Change when this arrives</Link>}
      </footer>
    </article>
  );
}

// Sections that read as part of the week, before the back pages.
const FRONT = new Set(["change", "revealed", "past_self", "dna_waiting"]);

/** Sections rise in as they scroll into view; with reduced motion (or no
 *  IntersectionObserver) they're simply there. */
function useReveal() {
  const ref = useRef(null);
  useEffect(() => {
    const root = ref.current;
    if (!root) return undefined;
    const items = [...root.querySelectorAll(".dg-rise")];
    const still = typeof IntersectionObserver === "undefined"
      || window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (still) { items.forEach((el) => el.classList.add("is-in")); return undefined; }
    const io = new IntersectionObserver((seen) => seen.forEach((e) => {
      if (e.isIntersecting) { e.target.classList.add("is-in"); io.unobserve(e.target); }
    }), { rootMargin: "0px 0px -8% 0px", threshold: 0.08 });
    items.forEach((el) => io.observe(el));
    return () => io.disconnect();
  });
  return ref;
}

/* ---------------- the week (H) ---------------- */

const STATE = { finished: "Finished", set_down: "Set down", started: "Started" };

function WeekCover({ digest, s, issue, period, name }) {
  const { entries } = useJournal();
  const books = s.data.books.slice(0, 4);
  return (
    <header id="cover" className="dg-cover dg-cover-week">
      <div className="dg-cover-top">
        <span>Bibliome</span>
        {issue && <span aria-label={`Issue ${issue}`}>No.&thinsp;{issue}</span>}
        <span>{issueRange(s.data, period)}</span>
      </div>
      <div className="dg-cover-grid">
        <div className="dg-cover-text">
          <div className="dg-issue">this week</div>
          <h1 className="dg-subject">{digest.subject}</h1>
          {name && <p className="dg-greet">for {name}</p>}
        </div>
        <div className={`dg-fan n${books.length}`} aria-hidden="true">
          {books.length
            ? books.map((b, i) => {
                const e = entries.find((x) => x.id === b.entry_id);
                return (
                  <div key={b.entry_id} className="dg-fan-book" style={{ "--i": i, "--n": books.length }}>
                    {e ? <BookCard entry={e} width={150} showCaption={false} />
                      : b.cover_url ? <img src={b.cover_url} alt="" />
                        : <span className="dg-fan-blank">{titleCase(b.title)}</span>}
                  </div>
                );
              })
            : <div className="dg-art-icon"><Hourglass size={52} strokeWidth={1.2} /></div>}
        </div>
      </div>
    </header>
  );
}

function ThisWeek({ s, preview, track }) {
  const { entries } = useJournal();
  const [lede, ...more] = s.body.split("\n").filter(Boolean);
  const notes = s.reveal?.notes || {};
  return (
    <section id="this_week" className="dg-sheet dg-week dg-rise">
      <h2 className="dg-kicker">this week</h2>
      <p className="dg-lede">{lede}</p>
      {more.map((l, i) => <p key={i} className="dg-story">{l}</p>)}
      {s.data.books.length > 0 && (
        <ol className="dg-ledger">
          {s.data.books.map((b) => {
            const emo = EMOTIONS[b.emotion];
            const e = entries.find((x) => x.id === b.entry_id);
            const cover = e ? <BookCard entry={e} width={56} showCaption={false} />
              : b.cover_url ? <img src={b.cover_url} alt="" loading="lazy" />
              : <span className="dg-ledger-blank" aria-hidden="true">{titleCase(b.title).slice(0, 1)}</span>;
            return (
              <li key={b.entry_id} className="dg-ledger-row">
                {preview ? <span className="dg-ledger-cover">{cover}</span>
                  : <Link className="dg-ledger-cover" to={`/book/${b.entry_id}`} onClick={() => track("this_week")}
                      aria-label={titleCase(b.title)}>{cover}</Link>}
                <div className="dg-ledger-text">
                  <span className="dg-ledger-when">{STATE[b.state]} · {b.day}</span>
                  <span className="dg-ledger-title">{titleCase(b.title)}</span>
                  {emo && (
                    <span className="dg-ledger-feel" style={{ "--emo": emo.color }}>
                      <i aria-hidden="true" />{emo.name}
                      {b.strength && <span className="dg-ledger-strength"> · {b.strength} of 10</span>}
                    </span>
                  )}
                  {notes[b.entry_id] && !preview && <p className="dg-hand dg-ledger-note">{notes[b.entry_id]}</p>}
                </div>
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}

function Front({ s, period, preview, track }) {
  if (s.kind === "past_self") {
    return (
      <section id={s.kind} className="dg-piece dg-index dg-rise">
        <span className="dg-clip" aria-hidden="true" />
        <h2 className="dg-kicker">{s.title}</h2>
        <p className="dg-text dg-text-big">{s.body}</p>
        {!preview && <PastSelfNote s={s} track={track} />}
      </section>
    );
  }
  if (s.kind === "change" || s.kind === "revealed") {
    const onThisPage = s.link.startsWith(`/digest/${period}`);
    return (
      <section id={s.kind} className="dg-change dg-rise">
        <h2 className="dg-kicker">{s.title}</h2>
        <p className="dg-pull">{s.body}</p>
        {!onThisPage && !preview && (
          <Link className="dg-more" to={s.link} onClick={() => track(s.kind)}>
            {GO[s.kind] || "Have a look"} <ArrowRight size={14} aria-hidden="true" />
          </Link>
        )}
      </section>
    );
  }
  return <div className="dg-rise"><Piece s={s} period={period} preview={preview} track={track} /></div>;
}

/* ---------------- the cover ---------------- */

function Cover({ digest, lead, issue, period, name, preview, track }) {
  const { entries } = useJournal();
  const onThisPage = lead.link.startsWith(`/digest/${period}`);
  const fig = bigFigure(lead);
  const book = lead.data?.entry_id ? entries.find((e) => e.id === lead.data.entry_id) : null;

  return (
    <header id={lead.kind} className={`dg-cover dg-k-${lead.kind}`}>
      <div className="dg-cover-top">
        <span>Bibliome</span>
        <span>{weekRange(period)}</span>
      </div>

      <div className="dg-cover-grid">
        <div className="dg-cover-text">
          {issue && <div className="dg-issue" aria-label={`Issue ${issue}`}>No.&thinsp;{issue}</div>}
          {digest.intro && <p className="dg-intro">{digest.intro}</p>}
          <h1 className="dg-subject">{digest.subject}</h1>
          {fig && (
            <div className="dg-figure">
              {fig.n != null ? <><b>{fig.n}</b> <span>{fig.unit}</span></> : <span className="dg-figure-words">{fig.words}</span>}
            </div>
          )}
          <LeadBody s={lead} preview={preview} track={track} />
          {!onThisPage && !preview && (
            <Link className="btn brass dg-cta" to={lead.link} onClick={() => track(lead.kind)}>
              {lead.button || "Open"} <ArrowRight size={16} aria-hidden="true" />
            </Link>
          )}
          {name && <p className="dg-greet">for {name}</p>}
        </div>

        <div className="dg-cover-art" aria-hidden="true">
          <CoverArt s={lead} book={book} />
        </div>
      </div>
    </header>
  );
}

function CoverArt({ s, book }) {
  if (book) return <div className="dg-art-book"><BookCard entry={book} width={170} showCaption={false} /></div>;
  if (s.kind === "dna_waiting") {
    return (
      <div className="dg-art-blur">
        <span className="dg-art-blur-glyph">◈</span>
        <span className="dg-art-blur-name">The Something Reader</span>
      </div>
    );
  }
  if (s.kind === "weather") return <Sky emotions={s.data.emotions} tall />;
  if (s.kind === "emotion_of_week") {
    const emo = EMOTIONS[s.data.emotion];
    return <div className="dg-art-orb" style={{ "--emo": emo?.color }}>{emo?.name}</div>;
  }
  if (s.kind === "archetype_letter") return <div className="dg-art-seal"><Mail size={40} /></div>;
  const Icon = ICON[s.kind] || CircleDashed;
  return <div className="dg-art-icon"><Icon size={56} strokeWidth={1.2} /></div>;
}

function LeadBody({ s, preview, track }) {
  if (s.kind === "archetype_letter") return <Letter text={s.body} />;
  if (s.kind === "weather") return <p className="dg-lead-text">{s.data.forecast}</p>;
  if (s.kind === "emotion_of_week") return <FeelingBody s={s} preview={preview} track={track} plain />;
  if (s.kind === "weekly_question") return <QuestionBody s={s} preview={preview} track={track} />;
  return (
    <>
      {s.body.split("\n").filter(Boolean).map((l, i) => <p key={i} className="dg-lead-text">{l}</p>)}
      {s.kind === "past_self" && !preview && <PastSelfNote s={s} track={track} />}
    </>
  );
}

/* ---------------- the smaller pieces ---------------- */

function Piece({ s, period, preview, track }) {
  const onThisPage = s.link.startsWith(`/digest/${period}`);
  const Icon = ICON[s.kind] || CircleDashed;
  const head = (
    <div className="dg-piece-head">
      <Icon size={15} aria-hidden="true" />
      <span className="label-sm">{s.title}</span>
    </div>
  );
  const more = !onThisPage && !preview && (
    <Link className="dg-more" to={s.link} onClick={() => track(s.kind)}>
      {GO[s.kind] || "Open"} <ArrowRight size={14} aria-hidden="true" />
    </Link>
  );

  switch (s.kind) {
    case "emotion_of_week": {
      const emo = EMOTIONS[s.data.emotion];
      return (
        <section id={s.kind} className="dg-piece dg-specimen" style={{ "--emo": emo?.color || "var(--brass)" }}>
          {head}
          <FeelingBody s={s} preview={preview} track={track} />
        </section>
      );
    }
    case "past_self":
      return (
        <section id={s.kind} className="dg-piece dg-index">
          <span className="dg-clip" aria-hidden="true" />
          {head}
          <p className="dg-index-when dg-hand">{s.data.when ? `${s.data.when} ago` : "a while ago"}</p>
          <p className="dg-text">{s.body}</p>
          {!preview && <PastSelfNote s={s} track={track} />}
        </section>
      );
    case "weather":
      return (
        <section id={s.kind} className="dg-piece dg-postcard">
          <Sky emotions={s.data.emotions} />
          <div className="dg-postcard-body">
            {head}
            <p className="dg-postcard-text">{s.data.forecast}</p>
            {!preview && <ShareForecast text={s.data.forecast} />}
          </div>
        </section>
      );
    case "weekly_question":
      return (
        <section id={s.kind} className="dg-piece dg-question">
          {head}
          <QuestionBody s={s} preview={preview} track={track} />
        </section>
      );
    case "archetype_letter":
      return (
        <section id={s.kind} className="dg-piece dg-envelope">
          <span className="dg-wax" aria-hidden="true">✦</span>
          {head}
          <Letter text={s.body} />
          {more}
        </section>
      );
    default:
      return (
        <section id={s.kind} className="dg-piece dg-plain">
          {head}
          {s.body.split("\n").filter(Boolean).map((l, i) => <p key={i} className="dg-text dg-text-big">{l}</p>)}
          {more}
        </section>
      );
  }
}

function Sky({ emotions, tall = false }) {
  const colors = emotions.map((slug) => EMOTIONS[slug]?.color || "#8a6a2e");
  return (
    <div className={`dg-sky${tall ? " is-tall" : ""}`}
      style={{ background: `radial-gradient(120% 90% at 85% 10%, ${colors[2]}cc 0%, transparent 55%), radial-gradient(90% 80% at 10% 100%, ${colors[1]} 0%, transparent 60%), ${colors[0]}` }}>
      {emotions.map((slug) => <span key={slug}>{EMOTIONS[slug]?.name || slug}</span>)}
    </div>
  );
}

function ShareForecast({ text }) {
  const [copied, setCopied] = useState(false);
  const share = async () => {
    try {
      if (navigator.share) await navigator.share({ text: `My shelf's weather: ${text}` });
      else { await navigator.clipboard.writeText(`My shelf's weather: ${text}`); setCopied(true); }
    } catch { /* dismissed */ }
  };
  return (
    <button className="dg-ghostbtn" onClick={share}>
      <Share2 size={14} aria-hidden="true" /> {copied ? "Copied" : "Share the forecast"}
    </button>
  );
}

function Letter({ text }) {
  // A last paragraph starting with "—" is the signature.
  const paras = text.split("\n\n");
  const sig = paras.length > 1 && paras[paras.length - 1].startsWith("—") ? paras.pop() : null;
  return (
    <div className="dg-letter">
      {paras.map((p, i) => <p key={i}>{p}</p>)}
      {sig && <p className="dg-letter-sig hand">{sig}</p>}
    </div>
  );
}

function FeelingBody({ s, preview, track, plain = false }) {
  const emo = EMOTIONS[s.data.emotion];
  const lines = s.body.split("\n");
  // A trailing "…book on your shelf…" line is about the shelf, not the essay.
  const tail = lines.length > 1 && /book on your shelf/i.test(lines[lines.length - 1]) ? lines.pop() : null;
  return (
    <div className="dg-feeling" style={{ "--emo": emo?.color || "var(--brass)" }}>
      {!plain && <div className="dg-feeling-name">{emo?.name || s.data.emotion}</div>}
      {emo?.label && <div className="dg-feeling-phrase">“{emo.label}”</div>}
      <blockquote className="dg-feeling-essay">{lines.map((l, i) => <p key={i}>{l}</p>)}</blockquote>
      {tail && <p className="dg-feeling-closest">{tail}</p>}
      {!preview && <TagFeeling s={s} track={track} />}
    </div>
  );
}

function PastSelfNote({ s, track }) {
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const r = s.reveal;
  if (!r) return <p className="dg-quiet">That note isn't on your shelf anymore.</p>;
  const notes = [r.note, r.finish_thought !== r.note ? r.finish_thought : null].filter(Boolean);
  return (
    <>
      {notes.map((n, i) => (
        <figure key={i} className={`dg-slip${open ? " is-open" : ""}`}>
          <blockquote className="dg-hand">{n}</blockquote>
          {!open && n.length > 180 && (
            <button className="dg-slip-more" onClick={() => setOpen(true)}>Read all of it</button>
          )}
        </figure>
      ))}
      <p className="dg-ask">How does it feel now?</p>
      <button className="dg-ghostbtn" onClick={() => { track("past_self"); navigate(`/?entry=${s.data.entry_id}`); }}>
        <PenLine size={14} aria-hidden="true" /> Re-tag {s.data.book}
      </button>
    </>
  );
}

function TagFeeling({ s, track }) {
  const { entries, editEntry } = useJournal();
  const [done, setDone] = useState(null);
  const slug = s.data.emotion;
  const name = EMOTIONS[slug]?.name || slug;
  const candidates = entries
    .filter((e) => e.status !== "want_to_read" && !e.emotions?.some((x) => x.emotion_id === slug))
    .slice(0, 10);

  const tag = async (e) => {
    const emotions = [...(e.emotions || []).map(({ emotion_id, strength }) => ({ emotion_id, strength })),
      { emotion_id: slug, strength: 6 }];
    await editEntry(e.id, { emotions });
    track("emotion_of_week");
    setDone(e.title);
  };

  if (done) return <p className="dg-ask">Tagged <em>{done}</em> with {name}.</p>;
  if (!candidates.length) return null;
  return (
    <div className="dg-tag">
      <p className="dg-ask">Which book gave you {name}? Tap its cover.</p>
      <div className="dg-shelfrow">
        {candidates.map((e) => (
          <button key={e.id} className="dg-shelfbook" onClick={() => tag(e)} aria-label={e.title} title={e.title}>
            <BookCard entry={e} width={64} showCaption={false} />
          </button>
        ))}
      </div>
    </div>
  );
}

/**
 * The weekly question: last week's answers (if three or more readers shared),
 * then this week's question and the reader's own answer. Nobody is ever named;
 * written notes appear only after review. Sharing is off unless ticked.
 */
function QuestionBody({ s, preview, track }) {
  const r = s.reveal || {};
  return (
    <div className="dg-q">
      {r.results && <QuestionResults question={s.data.results_question} results={r.results} />}
      <p className="dg-q-ask">{s.data.question}</p>
      {!preview && <AnswerForm s={s} mine={r.mine} track={track} />}
    </div>
  );
}

function QuestionResults({ question, results }) {
  const top = results.books[0]?.count || 1;
  return (
    <div className="dg-q-results">
      <div className="label-sm">last week · {results.count} readers answered</div>
      <p className="dg-q-last">“{question}”</p>
      {results.books.length > 0 && (
        <ol className="dg-q-books">
          {results.books.map((b) => (
            <li key={b.title}>
              <span className="dg-q-bar" style={{ width: `${(b.count / top) * 100}%` }} aria-hidden="true" />
              <span className="dg-q-title">{b.title}</span>
              <span className="dg-q-n">{b.count}</span>
            </li>
          ))}
        </ol>
      )}
      {results.notes.map((n, i) => (
        <blockquote key={i} className="dg-q-note">
          {n.note}
          {n.book_title && <cite> — on {n.book_title}</cite>}
        </blockquote>
      ))}
    </div>
  );
}

function AnswerForm({ s, mine, track }) {
  const { entries } = useJournal();
  const [entryId, setEntryId] = useState("");
  const [title, setTitle] = useState(mine?.book_title || "");
  const [note, setNote] = useState(mine?.note || "");
  const [share, setShare] = useState(!!mine?.share);
  const [state, setState] = useState(mine ? "saved" : "idle"); // idle | saving | saved | error
  const [error, setError] = useState(null);
  const shelf = entries.filter((e) => e.status !== "want_to_read");

  const submit = async (ev) => {
    ev.preventDefault();
    setState("saving");
    setError(null);
    try {
      await answerQuestion(s.data.question_period, {
        entry_id: entryId || null,
        book_title: entryId ? null : title.trim() || null,
        note: note.trim() || null,
        share,
      });
      track("weekly_question");
      setState("saved");
    } catch (e) {
      setError(e.message || "Couldn't save that.");
      setState("error");
    }
  };

  if (state === "saved") {
    return (
      <div className="dg-q-saved">
        <p>Your answer is in.{share ? " Others' answers arrive in next week's issue." : " It stays with you."}</p>
        <button className="dg-ghostbtn" onClick={() => setState("idle")}>Change it</button>
      </div>
    );
  }
  return (
    <form className="dg-q-form" onSubmit={submit}>
      <label className="dg-q-field">
        <span className="label-sm">a book</span>
        <select className="dg-q-input" value={entryId} onChange={(e) => setEntryId(e.target.value)}>
          <option value="">{shelf.length ? "Pick from your shelf…" : "Type one below"}</option>
          {shelf.map((e) => <option key={e.id} value={e.id}>{titleCase(e.title)}</option>)}
        </select>
      </label>
      {!entryId && (
        <input className="dg-q-input" placeholder="…or type a title" maxLength={300}
          value={title} onChange={(e) => setTitle(e.target.value)} aria-label="Book title" />
      )}
      <label className="dg-q-field">
        <span className="label-sm">a few words, if you like <span className="dg-q-count">{note.length}/280</span></span>
        <textarea className="dg-q-input" rows={3} maxLength={280} value={note} onChange={(e) => setNote(e.target.value)} />
      </label>
      <label className="dg-q-share">
        <input type="checkbox" checked={share} onChange={(e) => setShare(e.target.checked)} />
        <span>Share my answer with other readers, anonymously. Written words are read by a person before anyone sees them.</span>
      </label>
      {error && <p className="dg-q-error" role="alert">{error}</p>}
      <button className="btn brass" type="submit" disabled={state === "saving" || (!entryId && !title.trim() && !note.trim())}>
        {state === "saving" ? "Saving…" : "Answer"}
      </button>
    </form>
  );
}
