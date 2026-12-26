import { useState, useEffect } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useAuth } from "../contexts/AuthContext";
import Modal from "../components/Modal";
import PasswordField from "../components/PasswordField";
import PushToggle from "../components/PushToggle";
import TabBar from "../components/TabBar";
import { getSettings, updateSettings, generateShareToken, revokeShareTokens, changeHandle, getNotificationPrefs, updateNotificationPrefs, setReadFor, exportMyData, deleteAccount } from "../services/api";
import { useJournalKey } from "../contexts/JournalKeyContext";
import ReadForQuestion from "../components/dna/ReadForQuestion";
import "./SettingsPage.css";

const SECTIONS = [
  { id: "profile",       label: "Profile" },
  { id: "visibility",    label: "Visibility" },
  { id: "notifications", label: "Notifications" },
  { id: "account",       label: "Account" },
  { id: "security",      label: "Security" },
  { id: "data",          label: "Your data" },
  { id: "danger",        label: "Danger zone" },
];

const HOURS = Array.from({ length: 24 }, (_, h) => h);
// Python weekday order, as the server stores it: 0 = Monday.
const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
const fmtHour = (h) => `${String(h).padStart(2, "0")}:00`;

// The profile_visibility control [F2.8 / B2.1]. Only the journal is always
// private. The profile this governs shows now-reading, the 12 most recent
// books, the figures and the DNA card (profile_service.compose_profile), so
// the copy below says so rather than calling the shelf private (13 Dec #4).
//
// "Public — anyone on the web; indexable and shareable" is gone: it was never
// any of those things. `GET /profile/{handle}` requires a signed-in user, and
// the only unauthenticated route in the API is the share-token DNA card, which
// is a capability link that ignores this setting. So the option selected the
// same audience as Community while promising the open web. An account already
// set to public is still described honestly below rather than silently rewritten
// — changing someone's privacy setting for them is not ours to do.
// Support address from build config. Unset → the change-email line is hidden
// rather than shipping a placeholder (fix brief 13 Dec #1).
const SUPPORT_EMAIL = import.meta.env.VITE_SUPPORT_EMAIL;

const VISIBILITY_OPTIONS = [
  { value: "private",   title: "Private",   desc: "Only you. Your profile page is visible to no one else." },
  { value: "community", title: "Signed-in readers", desc: "Any signed-in reader who visits your handle can see your profile. Nobody outside Bibliome can." },
];

// Shown only to accounts already holding the retired value, so the radio group
// still reflects reality for them and they can move off it.
const LEGACY_PUBLIC = {
  value: "public", title: "Public (retired)",
  desc: "Behaves exactly like Signed-in readers: your profile was never readable without an account. Pick that one to say so plainly.",
};

