import { useLayoutEffect, useRef, useState } from "react";
import { ArrowUp } from "lucide-react";
import PendingImage from "../PendingImage";

const MAX = 2000; // both services' own limit
const isTouch = () => !!window.matchMedia?.("(pointer: coarse)").matches;

/**
 * Where you write. One line until you need more.
 *
 * `enterSends` (rooms) sends on Enter, except on a touch keyboard, where Return
 * is the only way to get a new line. Letters keep Enter for paragraphs. Ctrl or
 * Cmd + Enter sends in both.
 *
 * `tools(openPicker)` draws whatever sits left of the box.
 */
export default function Composer({
  inputRef, value, onChange, onKeyDown, onSend, sendLabel, placeholder, enterSends = false,
  file, onFile, replyTo, onCancelReply, error, tools, hint, children,
}) {
  const picker = useRef(null);
  const [fileError, setFileError] = useState("");
  const ready = !!value.trim() || !!file;

  useLayoutEffect(() => {
    const el = inputRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight}px`;
  }, [value, inputRef]);

  const pick = (e) => {
    const f = e.target.files?.[0];
    e.target.value = ""; // the same file can be picked again
    if (!f) return;
    const ok = /^image\/(png|jpeg|webp)$/.test(f.type);
    setFileError(ok ? "" : "Only PNG, JPEG or WEBP images are supported.");
    if (ok) onFile(f);
  };

  const keys = (e) => {
    onKeyDown?.(e);
    // isComposing: Enter that confirms an IME character is not a send.
    if (e.defaultPrevented || e.key !== "Enter" || e.nativeEvent?.isComposing) return;
    if (e.ctrlKey || e.metaKey || (enterSends && !e.shiftKey && !isTouch())) {
      e.preventDefault();
      if (ready) onSend();
    }
  };

  return (
    <form className="chat-compose" onSubmit={(e) => { e.preventDefault(); if (ready) onSend(); }}>
      {(error || fileError) && <p className="chat-error" role="alert">{error || fileError}</p>}
      <div className="chat-compose-box">
        {replyTo && (
          <div className="chat-replying">
            <div className="chat-replying-text">
              <span className="chat-quote-who">
                Replying to {replyTo.mine ? "yourself" : replyTo.handle ? `@${replyTo.handle}` : "a reader"}
              </span>
              <p className="chat-replying-body">{replyTo.body}</p>
            </div>
            <button type="button" className="chat-x" onClick={onCancelReply} aria-label="Cancel reply">×</button>
          </div>
        )}
        {file && <PendingImage file={file} onRemove={() => onFile(null)} />}
        {children}
        <div className="chat-compose-row">
          <input ref={picker} type="file" accept="image/png,image/jpeg,image/webp" onChange={pick} hidden />
          {tools(() => picker.current?.click())}
          <textarea ref={inputRef} className="chat-input" rows={1} maxLength={MAX} aria-label="Your message"
            placeholder={placeholder} value={value} onChange={onChange} onKeyDown={keys} />
          {/* mousedown would take focus from the box and drop a phone's keyboard */}
          <button className="chat-send" aria-label={sendLabel} disabled={!ready} onMouseDown={(e) => e.preventDefault()}>
            <ArrowUp size={18} aria-hidden="true" />
          </button>
        </div>
      </div>
      {hint && <p className="chat-hint" aria-live="polite">{hint}</p>}
    </form>
  );
}
