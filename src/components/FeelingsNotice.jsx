import { useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../contexts/AuthContext";
import { updateSettings } from "../services/api";
import "./PushPrompt.css";

/**
 * The announcement: readers' feelings count towards what a book's open page says,
 * unless they opt out. Stays on the shelf until answered (`feelings_public` is
 * null), because theirs are counted meanwhile and they should know.
 */
export default function FeelingsNotice() {
  const { user, refreshUser } = useAuth();
  const [state, setState] = useState("idle");       // idle | busy | error | done
  // undefined: a server that doesn't have this yet.
  if (user?.feelings_public !== null || state === "done") return null;

  const answer = async (yes) => {
    setState("busy");
    try {
      await updateSettings({ feelings_public: yes });
      setState("done");
      refreshUser();
    } catch { setState("error"); }
  };

  return (
    <div className="push-prompt" role="region" aria-label="Book pages are open now">
      <p className="push-prompt-text">
        Anyone can look up a book here now, without an account. Its page can name the feelings
        readers share, once at least five have logged it and three felt the same. Never who, how
        many or how strongly. Yours count unless you leave them out, here or any time in{" "}
        <Link to="/settings?section=visibility">Settings</Link>.
        {state === "error" && <span role="alert"> That didn’t save. Try again.</span>}
      </p>
      <div className="push-prompt-actions">
        <button type="button" className="btn brass" onClick={() => answer(true)} disabled={state === "busy"}>Got it</button>
        <button type="button" className="push-prompt-no" onClick={() => answer(false)} disabled={state === "busy"}>leave mine out</button>
      </div>
    </div>
  );
}
