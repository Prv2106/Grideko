import { useEffect, useRef, useState } from "react";
import { api } from "../api/client.js";
import { useEvent } from "../hooks/useEvent.js";
import { getLanguage, t } from "../i18n/index.js";
import { IconPlus } from "./icons.jsx";

export const MAX_SCREENSHOTS = 15;
export const MAX_TEXT = 5000;

/** "Help improve Grideko": text plus up to 15 screenshots (pick, drop or paste), sent only on Send. */
export default function FeedbackModal({ onClose }) {
  const fileRef = useRef(null);
  const [text, setText] = useState("");
  const [replyTo, setReplyTo] = useState("");
  const [shots, setShots] = useState([]); // { file, url }
  const [status, setStatus] = useState("idle"); // idle | sending | sent
  const [error, setError] = useState(null);

  const addFiles = useEvent((files) => {
    const images = [...files].filter((file) => file.type.startsWith("image/"));
    const room = MAX_SCREENSHOTS - shots.length;
    setError(images.length > room ? t("feedback.tooMany", { max: MAX_SCREENSHOTS }) : null);
    setShots((current) => [...current, ...images.slice(0, room).map((file) => ({ file, url: URL.createObjectURL(file) }))]);
  });

  // While this dialog is open, App leaves pasted images to it.
  useEffect(() => {
    function onPaste(event) {
      const files = [...(event.clipboardData?.items ?? [])].filter((item) => item.type.startsWith("image/")).map((item) => item.getAsFile());
      if (files.length === 0) return;
      event.preventDefault();
      addFiles(files);
    }
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  }, [addFiles]);

  const urls = useRef([]);
  urls.current = shots.map((shot) => shot.url);
  useEffect(() => () => urls.current.forEach((url) => URL.revokeObjectURL(url)), []);

  function remove(index) {
    URL.revokeObjectURL(shots[index].url);
    setShots((current) => current.filter((_, i) => i !== index));
  }

  async function send(event) {
    event.preventDefault();
    setStatus("sending");
    setError(null);
    try {
      await api.sendFeedback({ text, replyTo, language: getLanguage(), images: shots.map((shot) => shot.file) });
      setStatus("sent");
    } catch (failure) {
      setStatus("idle");
      setError(t("feedback.failed", { message: failure.message }));
    }
  }

  return (
    <div className="glass-backdrop" onClick={onClose}>
      <div className="glass-modal compact feedback-modal" role="dialog" aria-modal="true" aria-label={t("feedback.title")} onClick={(event) => event.stopPropagation()}>
        <div className="glass-header">
          <h2>{t("feedback.title")}</h2>
          <button className="glass-close-btn" onClick={onClose} aria-label={t("common.close")}>&times;</button>
        </div>

        {status === "sent" ? (
          <div className="feedback-sent" role="status">
            <p>{t("feedback.thanks")}</p>
            <button type="button" className="btn btn-primary" onClick={onClose}>{t("common.close")}</button>
          </div>
        ) : (
          <form className="feedback-form" onSubmit={send}>
            <p className="feedback-intro">{t("feedback.intro")}</p>

            <label className="feedback-field">
              <span>{t("feedback.textLabel")}</span>
              <textarea
                value={text}
                onChange={(event) => setText(event.target.value)}
                maxLength={MAX_TEXT}
                rows={5}
                required
                placeholder={t("feedback.textPlaceholder")}
              />
            </label>

            <div
              className="feedback-shots"
              onDragOver={(event) => event.preventDefault()}
              onDrop={(event) => { event.preventDefault(); addFiles(event.dataTransfer.files); }}
            >
              <div className="feedback-shots-head">
                <span>{t("feedback.shots", { count: shots.length, max: MAX_SCREENSHOTS })}</span>
                <button type="button" className="btn btn-sm" onClick={() => fileRef.current.click()} disabled={shots.length >= MAX_SCREENSHOTS}>
                  <IconPlus /> {t("feedback.addShots")}
                </button>
              </div>
              {shots.length === 0 ? (
                <p className="settings-hint">{t("feedback.shotsHint")}</p>
              ) : (
                <ul className="feedback-thumbs">
                  {shots.map((shot, index) => (
                    <li key={shot.url}>
                      <img src={shot.url} alt={t("feedback.shotAlt", { n: index + 1 })} />
                      <button type="button" onClick={() => remove(index)} aria-label={t("feedback.removeShot", { n: index + 1 })}>&times;</button>
                    </li>
                  ))}
                </ul>
              )}
              <input ref={fileRef} type="file" accept="image/*" multiple hidden data-testid="feedback-input" onChange={(event) => { addFiles(event.target.files); event.target.value = ""; }} />
            </div>

            <label className="feedback-field">
              <span>{t("feedback.replyLabel")}</span>
              <input type="email" value={replyTo} onChange={(event) => setReplyTo(event.target.value)} autoComplete="email" />
            </label>

            <p className="settings-hint">{t("feedback.privacy")}</p>
            {error && <p className="feedback-error" role="alert">{error}</p>}

            <div className="feedback-actions">
              <button type="button" className="btn" onClick={onClose}>{t("common.cancel")}</button>
              <button type="submit" className="btn btn-primary" disabled={status === "sending" || !text.trim()}>
                {t(status === "sending" ? "feedback.sending" : "feedback.send")}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
