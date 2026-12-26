import { useEffect, useState, useRef } from "react";
import { ASK_READ_FOR } from "../services/firstWeek";
import { emailTypo } from "../services/emailTypo";
import { peekThen } from "../services/pendingInvite";
import { readGuest } from "../services/guestShelf";
import { countOnce, signupPage } from "../services/visitCounts";
import { Link, useSearchParams } from "react-router-dom";
import { useAuth } from "../contexts/AuthContext";
import PasswordField from "../components/PasswordField";
import { useHead } from "../hooks/useHead";
import "./AuthPage.css";

function passwordStrength(pw) {
  if (!pw) return { score: 0, label: "", color: "" };
  let score = 0;
  if (pw.length >= 8) score++;
  if (pw.length >= 12) score++;
  if (/[a-z]/.test(pw) && /[A-Z]/.test(pw)) score++;
  if (/\d/.test(pw)) score++;
  if (/[^a-zA-Z0-9]/.test(pw)) score++;
  const levels = [
    { label: "", color: "var(--rule)" },
    { label: "kindling", color: "var(--accent)" },
    { label: "fair", color: "#c47a3a" },
    { label: "good", color: "var(--brass)" },
    { label: "solid as oak", color: "var(--moss)" },
    { label: "ironwood", color: "#5a8b6f" },
  ];
  return { score, ...levels[score] };
}

