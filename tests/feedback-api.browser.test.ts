import { afterEach, expect, test, vi } from "vitest";
import { sendFeedback } from "../app/lib/api/feedback";

vi.mock("../app/lib/api/auth", () => ({ getAccessToken: async () => "jwt" }));
vi.mock("../app/lib/api/config", () => ({
  apiUrl: (path: string) => `http://backend.test${path}`,
}));

afterEach(() => {
  vi.unstubAllGlobals();
});

test("sendFeedback posts base64 audio with the bearer token, and rejects on an error status", async () => {
  const fetchMock = vi.fn(
    async (_url: string, _init: RequestInit) => new Response("{}", { status: 201 }),
  );
  vi.stubGlobal("fetch", fetchMock);
  const recording = new Blob(["hello"], { type: "audio/webm;codecs=opus" });

  await sendFeedback(recording);
  const [url, init] = fetchMock.mock.calls[0];
  expect(url).toBe("http://backend.test/feedback");
  expect((init.headers as Record<string, string>).Authorization).toBe("Bearer jwt");
  expect(JSON.parse(init.body as string)).toEqual({
    audio: btoa("hello"),
    content_type: "audio/webm",
  });

  fetchMock.mockResolvedValueOnce(new Response("{}", { status: 429 }));
  await expect(sendFeedback(recording)).rejects.toThrow("Feedback was not saved (429)");
});
