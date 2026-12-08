import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import FeedbackModal, { MAX_SCREENSHOTS } from "./FeedbackModal.jsx";
import { api } from "../api/client.js";

const png = (name = "shot.png") => new File([new Uint8Array([0x89, 0x50, 0x4e, 0x47])], name, { type: "image/png" });

function paste(files) {
  const event = new Event("paste", { bubbles: true, cancelable: true });
  event.clipboardData = { items: files.map((file) => ({ type: file.type, getAsFile: () => file })) };
  window.dispatchEvent(event);
}

describe("FeedbackModal", () => {
  beforeEach(() => {
    URL.createObjectURL = vi.fn((file) => `blob:${file.name}-${Math.random()}`);
    URL.revokeObjectURL = vi.fn();
  });
  afterEach(() => vi.restoreAllMocks());

  it("sends the text, the reply address and the screenshots picked or pasted", async () => {
    const send = vi.spyOn(api, "sendFeedback").mockResolvedValue({ id: "abc" });
    render(<FeedbackModal onClose={() => {}} />);
    const submit = screen.getByRole("button", { name: "Invia segnalazione" });
    expect(submit.disabled).toBe(true);

    fireEvent.change(screen.getByLabelText("Cosa è successo?"), { target: { value: "La tasca non si apre" } });
    fireEvent.change(screen.getByLabelText(/La tua email/), { target: { value: "me@example.com" } });
    fireEvent.change(screen.getByTestId("feedback-input"), { target: { files: [png("a.png")] } });
    paste([png("b.png"), new File(["x"], "note.txt", { type: "text/plain" })]);
    await screen.findByAltText("Screenshot 2");

    fireEvent.click(screen.getByRole("button", { name: "Togli lo screenshot 1" }));
    fireEvent.click(submit);

    await screen.findByText(/Segnalazione inviata/);
    expect(send).toHaveBeenCalledWith({ text: "La tasca non si apre", replyTo: "me@example.com", language: "it", images: [expect.objectContaining({ name: "b.png" })] });
  });

  it(`stops at ${MAX_SCREENSHOTS} screenshots and says so`, async () => {
    render(<FeedbackModal onClose={() => {}} />);
    paste(Array.from({ length: MAX_SCREENSHOTS + 2 }, (_, i) => png(`${i}.png`)));
    await screen.findByText(`Puoi allegare al massimo ${MAX_SCREENSHOTS} screenshot.`);
    expect(screen.getAllByRole("img")).toHaveLength(MAX_SCREENSHOTS);
    expect(screen.getByRole("button", { name: /Aggiungi/ }).disabled).toBe(true);
  });

  it("shows why sending failed and keeps what was written", async () => {
    vi.spyOn(api, "sendFeedback").mockRejectedValue(new Error("Feedback service unreachable"));
    render(<FeedbackModal onClose={() => {}} />);
    fireEvent.change(screen.getByLabelText("Cosa è successo?"), { target: { value: "Bug" } });
    fireEvent.click(screen.getByRole("button", { name: "Invia segnalazione" }));
    expect((await screen.findByRole("alert")).textContent).toBe("Invio non riuscito: Feedback service unreachable");
    await waitFor(() => expect(screen.getByLabelText("Cosa è successo?").value).toBe("Bug"));
  });
});
