import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { createRoot } from "react-dom/client";
import { FeedbackButton, MAX_FEEDBACK_S } from "../app/components/FeedbackButton";

const sendFeedback = vi.hoisted(() => vi.fn());
vi.mock("../app/lib/api/feedback", () => ({ sendFeedback }));

function button(name: string): HTMLButtonElement | undefined {
  return [...document.querySelectorAll("button")].find(
    (b) => b.textContent === name || b.ariaLabel === name,
  );
}

async function click(name: string) {
  await vi.waitFor(() => expect(button(name)).toBeDefined());
  button(name)?.click();
}

const seeText = (text: string) =>
  vi.waitFor(() => expect(document.body.textContent).toContain(text), { timeout: 3000 });

describe("FeedbackButton", () => {
  let container: HTMLDivElement;
  let root: ReturnType<typeof createRoot>;
  let audio: AudioContext;
  let stream: MediaStream;

  beforeEach(() => {
    // A real stream (a tone), so the browser's own MediaRecorder runs.
    audio = new AudioContext();
    const destination = audio.createMediaStreamDestination();
    const tone = audio.createOscillator();
    tone.connect(destination);
    tone.start();
    stream = destination.stream;
    vi.spyOn(navigator.mediaDevices, "getUserMedia").mockImplementation(async () => stream);
    sendFeedback.mockReset().mockResolvedValue(undefined);
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(async () => {
    root.unmount();
    container.remove();
    vi.restoreAllMocks();
    await audio.close();
  });

  const micReleased = () => stream.getTracks().every((t) => t.readyState === "ended");

  test("records, shows guidance, and sends the audio", async () => {
    root.render(<FeedbackButton disabled={false} />);
    await click("Record feedback");
    await seeText("please say your feedback now");
    await seeText("s left");
    await click("Send");
    await seeText("Thank you");

    const recording: Blob = sendFeedback.mock.calls[0][0];
    expect(recording.type).toMatch(/^audio\/webm/);
    expect(recording.size).toBeGreaterThan(0);
    expect(micReleased()).toBe(true);
  });

  test("cancel discards the recording and releases the microphone", async () => {
    root.render(<FeedbackButton disabled={false} />);
    await click("Record feedback");
    await seeText("please say your feedback now");
    await click("Cancel");
    await vi.waitFor(() => expect(button("Record feedback")).toBeDefined());
    await new Promise((resolve) => setTimeout(resolve, 200));
    expect(micReleased()).toBe(true);
    expect(sendFeedback).not.toHaveBeenCalled();
  });

  test("stops and sends by itself at the time limit", async () => {
    root.render(<FeedbackButton disabled={false} />);
    await click("Record feedback");
    await seeText("please say your feedback now");
    const now = Date.now();
    vi.spyOn(Date, "now").mockReturnValue(now + MAX_FEEDBACK_S * 1000);
    await seeText("Thank you");
    expect(sendFeedback).toHaveBeenCalledOnce();
    expect(micReleased()).toBe(true);
  });

  test("shows why it failed: microphone refused, then send failed", async () => {
    vi.mocked(navigator.mediaDevices.getUserMedia).mockRejectedValueOnce(
      new DOMException("denied", "NotAllowedError"),
    );
    sendFeedback.mockRejectedValueOnce(new Error("Feedback was not saved (500)."));
    root.render(<FeedbackButton disabled={false} />);
    await click("Record feedback");
    await seeText("Microphone access was refused");
    await click("Close");
    await click("Record feedback");
    await click("Send");
    await seeText("Feedback was not saved (500).");
  });

  test("is disabled during a call", async () => {
    root.render(<FeedbackButton disabled />);
    await vi.waitFor(() => expect(button("Record feedback")?.disabled).toBe(true));
  });
});
