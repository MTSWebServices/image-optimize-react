import assert from "node:assert/strict";
import test from "node:test";
import { checkAvifFeature, checkWebpFeature, getOptimizedImageUrl } from "@mts-pjsc/image-optimize";
import { getOptimalSize, normalizeControlPoints } from "../dist/helpers/get-optimal-size.js";

test("breakpoints are sorted, deduplicated and bounded", () => {
    const points = normalizeControlPoints([640, 320, 320, 160, -1, NaN, 1.5]);
    assert.deepEqual(points, [160, 320, 640]);
    assert.equal(getOptimalSize(160, points), 160);
    assert.equal(getOptimalSize(161, points, 0.5), 320);
    assert.equal(getOptimalSize(200, points, NaN), 320);
    assert.equal(getOptimalSize(200, points, -10), 160);
    assert.equal(getOptimalSize(10000, points, 1), 640);
    assert.equal(getOptimalSize(400, normalizeControlPoints([])), 640);
});

test("URL builder works without a browser and preserves signed source queries", () => {
    const options = {
        src: "./photo.JPG?key=a%2Bb&size=40#preview",
        origin: "https://cdn.example/blog/",
        endpoint: "https://images.example/resize?version=1",
        width: 321,
        quality: 105
    };
    const url = new URL(getOptimizedImageUrl(options));
    assert.equal(url.origin + url.pathname, "https://images.example/resize");
    assert.deepEqual(Object.fromEntries(url.searchParams), {
        version: "1", src: "https://cdn.example/blog/photo.JPG?key=a%2Bb&size=40", format: "jpeg", size: "321", quality: "100"
    });
    assert.equal(new URL(getOptimizedImageUrl({ ...options, quality: 0 })).searchParams.get("quality"), "1");
    assert.ok(!new URL(getOptimizedImageUrl({ ...options, quality: NaN })).searchParams.has("quality"));
});

test("invalid sizes, special sources and unsupported original formats bypass the optimizer", () => {
    for (const src of ["data:image/png;base64,abc", "blob:abc", "/logo.svg?v=2", "clip.GIF", "https://a.test/id", "http://["]) {
        assert.equal(getOptimizedImageUrl({ src, width: 640 }), src);
    }
    const src = "https://a.test/photo.png";
    assert.equal(getOptimizedImageUrl({ src, width: NaN }), src);
    const result = getOptimizedImageUrl({ src, width: 100 });
    assert.equal(getOptimizedImageUrl({ src: result, origin: "https://a.test", width: 200 }), `https://a.test${result}`);
});

test("standalone codec probes require a successful decode and nonzero dimensions", async () => {
    let failed = false;
    let height = 1;
    globalThis.Image = class {
        width = 1;
        height = height;
        set src(value) {
            if (failed) this.onerror();
            else this.onload();
        }
    };
    try {
        for (const probe of [checkAvifFeature, checkWebpFeature]) {
            failed = false;
            height = 1;
            assert.equal(await probe(), true);
            height = 0;
            assert.equal(await probe(), false);
            failed = true;
            assert.equal(await probe(), false);
        }
    } finally {
        delete globalThis.Image;
    }
});

test("the URL helper supports server negotiation without changing its original default", () => {
    const options = { src: "https://cdn.test/photo.jpg", width: 640 };
    const params = opts => new URL(getOptimizedImageUrl(opts), "https://site.test").searchParams;
    assert.equal(params(options).get("format"), "jpeg");
    assert.equal(params({ ...options, format: "auto", src: "https://cdn.test/asset" }).get("format"), "auto");
});
