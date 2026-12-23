// Record one microphone clip. The microphone is released on both stop and discard.

import { SECURE_CONTEXT_ERROR } from "../webrtc/session";

const AUDIO_BITS_PER_SECOND = 32_000;

export interface Recording {
  // Resolves with the audio after `stop()`; never settles after `discard()`.
  clip: Promise<Blob>;
  stop: () => void;
  discard: () => void;
}

export async function startRecording(): Promise<Recording> {
  if (!navigator.mediaDevices?.getUserMedia) throw new Error(SECURE_CONTEXT_ERROR);
  const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  const release = () => {
    for (const track of stream.getTracks()) track.stop();
  };
  try {
    const recorder = new MediaRecorder(stream, { audioBitsPerSecond: AUDIO_BITS_PER_SECOND });
    const chunks: Blob[] = [];
    recorder.ondataavailable = (event) => chunks.push(event.data);
    const clip = new Promise<Blob>((resolve) => {
      recorder.onstop = () => {
        release();
        resolve(new Blob(chunks, { type: recorder.mimeType }));
      };
    });
    recorder.start();
    return {
      clip,
      stop: () => {
        if (recorder.state !== "inactive") recorder.stop();
      },
      discard: () => {
        recorder.onstop = null;
        release();
      },
    };
  } catch (err) {
    release();
    throw err;
  }
}