export default function AuthPage() {
  const { login, register } = useAuth();
  // The landing page's "Begin" sends ?mode=register so new readers land on the
  // create-account form instead of the sign-in one and its extra toggle tap.
  const [params] = useSearchParams();
  const [mode, setMode] = useState(params.get("mode") === "register" ? "register" : "login");

  // /login is a real entry point people are sent to, so it stays indexable —
  // it just needs to describe itself instead of inheriting the landing copy. [#2]
  useHead({
    title: "Sign in — Bibliome",
    canonical: "/login",
    description:
      "Sign in to Bibliome, or make an account. Free, no ads, and the journal is encrypted so we can't read it.",
  });

  const [from] = useState(() => signupPage(params.get("via")));
  useEffect(() => { if (mode === "register") countOnce("form_shown", from); }, [mode, from]);

  const [email, setEmail] = useState("");
  const [typo, setTypo] = useState(null);       // the address we think they meant
  const [askedTypo, setAskedTypo] = useState(null);
  // What they tapped before being asked for an account: named, so the form is
  // plainly a step in it and not a wall.
  const [then] = useState(peekThen);
  const [guest] = useState(() => readGuest().length);     // logged in this browser; they come along
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const cooldownRef = useRef(null);

  const startCooldown = (seconds) => {
    setCooldown(seconds);
    clearInterval(cooldownRef.current);
    cooldownRef.current = setInterval(() => {
      setCooldown((prev) => {
        if (prev <= 1) { clearInterval(cooldownRef.current); return 0; }
        return prev - 1;
      });
    }, 1000);
  };

  const validate = () => {
    if (mode === "register") {
      if (password.length < 8) return "Password must be at least 8 characters";
      const s = passwordStrength(password);
      if (s.score < 2) return "Password is too weak. Add uppercase, numbers, or symbols.";
    }
    if (!email.includes("@") || !email.includes(".")) return "Please enter a valid email";
    return null;
  };

  const submit = async (e) => {
    e.preventDefault();
    const validationError = validate();
    if (validationError) { setError(validationError); return; }
    setError("");
    // Enter can skip the blur that offers it. Asked once per address, then taken at their word.
    const meant = mode === "register" ? emailTypo(email) : null;
    if (meant && askedTypo !== email) { setTypo(meant); setAskedTypo(email); return; }
    setLoading(true);
    try {
      // register auto-logs-in (returns tokens + user, sets the refresh cookie),
      // so we never need a second login round-trip. [authCookieContract.md]
      if (mode === "register") {
        // The kind of page they came from, for a daily total: "book" or "card",
        // never which book, or whose card.
        const via = from;
        // The sign-up's last step, asked on the shelf it lands on (G). Set first:
        // signing up swaps this page for the shelf before `await` returns here.
        try { sessionStorage.setItem(ASK_READ_FOR, "1"); } catch { /* private mode: not asked */ }
        try {
          await register(email.toLowerCase().trim(), password, { via });
        } catch (err) {
          try { sessionStorage.removeItem(ASK_READ_FOR); } catch { /* ignore */ }
          throw err;
        }
      } else {
        await login(email.toLowerCase().trim(), password);
      }
    } catch (err) {
      const msg = err.message || "Something went wrong";
      setError(msg);
      const minuteMatch = msg.match(/(\d+)\s*minute/);
      if (minuteMatch) startCooldown(parseInt(minuteMatch[1]) * 60);
      else if (msg.includes("Too many")) startCooldown(parseInt(msg.match(/(\d+)s/)?.[1]) || 60);
    } finally {
      setLoading(false);
    }
  };

  const strength = mode === "register" ? passwordStrength(password) : null;
  const isDisabled = loading || cooldown > 0;
  const isLogin = mode === "login";

  return (
    <div className="auth-rr">
      <div className="auth-rr-left">
        <div className="auth-rr-mark">
          <div className="auth-rr-brand">
            Biblio<em>me</em>
          </div>
          <p className="auth-rr-tagline">Books you don't rate. Books you record.</p>
        </div>
        <div>
          <h1 className="auth-rr-h1">
            {isLogin ? <>Welcome back<br /><em>to your shelf.</em></> : <>Begin your<br /><em>private shelf.</em></>}
          </h1>
          <p className="auth-rr-dek">
            {isLogin
              ? "Your shelf is where you left it — a private record of what books did to you, and the portrait they add up to."
              : "A slow, small ritual. Log what books did to you — not ratings, but the actual weather. We'll map the patterns into a portrait of who you've become as a reader."}
          </p>

          {/* An "ECHO OF THE DAY" panel used to sit here: a quote about missing
              a train stop, credited to "@arun.d · Tomorrow ×3". Both were
              hardcoded twenty lines up — a testimonial from a reader who does
              not exist, presented as the day's real echo. That is the same
              fabrication this codebase has already removed three times over
              (the "2,841 readers shelved this week" counter, the "an actual
              reader's shelf, anonymised" caption, and an archetype the engine
              cannot return), and it cannot be made honest here: echoes require
              a signed-in user, so there is no real one to show a logged-out
              visitor. It is also what pushed the sign-in form below the fold on
              a phone — but the reason it's gone is the first one. */}
        </div>
        <div className="auth-rr-foot">BIBLIOME · ESTD. 2024 · A PRIVATE READER'S LEDGER</div>
      </div>

      <div className="auth-rr-right">
        <div className="auth-rr-form">
          <div className="label auth-rr-eyebrow">{then ? (isLogin ? "sign in to save it" : "one step to save it") : !isLogin && guest ? "one step to keep them" : isLogin ? "return to your shelf" : "begin your shelf"}</div>
          <h2 className={`auth-rr-h2${then?.book?.title || (guest && !isLogin) ? " auth-rr-h2--book" : ""}`}>
            {then?.book?.title
              ? (then.then === "log" ? <>Log <em>{then.book.title}</em>.</> : <>Save <em>{then.book.title}</em> to your shelf.</>)
              : then?.then === "reply" ? <>Post your <em>reply</em>.</>
              : isLogin ? <>Sign <em>in</em>.</>
              : guest ? <>Keep your <em>{guest === 1 ? "book" : `${guest} books`}</em>.</> : <>Create <em>account</em>.</>}
          </h2>

          <form onSubmit={submit} onInput={() => { if (!isLogin) countOnce("form_started", from); }}>
            <div className="auth-rr-field">
              <div className="label-sm auth-rr-fl">email</div>
              <input
                className="auth-rr-input"
                type="email"
                placeholder="you@example.com"
                value={email}
                onChange={(e) => { setEmail(e.target.value); setTypo(null); }}
                onBlur={() => { if (!isLogin) { const meant = emailTypo(email); setTypo(meant); if (meant) setAskedTypo(email); } }}
                required autoComplete="email"
                /* `type="email"` gets the @-bearing keyboard but does NOT stop
                   iOS capitalising the first letter or autocorrecting the
                   domain. `.toLowerCase()` on submit saves the address; it
                   doesn't stop the field looking wrong while you type it. */
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                inputMode="email"
                enterKeyHint="next"
              />
              {!isLogin && typo && (
                <p className="auth-rr-hint" role="alert">
                  Did you mean{" "}
                  <button type="button" className="auth-rr-link-italic auth-rr-switch"
                    onClick={() => { setEmail(typo); setTypo(null); }}>{typo}</button>?
                </p>
              )}
            </div>

            <div className="auth-rr-field">
              <div className="label-sm auth-rr-fl">password</div>
              <PasswordField
                className="auth-rr-input"
                placeholder={isLogin ? "your key" : "min 8 chars"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required minLength={isLogin ? 1 : 8}
                autoComplete={isLogin ? "current-password" : "new-password"}
                enterKeyHint="go"
              />
              {strength && password.length > 0 && (
                <div className="auth-rr-strength">
                  <div className="auth-rr-strength-segs">
                    {[1, 2, 3, 4, 5].map((i) => (
                      <div
                        key={i}
                        className="auth-rr-strength-seg"
                        style={{ background: i <= strength.score ? strength.color : "var(--rule-soft)" }}
                      />
                    ))}
                  </div>
                  <div className="label-sm auth-rr-strength-label" style={{ color: strength.color }}>
                    strength · {strength.label || "—"}
                  </div>
                </div>
              )}
            </div>

            {!isLogin && (
              <p className="auth-rr-hint">You’ll get a made-up name, like quiet-lantern-4821. You can change it in Settings.</p>
            )}

            {/* Announced, not merely drawn. On a phone the field that caused it
                is often scrolled under the keyboard when this appears. */}
            {error && <div className="auth-rr-error" role="alert">{error}</div>}
            {cooldown > 0 && (
              <div className="auth-rr-cooldown" role="status">
                Locked out. Try again in {Math.ceil(cooldown / 60)}:{String(cooldown % 60).padStart(2, "0")}
              </div>
            )}

            <button type="submit" className="btn auth-rr-submit" disabled={isDisabled}>
              {loading ? "Signing in\u2026" : cooldown > 0 ? "Locked" : isLogin ? "Sign in" : "Create account"}
            </button>
          </form>

          <div className="auth-rr-links">
            <Link to="/reset-password" className="auth-rr-link-italic">Forgot your password?</Link>
            {/* Was an `<a role="button">` with no href. An anchor without one is
                not focusable, so the only route from sign-in to registration
                could not be reached by keyboard at all — and `role="button"`
                told a screen reader it was a button while it stayed untabbable.
                A real button, which is what it always was. */}
            <button
              type="button"
              className="auth-rr-link-italic auth-rr-switch"
              onClick={() => {
                setMode(isLogin ? "register" : "login");
                setError("");
                setTypo(null);
              }}
            >
              {isLogin ? "New here? Create an account" : "Have an account? Sign in"}
            </button>
          </div>

          <div className="auth-rr-trust">
            <div className="auth-rr-trust-dot">✦</div>
            <div className="auth-rr-trust-text">No ads, no tracking, no feeds. Your shelf is yours.</div>
          </div>
        </div>
      </div>
    </div>
  );
}
