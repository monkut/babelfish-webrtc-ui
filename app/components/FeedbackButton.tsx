import { useEffect, useRef, useState } from "react";
import { sendFeedback } from "../lib/api/feedback";
import { startRecording, type Recording } from "../lib/audio/recorder";

export const MAX_FEEDBACK_S = 60;

type Phase = "idle" | "starting" | "recording" | "sending" | "sent" | "error";

function errorMessage(err: unknown): string {
  if (err instanceof DOMException && err.name === "NotAllowedError") {
    return "Microphone access was refused. Allow it in the browser to leave feedback.";
  }
  return err instanceof Error ? err.message : "Feedback failed. Please try again.";
}

function MicrophoneIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className="w-5 h-5" aria-hidden="true">
      <path d="M12 15a3 3 0 0 0 3-3V6a3 3 0 1 0-6 0v6a3 3 0 0 0 3 3Zm5-3a5 5 0 0 1-10 0H5a7 7 0 0 0 6 6.92V22h2v-3.08A7 7 0 0 0 19 12h-2Z" />
    </svg>
  );
}

// Seconds left while `isRunning`; calls `onEnd` when none are left.
function useCountdown(isRunning: boolean, onEnd: () => void): number {
  const [secondsLeft, setSecondsLeft] = useState(MAX_FEEDBACK_S);
  const onEndRef = useRef(onEnd);
  onEndRef.current = onEnd;

  useEffect(() => {
    if (!isRunning) return;
    setSecondsLeft(MAX_FEEDBACK_S);
    const deadline = Date.now() + MAX_FEEDBACK_S * 1000;
    const timer = setInterval(() => {
      const left = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
      setSecondsLeft(left);
      if (left === 0) onEndRef.current();
    }, 250);
    return () => clearInterval(timer);
  }, [isRunning]);

  return secondsLeft;
}

function useFeedbackRecorder() {
  const [phase, setPhase] = useState<Phase>("idle");
  const [error, setError] = useState("");
  const recordingRef = useRef<Recording | null>(null);
  // Bumped by every start and cancel, so work left over from an earlier attempt is ignored.
  const attemptRef = useRef(0);

  const discard = () => {
    attemptRef.current += 1;
    recordingRef.current?.discard();
    recordingRef.current = null;
  };

  const cancel = () => {
    discard();
    setPhase("idle");
  };

  const start = async () => {
    attemptRef.current += 1;
    const attempt = attemptRef.current;
    const isCurrent = () => attempt === attemptRef.current;
    setPhase("starting");
    try {
      const recording = await startRecording();
      if (!isCurrent()) return recording.discard();
      recordingRef.current = recording;
      setPhase("recording");
      const clip = await recording.clip;
      setPhase("sending");
      await sendFeedback(clip);
      if (isCurrent()) setPhase("sent");
    } catch (err) {
      if (!isCurrent()) return;
      setError(errorMessage(err));
      setPhase("error");
    }
  };

  const send = () => recordingRef.current?.stop();
  const secondsLeft = useCountdown(phase === "recording", send);

  useEffect(() => discard, []);

  return { phase, secondsLeft, error, start, send, cancel };
}

export function FeedbackButton({ disabled }: { disabled: boolean }) {
  const { phase, secondsLeft, error, start, send, cancel } = useFeedbackRecorder();

  if (phase === "idle") {
    return (
      <button
        type="button"
        onClick={start}
        disabled={disabled}
        aria-label="Record feedback"
        title={disabled ? "Disconnect first to leave feedback" : "Record feedback"}
        className="group fixed bottom-4 right-4 w-24 h-9 flex items-center justify-center rounded-full bg-gray-800 border border-gray-700 text-gray-200 text-sm shadow-lg enabled:hover:bg-green-700 enabled:focus-visible:bg-green-700 disabled:opacity-50 disabled:cursor-not-allowed"
      >
        <span className="group-enabled:group-hover:hidden group-enabled:group-focus-visible:hidden">
          Feedback
        </span>
        <span className="hidden group-enabled:group-hover:block group-enabled:group-focus-visible:block">
          <MicrophoneIcon />
        </span>
      </button>
    );
  }

  return (
    <section
      aria-label="Feedback"
      className="fixed bottom-4 right-4 w-72 max-w-[calc(100vw-2rem)] rounded-lg bg-gray-900 border border-gray-700 p-4 flex flex-col gap-3 text-sm text-gray-200 shadow-xl"
    >
      <div role="status">
        {phase === "starting" && "Allow the microphone to start recording…"}
        {phase === "recording" &&
          `Recording — please say your feedback now. What worked, and what should change? It is sent automatically after ${MAX_FEEDBACK_S} seconds.`}
        {phase === "sending" && "Sending…"}
        {phase === "sent" && "Thank you — your feedback was sent."}
        {phase === "error" && <span className="text-red-300">{error}</span>}
      </div>
      {phase === "recording" && (
        <div className="flex items-center gap-2 text-gray-400">
          <span className="w-3 h-3 rounded-full bg-red-500 animate-pulse" />
          {secondsLeft} s left
        </div>
      )}
      <div className="flex justify-end gap-2">
        {phase !== "sending" && (
          <button
            type="button"
            onClick={cancel}
            className="px-3 py-1 rounded-lg bg-gray-800 hover:bg-gray-700"
          >
            {phase === "sent" || phase === "error" ? "Close" : "Cancel"}
          </button>
        )}
        {phase === "recording" && (
          <button
            type="button"
            onClick={send}
            className="px-3 py-1 rounded-lg bg-green-600 hover:bg-green-700 text-white"
          >
            Send
          </button>
        )}
      </div>
    </section>
  );
}
