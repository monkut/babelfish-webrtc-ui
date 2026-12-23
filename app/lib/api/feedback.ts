// Spoken feedback: one short recording per `POST /feedback` (JWT-gated, backend #292).

import { getAccessToken } from "./auth";
import { apiUrl } from "./config";

function toBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    // A data URL is "data:<type>;base64,<payload>".
    reader.onload = () => resolve((reader.result as string).split(",").pop() ?? "");
    reader.onerror = () => reject(new Error("Could not read the recording."));
    reader.readAsDataURL(blob);
  });
}

export async function sendFeedback(recording: Blob): Promise<void> {
  const token = await getAccessToken();
  const res = await fetch(apiUrl("/feedback"), {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: JSON.stringify({
      audio: await toBase64(recording),
      // "audio/webm;codecs=opus" -> "audio/webm"
      content_type: recording.type.split(";")[0],
    }),
  });
  if (!res.ok) throw new Error(`Feedback was not saved (${res.status}). Please try again.`);
}
