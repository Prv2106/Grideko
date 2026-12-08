import express from "express";
import multer from "multer";
import { HttpError, assertRequest, wrap } from "../http.js";
import { assertImageBuffer } from "../media.js";
import { USER_AGENT } from "../providers.js";

export const FEEDBACK_LIMITS = Object.freeze({ images: 15, text: 5000 });
const SYSTEMS = { darwin: "macOS", win32: "Windows", linux: "Linux" };
const EMAIL = /^[^\s@<>"]{1,64}@[^\s@<>"]{1,190}\.[a-z]{2,}$/i;

/**
 * POST /feedback: checks a tester's report, re-encodes every screenshot as a fresh JPEG (only pixels survive)
 * and forwards it to the feedback relay, which emails it. Nothing is sent without this explicit request.
 */
export function createFeedbackService({ config, fetchImpl }) {
  const router = express.Router();
  const upload = multer({
    storage: multer.memoryStorage(),
    limits: { files: FEEDBACK_LIMITS.images, fileSize: config.maxImageBytes, fields: 4 },
  });

  router.post("/feedback", upload.array("images"), wrap(async (req, res) => {
    assertRequest(config.imageShrinker, "Feedback needs the desktop app", 503);
    const text = String(req.body.text ?? "").trim();
    assertRequest(text.length > 0 && text.length <= FEEDBACK_LIMITS.text, `text must be 1-${FEEDBACK_LIMITS.text} characters`);
    const replyTo = String(req.body.replyTo ?? "").trim();
    assertRequest(replyTo === "" || EMAIL.test(replyTo), "replyTo must be an email address");
    assertRequest(["it", "en"].includes(req.body.language), "language must be it or en");

    const form = new FormData();
    form.set("text", text);
    form.set("os", SYSTEMS[process.platform]);
    form.set("language", req.body.language);
    if (replyTo) form.set("replyTo", replyTo);
    for (const [index, file] of req.files.entries()) {
      assertImageBuffer(file.buffer, file.mimetype);
      const jpeg = config.imageShrinker(file.buffer);
      assertRequest(jpeg, `Screenshot ${index + 1} cannot be read as an image`);
      form.append("images", new Blob([jpeg], { type: "image/jpeg" }), `screenshot-${index + 1}.jpg`);
    }

    let response;
    try {
      response = await fetchImpl(config.feedbackUrl, {
        method: "POST",
        body: form,
        headers: { "User-Agent": USER_AGENT, "X-Grideko-Version": config.appVersion },
      });
    } catch (error) {
      throw new HttpError(502, `Feedback service unreachable: ${error.message}`);
    }
    if (response.status === 429) throw new HttpError(429, "Too many reports, try again in a minute");
    if (!response.ok) throw new HttpError(502, `Feedback service answered ${response.status}`);
    res.status(201).json(await response.json());
  }));

  return router;
}
