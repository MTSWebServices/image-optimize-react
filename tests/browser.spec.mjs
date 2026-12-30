import { expect, test } from "@playwright/test";
import { build } from "esbuild";

const origin = "https://site.test";
const original = `${origin}/blog/photo.jpg`;
const pixel = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=",
    "base64"
);

test.use({ deviceScaleFactor: 2 });

let bundle;
test.beforeAll(async () => {
    const result = await build({ entryPoints: ["tests/browser.jsx"], bundle: true, write: false });
    bundle = result.outputFiles[0].text;
});

async function mount(page, props = {}, failOptimizer = false) {
    const requests = [];
    await page.route("**/*", route => {
        const request = route.request();
        if (request.resourceType() === "document") {
            return route.fulfill({
                contentType: "text/html",
                body: `<!doctype html><main style="width:140px"></main>`
            });
        }
        if (request.resourceType() !== "image") {
            return route.abort();
        }
        const url = new URL(request.url());
        requests.push(url);
        if (failOptimizer && url.pathname === "/resize") {
            return route.fulfill({ status: 404 });
        }
        return route.fulfill({ contentType: "image/png", body: pixel });
    });
    await page.goto(`${origin}/blog/`);
    await page.addScriptTag({ content: bundle });
    await page.evaluate(options => window.mount(options), props);
    return { image: page.getByRole("img", { name: "Landscape" }), requests };
}

test("container resizing selects a new optimizer width at 2x DPR", async ({ page }) => {
    const { image, requests } = await mount(page);
    await expect(image).toHaveAttribute("data-loaded", /size=320\b/);
    expect(requests[0].pathname).toBe("/resize");
    expect(Object.fromEntries(requests[0].searchParams)).toEqual({
        src: original, format: "webp", quality: "82", size: "320"
    });
    await page.locator("main").evaluate(element => { element.style.width = "300px"; });
    await expect(image).toHaveAttribute("data-loaded", /size=640\b/);
    expect(requests.at(-1).searchParams.get("size")).toBe("640");
});

test("native srcset selection uses sizes rather than the fallback width", async ({ page }) => {
    const { image } = await mount(page, { sizes: "320px", width: 160 });
    await expect(image).toHaveAttribute("src", /size=160\b/);
    await expect(image).toHaveAttribute("srcset", /size=640 640w/);
    await expect(image).toHaveAttribute("data-loaded", /size=640\b/);
});

test("an HTTP error drops srcset and loads the original without forwarding the error", async ({ page }) => {
    const { image, requests } = await mount(page, { sizes: "160px" }, true);
    await expect(image).toHaveAttribute("data-loaded", original);
    await expect(image).not.toHaveAttribute("srcset");
    await expect(image).not.toHaveAttribute("data-error");
    // WebKit can try multiple candidates before the original loads.
    expect(requests[0].pathname).toBe("/resize");
    expect(requests.filter(url => url.href === original)).toHaveLength(1);
    expect(requests.at(-1).href).toBe(original);
});
