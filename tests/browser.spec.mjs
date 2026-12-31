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

async function mount(page, props = {}, { failOptimizer, offscreen, direct = false } = {}) {
    const requests = [];
    await page.route("**/*", route => {
        const request = route.request();
        if (request.resourceType() === "document") {
            return route.fulfill({
                contentType: "text/html",
                body: `<!doctype html><main style="width:140px;padding-top:${offscreen ? 10000 : 0}px"></main><footer>Next</footer>`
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
    await page.evaluate(async ({ direct, offscreen }) => {
        window.useSourceUrl(direct);
        if (offscreen) {
            // Simulate a previous slide: Chromium can reuse its already decoded placeholder.
            window.previous = new Image();
            window.previous.src = "data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7";
            await window.previous.decode();
        }
    }, { direct, offscreen });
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
    const { image, requests } = await mount(page, { sizes: "160px" }, { failOptimizer: true });
    await expect(image).toHaveAttribute("data-loaded", original);
    await expect(image).not.toHaveAttribute("srcset");
    await expect(image).not.toHaveAttribute("data-error");
    // WebKit can try multiple candidates before the original loads.
    expect(requests[0].pathname).toBe("/resize");
    expect(requests.filter(url => url.href === original)).toHaveLength(1);
    expect(requests.at(-1).href).toBe(original);
});

async function expectDeferred(page, requests) {
    // Let layout, intersection notifications and any resulting image requests run before scrolling.
    await page.evaluate(async () => {
        for (let frame = 0; frame < 5; frame++) await new Promise(requestAnimationFrame);
    });
    expect(requests.map(url => url.href)).toEqual([]);
}

for (const direct of [true, false]) {
    test.describe(direct ? "original" : "optimized", () => {
        for (const loading of ["lazy", "eager", undefined]) {
            test(`${loading ?? "default"} loads once ${loading === "lazy" ? "in view" : "offscreen"}`, async ({ page }) => {
                const { image, requests } = await mount(page, { loading, format: "auto" }, {
                    direct, offscreen: loading !== "lazy"
                });
                await expect(image).toHaveAttribute("data-loaded", direct ? original : /size=320\b/);
                await expect(image).toHaveAttribute("data-loads", "1");
                expect(requests).toHaveLength(1);
                expect(requests[0].pathname).toBe(direct ? "/blog/photo.jpg" : "/resize");
                expect(requests[0].searchParams.get("format")).toBe(direct ? null : "auto");
            });
        }

        test("lazy defers remounted and updated slides across resize until scroll", async ({ page }) => {
            const props = { loading: "lazy", height: 90, format: "auto" };
            const { image, requests } = await mount(page, props, { direct, offscreen: true });
            await expect(image).toHaveAttribute("loading", "lazy");
            const box = await image.boundingBox();
            expect(box.width).toBeCloseTo(140);
            expect(box.height).toBeCloseTo(90);
            expect(box.y).toBeGreaterThanOrEqual(10000);
            await expectDeferred(page, requests);
            await page.evaluate(() => window.mount(null));
            await expect(image).toHaveCount(0);
            // Start the optimizer early so only native loading can defer the request.
            const slide = { ...props, src: "slide.jpg", rootMargin: "15000px" };
            await page.evaluate(options => window.mount(options), slide);
            await expect(image).toHaveAttribute("src", /slide\.jpg/);
            await expectDeferred(page, requests);
            await page.evaluate(options => window.mount(options), { ...slide, src: "last.jpg" });
            await expect(image).toHaveAttribute("src", /last\.jpg/);
            await page.setViewportSize({ width: 900, height: 600 });
            await page.locator("main").evaluate(el => { el.style.width = "300px"; });
            if (!direct) await expect(image).toHaveAttribute("src", /size=640\b/);
            await expectDeferred(page, requests);
            const footer = page.locator("footer");
            const position = await footer.evaluate(el => el.offsetTop);
            await image.scrollIntoViewIfNeeded();
            await expect(image).toHaveAttribute("data-loaded", /last\.jpg/);
            await expect(image).toHaveAttribute("alt", "Landscape");
            const loaded = await image.boundingBox();
            expect(loaded.width).toBeCloseTo(300);
            expect(loaded.height).toBeCloseTo(90);
            expect(await footer.evaluate(el => el.offsetTop)).toBe(position);
            await expect(image).toHaveAttribute("data-loads", "1");
            expect(requests).toHaveLength(1);
            expect(requests[0].pathname).toBe(direct ? "/blog/last.jpg" : "/resize");
            if (!direct) expect(requests[0].searchParams.get("size")).toBe("640");
        });
    });
}

for (const props of [{ sizes: "140px" }, { width: 140, height: 90 }]) {
    test(`lazy with ${props.sizes ? "sizes" : "width"} and a relative URL waits for scroll`, async ({ page }) => {
        const { image, requests } = await mount(page, { loading: "lazy", format: "auto", ...props }, { offscreen: true });
        await expect(image).toHaveAttribute("loading", "lazy");
        await expectDeferred(page, requests);
        await image.scrollIntoViewIfNeeded();
        await expect(image).toHaveAttribute("data-loaded", /size=320\b/);
        expect(requests).toHaveLength(1);
        expect(requests[0].searchParams.get("src")).toBe(original);
        expect(requests[0].searchParams.get("format")).toBe("auto");
    });
}
