import { afterAll, describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { JSDOM } from "jsdom";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const read = (path) => readFileSync(resolve(root, path));
const source = read("public/vendor/purify.min.js");
const dom = new JSDOM("", { runScripts: "outside-only" });
dom.window.eval(source.toString("utf8"));
const purify = dom.window.DOMPurify;

afterAll(() => dom.window.close());

describe("vendored DOMPurify", () => {
  it("matches the installed package and recorded version", () => {
    const installed = JSON.parse(read("node_modules/dompurify/package.json"));
    const versions = JSON.parse(read("public/vendor/VERSIONS.json"));

    expect(source.equals(read("node_modules/dompurify/dist/purify.min.js"))).toBe(true);
    expect(versions.dompurify).toBe(installed.version);
    expect(purify.version).toBe(installed.version);
  });

  it.each([
    ["HTML content", { USE_PROFILES: { html: true } }],
    ["search highlighting", { USE_PROFILES: { html: true }, ADD_TAGS: ["mark"] }],
  ])("sanitizes %s while preserving safe formatting", (_name, options) => {
    const unsafe = `<p onclick="alert(1)"><strong>Pack</strong> a <mark>tent</mark></p>
      <script>alert(1)</script><img src="gear.png" onerror="alert(1)">
      <a id="unsafe" href="javascript:alert(1)">Unsafe link</a>
      <a id="safe" href="https://example.com/gear">Gear list</a>`;
    const result = dom.window.document.createElement("template");
    result.innerHTML = purify.sanitize(unsafe, options);
    const content = result.content;

    expect(content.querySelector("script")).toBeNull();
    for (const element of content.querySelectorAll("*")) {
      expect(element.getAttributeNames().some((name) => /^on/i.test(name))).toBe(false);
    }
    expect(content.querySelector("#unsafe").hasAttribute("href")).toBe(false);
    expect(content.querySelector("#safe").getAttribute("href")).toBe(
      "https://example.com/gear"
    );
    expect(content.querySelector("strong").textContent).toBe("Pack");
    expect(content.querySelector("mark").textContent).toBe("tent");
    expect(content.querySelector("img").getAttribute("src")).toBe("gear.png");
  });
});
