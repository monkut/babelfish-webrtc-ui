import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import React from "react";
import { createRoot } from "react-dom/client";
import { Babelfish } from "../app/components/Babelfish";

// Poll for an element instead of relying on render timing.
const waitForElement = async (selector: string, timeout = 3000): Promise<Element | null> => {
  const startTime = Date.now();
  while (Date.now() - startTime < timeout) {
    const element = document.querySelector(selector);
    if (element) return element;
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  return null;
};

describe("Babelfish component", () => {
  let container: HTMLDivElement;
  let root: ReturnType<typeof createRoot>;

  // The component fetches GET /scenarios on mount — serve a fixed list.
  const serveScenarios = (...slugs: string[]) =>
    vi.stubGlobal(
      "fetch",
      vi.fn(
        async () =>
          new Response(
            JSON.stringify({
              scenarios: slugs.map((slug) => ({ slug, name: slug, version: "1" })),
            }),
            { status: 200, headers: { "Content-Type": "application/json" } },
          ),
      ),
    );

  beforeEach(() => {
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    root.unmount();
    container.remove();
    vi.unstubAllGlobals();
  });

  test("with several scenarios, Connect waits for a choice", async () => {
    serveScenarios("demo", "other");
    root.render(<Babelfish />);

    const heading = await waitForElement("h1");
    expect(heading?.textContent).toBe("Babelfish");

    // The fetched scenario appears in the picker.
    const option = await waitForElement("option[value='demo']");
    expect(option?.textContent).toContain("demo");

    // Connect stays disabled until a scenario is chosen.
    const button = document.querySelector("button");
    expect(button?.textContent).toBe("Connect");
    expect(button?.disabled).toBe(true);
  });

  test("a single scenario is selected, so Connect works at once", async () => {
    serveScenarios("demo");
    root.render(<Babelfish />);
    await waitForElement("option[value='demo']");
    await vi.waitFor(() => expect(document.querySelector("select")?.value).toBe("demo"));
    expect(document.querySelector("button")?.disabled).toBe(false);
  });
});