export default function SettingsPage() {
  const { user, logout, refreshUser } = useAuth();
  const { changePasswordWithRewrap } = useJournalKey();
  const navigate = useNavigate();

  // `?section=security` lands a security notification on the right panel rather
  // than on the profile tab. Validated against the real list so a junk param
  // falls back rather than rendering an empty page.
  const [searchParams] = useSearchParams();
  const [section, setSection] = useState(() => {
    const requested = searchParams.get("section");
    return SECTIONS.some((s) => s.id === requested) ? requested : "profile";
  });
  const [displayName, setDisplayName] = useState("");
  const [currentPw, setCurrentPw] = useState("");
  const [newPw, setNewPw] = useState("");
  const [confirmPw, setConfirmPw] = useState("");
  const [saving, setSaving] = useState(false);
  const [changingPw, setChangingPw] = useState(false);
  const [toast, setToast] = useState(null);
  const [visibility, setVisibility] = useState(null);
  const [savingVis, setSavingVis] = useState(false);
  const [handle, setHandle] = useState("");
  const [feelingsPublic, setFeelingsPublic] = useState(null);     // null until loaded
  const [savedHandle, setSavedHandle] = useState("");
  const [savingHandle, setSavingHandle] = useState(false);
  const [shareLink, setShareLink] = useState(null);
  const [shareBusy, setShareBusy] = useState(false);
  const [prefs, setPrefs] = useState(null);
  const [prefsBusy, setPrefsBusy] = useState(false);
  const [readFor, setReadForState] = useState([]);
  const [savingReadFor, setSavingReadFor] = useState(false);
  // Phones only: the rail is CSS-hidden below 640 and this sheet replaces it.
  const [secSheet, setSecSheet] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [deletePw, setDeletePw] = useState("");
  const [deleteConfirm, setDeleteConfirm] = useState("");
  const [deleting, setDeleting] = useState(false);

  const showToast = (message, type = "error") => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 4000);
  };

  useEffect(() => {
    getSettings().then((s) => {
      if (s) {
        setDisplayName(s.display_name || "");
        setVisibility(s.profile_visibility || "private");
        setHandle(s.handle || s.username || "");
        setSavedHandle(s.handle || s.username || "");
        setFeelingsPublic(s.feelings_public !== false);
        setReadForState(s.reads_for || []); // stated preference lives on /user/settings [F7.7]
      }
    });
  }, []);

  useEffect(() => {
    getNotificationPrefs().then((p) => { if (p) setPrefs(p); });
  }, []);

  const handleSaveReadFor = async (values) => {
    setSavingReadFor(true);
    try { await setReadFor(values); setReadForState(values); showToast("Saved what you read for.", "success"); }
    finally { setSavingReadFor(false); }
  };

  // Persist a partial prefs change optimistically; revert on failure.
  const savePrefs = async (patch) => {
    if (!prefs || prefsBusy) return;
    const prev = prefs;
    setPrefs({ ...prefs, ...patch }); // optimistic
    setPrefsBusy(true);
    try {
      const saved = await updateNotificationPrefs(patch);
      setPrefs(saved);
    } catch (err) {
      setPrefs(prev);
      showToast(err.message || "Couldn't update preferences");
    }
    setPrefsBusy(false);
  };

  const handleChangeHandle = async () => {
    const next = handle.trim();
    if (!next || next === savedHandle || savingHandle) return;
    setSavingHandle(true);
    try {
      await changeHandle(next);
      setSavedHandle(next);
      if (refreshUser) await refreshUser();
      showToast("Handle changed. Your old handle redirects for a short grace window.", "success");
    } catch (err) {
      setHandle(savedHandle); // revert
      showToast(err.message || "Couldn't change handle");
    }
    setSavingHandle(false);
  };

  const handleVisibility = async (next) => {
    if (next === visibility || savingVis) return;
    const prev = visibility;
    setVisibility(next); // optimistic
    setSavingVis(true);
    try {
      await updateSettings({ profile_visibility: next });
      showToast("Visibility updated", "success");
    } catch (err) {
      setVisibility(prev); // revert on failure
      showToast(err.message || "Couldn't update visibility");
    }
    setSavingVis(false);
  };

  const handleFeelingsPublic = async (next) => {
    setFeelingsPublic(next);
    try {
      await updateSettings({ feelings_public: next });
      refreshUser?.();
    } catch {
      setFeelingsPublic(!next);
      showToast("Couldn’t save that. Try again.");
    }
  };

  const handleCreateShareLink = async () => {
    setShareBusy(true);
    try {
      const { share_token } = await generateShareToken();
      setShareLink(`${window.location.origin}/s/${share_token}`);
      showToast("Here's your card link", "success");
    } catch (err) { showToast(err.message || "Couldn't create link"); }
    setShareBusy(false);
  };

  const handleRevokeShareLinks = async () => {
    setShareBusy(true);
    try {
      await revokeShareTokens();
      setShareLink(null);
      showToast("Card link turned off", "success");
    } catch (err) { showToast(err.message || "Couldn't revoke links"); }
    setShareBusy(false);
  };

  const handleCopyShareLink = async () => {
    try {
      await navigator.clipboard.writeText(shareLink);
      showToast("Copied to clipboard", "success");
    } catch { showToast("Copy failed — select and copy manually"); }
  };

  const handleSaveProfile = async () => {
    if (!displayName.trim()) return;
    setSaving(true);
    try {
      await updateSettings({ display_name: displayName.trim() });
      if (refreshUser) await refreshUser();
      showToast("Profile updated", "success");
    } catch (err) { showToast(err.message); }
    setSaving(false);
  };

  const handleChangePassword = async () => {
    if (!currentPw || !newPw) return;
    if (newPw.length < 8) { showToast("New password must be at least 8 characters"); return; }
    if (newPw !== confirmPw) { showToast("Passwords don't match"); return; }
    setChangingPw(true);
    try {
      // Not the bare changePassword(): the journal's key is wrapped under the
      // OLD password, and the server cannot re-wrap it (it has neither key). The
      // client re-wraps locally and both writes land in one transaction, so
      // there's no window where the stored wrap and the password disagree.
      // [journalCryptoContract.md §5]
      const result = await changePasswordWithRewrap(currentPw, newPw);
      setCurrentPw(""); setNewPw(""); setConfirmPw("");
      if (result?.journal && result.journal.rewrapped === false) {
        // The journal was locked, so there was no key in memory to re-wrap. The
        // password changed anyway; the journal now needs the recovery code. Say
        // so rather than letting them find out at the lock screen.
        showToast(
          "Password changed — but your journal was locked, so it stayed on the old password. Unlock it with your recovery code.",
          "error"
        );
      } else {
        showToast("Password changed", "success");
      }
    } catch (err) { showToast(err.message); }
    setChangingPw(false);
  };

  const handleExport = async () => {
    setExporting(true);
    try { await exportMyData(); }
    catch (err) { setToast({ message: err.message, type: "error" }); }
    setExporting(false);
  };

  const handleDelete = async (e) => {
    e.preventDefault();
    setDeleting(true);
    try {
      await deleteAccount(deletePw, deleteConfirm);
      await logout().catch(() => {});
      navigate("/");
    } catch (err) {
      setToast({ message: err.message, type: "error" });
      setDeleting(false);
    }
  };

  const handleLogout = async () => {
    // logout() revokes the refresh cookie server-side and clears local state
    // (including the cache). Navigate once it's done.
    await logout();
    navigate("/");
  };

  // The rail and the phone sheet render one list. Admin is a ROUTE rather than a
  // panel, so it carries `to` instead of an id — keeping it in the same array is
  // what stops the two navigations from drifting apart.
  const railItems = [
    ...SECTIONS,
    ...(user?.is_admin ? [{ id: "admin", label: "Admin", to: "/admin" }] : []),
  ];
  const currentLabel = SECTIONS.find((s) => s.id === section)?.label ?? "Profile";

  const pickFromSheet = (item) => {
    setSecSheet(false);
    if (item.to) { navigate(item.to); return; }
    setSection(item.id);
    // The panels swap in place under a sticky trigger, so without this you land
    // wherever the PREVIOUS panel had you scrolled — typically halfway down a
    // form you just left, with the new heading somewhere above the fold.
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  return (
    <div className="set-page">
      <TabBar active={null} barOnly />
      <div className="set-header">
        <div className="set-header-title">
          <h1 className="page-h1 set-h1">Settings</h1>
        </div>
        <div className="set-header-stat">
          <div className="label-sm">member since</div>
          <div className="set-stat-val">{user?.created_at ? new Date(user.created_at).getFullYear() : "—"}</div>
        </div>
      </div>
      <div className="rule-dbl" style={{ marginBottom: 24 }} />

      {/* Phones only — CSS-hidden above 640, where the rail beside the body
          carries this. Eight sections laid out as a wrapped grid cost
          most of a phone's first screen and still read as a wall; a sheet keeps
          the destination list one tap away and gives the panel the screen. */}
      <div className="set-secbar">
        <button
          className="set-sec-trigger"
          onClick={() => setSecSheet(true)}
          aria-haspopup="dialog"
        >
          <span className="set-sec-trigger-label">section</span>
          <span className="set-sec-trigger-value">{currentLabel} ⌄</span>
        </button>
      </div>

      {secSheet && (
        <Modal
          onClose={() => setSecSheet(false)}
          ariaLabel="Choose a section"
          className="rr-modal-card"
          backdropClassName="rr-modal-backdrop"
        >
          <div className="set-sec-sheet">
            <div className="label rr-sheet-head">settings</div>
            {railItems.map((item) => (
              <button
                key={item.id}
                type="button"
                className={`set-sec-sheet-item ${section === item.id ? "is-here" : ""}`}
                onClick={() => pickFromSheet(item)}
              >
                <span>{item.label}</span>
              </button>
            ))}
          </div>
        </Modal>
      )}

      <div className="set-grid">
        {/* RAIL */}
        <nav className="set-rail">
          {railItems.map((item) => (
            <button
              key={item.id}
              className={`set-rail-item ${section === item.id ? "active" : ""}`}
              onClick={() => (item.to ? navigate(item.to) : setSection(item.id))}
            >
              <span>{item.label}</span>
            </button>
          ))}
        </nav>

        {/* BODY */}
        <div className="set-body">
          {section === "profile" && (
            <div className="card editorial set-card">
              <div className="label" style={{ marginBottom: 12 }}>profile</div>
              <h3 className="set-card-h">Your name and handle</h3>
              <div className="set-field">
                <div className="label-sm set-field-label">display name</div>
                <input
                  className="set-input"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="Your display name"
                  maxLength={100}
                />
              </div>
              <button className="btn primary" onClick={handleSaveProfile} disabled={saving || !displayName.trim()}>
                {saving ? "Saving…" : "Save changes"}
              </button>

              <div className="rule" style={{ margin: "24px 0" }} />

              {/* Pseudonymous public handle [F3.1 / B3.1] */}
              <div className="set-field">
                <div className="label-sm set-field-label">public handle</div>
                <input
                  className="set-input"
                  value={handle}
                  onChange={(e) => setHandle(e.target.value)}
                  placeholder="your-handle"
                  maxLength={50}
                  aria-label="Public handle"
                />
                <p className="set-card-d" style={{ marginTop: 8, fontSize: 14 }}>
                  The only name others see on your echoes. You can change it occasionally; your
                  old handle keeps working for a while.
                </p>
              </div>
              <button className="btn secondary" onClick={handleChangeHandle} disabled={savingHandle || !handle.trim() || handle.trim() === savedHandle}>
                {savingHandle ? "Changing…" : "Change handle"}
              </button>

              <div className="rule" style={{ margin: "24px 0" }} />

              {/* What you read for — feeds the stated-vs-revealed insight class. [F7.7] */}
              <ReadForQuestion
                value={readFor}
                onSave={handleSaveReadFor}
                saving={savingReadFor}
                embedded
              />
            </div>
          )}

          {section === "visibility" && (
            <div className="card editorial set-card">
              <div className="label" style={{ marginBottom: 12 }}>visibility</div>
              <h3 className="set-card-h">Who can see what</h3>
              <dl className="set-who">
                <dt>Always only you</dt>
                <dd>Your journal, private notes and saved lines.</dd>
                <dt>You decide</dt>
                <dd>Each echo, when you post it. Your profile and your card link, below. Your collections, one by one.</dd>
                <dt>Everyone</dt>
                <dd>Books, and the feelings many readers share about them. Never who.</dd>
              </dl>

              <h3 className="set-card-h">Who can see your profile</h3>
              <p className="set-card-d">
                Your profile page has what you&rsquo;re reading now, your recent books with the strongest
                feeling for each, your figures, your DNA card, and the collections you&rsquo;ve opened.
              </p>

              <div className="set-vis" role="radiogroup" aria-label="Profile visibility">
                {(visibility === "public"
                  ? [...VISIBILITY_OPTIONS, LEGACY_PUBLIC]
                  : VISIBILITY_OPTIONS
                ).map((opt) => (
                  <label
                    key={opt.value}
                    className={`set-vis-opt ${visibility === opt.value ? "active" : ""}`}
                  >
                    <input
                      type="radio"
                      name="profile-visibility"
                      value={opt.value}
                      checked={visibility === opt.value}
                      disabled={savingVis || visibility === null}
                      onChange={() => handleVisibility(opt.value)}
                    />
                    <span className="set-vis-body">
                      <span className="set-vis-title">{opt.title}</span>
                      <span className="set-vis-desc">{opt.desc}</span>
                    </span>
                  </label>
                ))}
              </div>

              <div className="rule" style={{ margin: "24px 0" }} />

              <Toggle
                label="Count my feelings on open book pages"
                hint="A book’s page, which anyone can open, may name the feelings its readers share: at least five readers, and three who felt the same. Never who, how many or how strongly."
                checked={feelingsPublic === true}
                disabled={feelingsPublic === null}
                onChange={handleFeelingsPublic}
              />

              <div className="rule" style={{ margin: "24px 0" }} />

              <div className="label" style={{ marginBottom: 8 }}>card link</div>
              <p className="set-card-d">
                One private link to your reading DNA card. It works regardless of the setting above,
                stays the same every time you share, and stops working the moment you turn it off.
              </p>

              {shareLink && (
                <div className="set-share-out">
                  <input
                    className="set-input"
                    readOnly
                    value={shareLink}
                    aria-label="Your share link"
                    onFocus={(e) => e.target.select()}
                  />
                  <button className="btn secondary" onClick={handleCopyShareLink}>Copy</button>
                </div>
              )}

              <div className="set-share-actions">
                <button className="btn primary" onClick={handleCreateShareLink} disabled={shareBusy}>
                  {shareBusy ? "Working" : "Show my card link"}
                </button>
                <button className="btn secondary" onClick={handleRevokeShareLinks} disabled={shareBusy}>
                  Turn off my card link
                </button>
              </div>
            </div>
          )}

          {section === "notifications" && (
            <div className="card editorial set-card">
              <div className="label" style={{ marginBottom: 12 }}>notifications</div>
              {/* This used to read "nothing per-event", which was not what the
                  server does: replies and resonance notices are written the
                  moment they happen. What it actually does is collapse REPEAT
                  events on the same echo into one row — say that instead. */}
              <p className="set-card-d">
                Replies and resonance notices arrive when they happen. Several responses to
                the same echo collapse into one line rather than stacking up, the weekly
                digest is a summary you can switch off, and security alerts always come
                through. Quiet hours hold everything but security until they end.
              </p>

              {/* Push rides on exactly these rules — same prefs, same quiet
                  hours, same batching. It is a second delivery channel, not a
                  second set of decisions. [add-on to #6] */}
              <PushToggle />

              {!prefs ? (
                <div className="set-card-d">loading…</div>
              ) : (
                <>
                  <Toggle
                    label="Weekly digest"
                    hint="a little letter about you and your shelf, once a week. nosy, but in a cute way."
                    checked={prefs.digest_enabled}
                    disabled={prefsBusy}
                    onChange={(v) => savePrefs({ digest_enabled: v })}
                  />
                  {prefs.digest_enabled && (
                    <>
                      <div className="set-quiet">
                        <label className="set-quiet-field">
                          <span className="label-sm">day</span>
                          <select
                            className="set-input"
                            value={prefs.digest_day ?? 6}
                            disabled={prefsBusy}
                            onChange={(e) => savePrefs({ digest_day: Number(e.target.value) })}
                          >
                            {DAYS.map((d, i) => <option key={d} value={i}>{d}</option>)}
                          </select>
                        </label>
                        <label className="set-quiet-field">
                          <span className="label-sm">time</span>
                          <select
                            className="set-input"
                            value={prefs.digest_hour ?? 9}
                            disabled={prefsBusy}
                            onChange={(e) => savePrefs({ digest_hour: Number(e.target.value) })}
                          >
                            {HOURS.map((h) => <option key={h} value={h}>{fmtHour(h)}</option>)}
                          </select>
                        </label>
                        <span className="set-tz">{prefs.timezone || "UTC"}</span>
                      </div>
                      <div className="set-quiet">
                        <label className="set-quiet-field">
                          <span className="label-sm">recap voice</span>
                          <select
                            className="set-input"
                            value={prefs.recap_voice || "playful"}
                            disabled={prefsBusy}
                            onChange={(e) => savePrefs({ recap_voice: e.target.value })}
                          >
                            <option value="playful">Playful</option>
                            <option value="plain">Plain</option>
                          </select>
                        </label>
                        <span className="set-tz">Plain says the same things without the teasing.</span>
                      </div>
                    </>
                  )}

                  <Toggle
                    label="Daily book fact"
                    hint="one weird true book fact a day. you didn't ask. you're getting it anyway."
                    checked={prefs.fact_enabled ?? true}
                    disabled={prefsBusy}
                    onChange={(v) => savePrefs({ fact_enabled: v })}
                  />
                  {(prefs.fact_enabled ?? true) && (
                    <div className="set-quiet">
                      <label className="set-quiet-field">
                        <span className="label-sm">arrives at</span>
                        <select
                          className="set-input"
                          value={prefs.fact_hour ?? 10}
                          disabled={prefsBusy}
                          onChange={(e) => savePrefs({ fact_hour: Number(e.target.value) })}
                        >
                          {HOURS.map((h) => <option key={h} value={h}>{fmtHour(h)}</option>)}
                        </select>
                      </label>
                      <span className="set-tz">{prefs.timezone || "UTC"}</span>
                    </div>
                  )}

                  <div className="rule" style={{ margin: "20px 0" }} />

                  <div className="label-sm set-field-label">quiet hours</div>
                  <p className="set-card-d" style={{ fontSize: 14, marginTop: 4 }}>
                    we shut up during these hours. (security alerts still get through, sorry.)
                  </p>
                  <div className="set-quiet">
                    <label className="set-quiet-field">
                      <span className="label-sm">from</span>
                      <select
                        className="set-input"
                        value={prefs.quiet_hours_start ?? ""}
                        disabled={prefsBusy}
                        onChange={(e) => savePrefs({ quiet_hours_start: e.target.value === "" ? null : Number(e.target.value) })}
                      >
                        <option value="">off</option>
                        {HOURS.map((h) => <option key={h} value={h}>{fmtHour(h)}</option>)}
                      </select>
                    </label>
                    <label className="set-quiet-field">
                      <span className="label-sm">to</span>
                      <select
                        className="set-input"
                        value={prefs.quiet_hours_end ?? ""}
                        disabled={prefsBusy}
                        onChange={(e) => savePrefs({ quiet_hours_end: e.target.value === "" ? null : Number(e.target.value) })}
                      >
                        <option value="">off</option>
                        {HOURS.map((h) => <option key={h} value={h}>{fmtHour(h)}</option>)}
                      </select>
                    </label>
                    <span className="set-tz">{prefs.timezone || "UTC"}</span>
                  </div>

                  <div className="set-field" style={{ marginTop: 16 }}>
                    <div className="label-sm set-field-label">timezone</div>
                    <input
                      className="set-input"
                      value={prefs.timezone || ""}
                      disabled={prefsBusy}
                      placeholder="e.g. America/New_York"
                      onBlur={(e) => { const tz = e.target.value.trim(); if (tz && tz !== prefs.timezone) savePrefs({ timezone: tz }); }}
                      onChange={(e) => setPrefs({ ...prefs, timezone: e.target.value })}
                    />
                  </div>
                </>
              )}
            </div>
          )}

          {section === "account" && (
            <div className="card editorial set-card">
              <div className="label" style={{ marginBottom: 12 }}>account</div>
              <h3 className="set-card-h">The boring particulars.</h3>
              <Field label="email"    value={user?.email || "—"} />
              {SUPPORT_EMAIL && (
                <p className="set-card-d set-email-how">
                  Changing your email isn&rsquo;t in the app yet. Write to{" "}
                  <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a> from this address and it&rsquo;ll be moved for you.
                </p>
              )}
              <Field label="reading personality" value={user?.personality_type || "not generated yet"} />

              <h3 className="set-card-h" style={{ marginTop: 32 }}>Sign out</h3>
              <p className="set-card-d">Signing out clears your local cache.</p>
              <button className="btn secondary" onClick={handleLogout}>Sign out</button>
            </div>
          )}

          {section === "security" && (
            <div className="card editorial set-card">
              <div className="label" style={{ marginBottom: 12 }}>change password</div>
              <h3 className="set-card-h">Choose a new password.</h3>
              <div className="set-field">
                <div className="label-sm set-field-label">current password</div>
                <PasswordField className="set-input" value={currentPw} onChange={(e) => setCurrentPw(e.target.value)} placeholder="your current key" />
              </div>
              <div className="set-field">
                <div className="label-sm set-field-label">new password</div>
                <PasswordField className="set-input" value={newPw} onChange={(e) => setNewPw(e.target.value)} placeholder="min 8 chars" />
              </div>
              <div className="set-field">
                <div className="label-sm set-field-label">confirm</div>
                <PasswordField className="set-input" value={confirmPw} onChange={(e) => setConfirmPw(e.target.value)} placeholder="and again" />
              </div>
              <button className="btn primary" onClick={handleChangePassword} disabled={changingPw || !currentPw || !newPw || !confirmPw}>
                {changingPw ? "Changing…" : "Change password"}
              </button>
            </div>
          )}

          {section === "data" && (
            <div className="card editorial set-card">
              <div className="label" style={{ marginBottom: 12 }}>your data</div>
              <h3 className="set-card-h">Yours — fully.</h3>
              <p className="set-card-d">
                No ads. No selling. No third-party tracking. The shelf is private by default.
              </p>
              <p className="set-card-d">
                You choose who can read each echo when you post it, and can change it after.
              </p>
              <button className="btn secondary" onClick={handleExport} disabled={exporting}>
                {exporting ? "Packing it up…" : "Export everything (JSON)"}
              </button>
            </div>
          )}

          {section === "danger" && (
            <div className="card editorial set-card set-danger">
              <div className="label" style={{ marginBottom: 12, color: "var(--oxblood)" }}>danger zone</div>
              <h3 className="set-card-h">Delete the account.</h3>
              <p className="set-card-d">
                Everything goes: shelf, journal, DNA, echoes, messages. There is no undo
                and no restore. Export first if you want a copy.
              </p>
              <form onSubmit={handleDelete} className="set-delete">
                <label className="label-sm" htmlFor="del-pw">your password</label>
                <PasswordField
                  id="del-pw"
                  className="set-input"
                  autoComplete="current-password"
                  value={deletePw}
                  onChange={(e) => setDeletePw(e.target.value)}
                />
                <label className="label-sm" htmlFor="del-confirm">type DELETE MY ACCOUNT</label>
                <input
                  id="del-confirm"
                  className="set-input"
                  autoComplete="off"
                  value={deleteConfirm}
                  onChange={(e) => setDeleteConfirm(e.target.value)}
                />
                <button
                  type="submit"
                  className="btn danger"
                  disabled={deleting || !deletePw || deleteConfirm !== "DELETE MY ACCOUNT"}
                >
                  {deleting ? "Deleting…" : "Delete forever"}
                </button>
              </form>
            </div>
          )}
        </div>
      </div>

      {toast && <div className={`toast toast-${toast.type}`} onClick={() => setToast(null)}>{toast.message}</div>}
    </div>
  );
}

function Toggle({ label, hint, checked, disabled, onChange }) {
  return (
    <label className="set-toggle">
      <span className="set-toggle-text">
        <span className="set-toggle-label">{label}</span>
        {hint && <span className="set-toggle-hint">{hint}</span>}
      </span>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        disabled={disabled}
        className={`set-switch ${checked ? "on" : ""}`}
        onClick={() => onChange(!checked)}
      >
        <span className="set-switch-knob" />
      </button>
    </label>
  );
}

function Field({ label, value }) {
  return (
    <div className="set-field">
      <div className="label-sm set-field-label">{label}</div>
      <div className="set-field-value">{value}</div>
    </div>
  );
}
