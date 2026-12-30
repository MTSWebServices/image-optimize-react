import assert from "node:assert/strict";
import test from "node:test";
import { checkAvifFeature, checkWebpFeature, getOptimizedImageUrl } from "@mts-pjsc/image-optimize";
import { getOptimalSize, normalizeControlPoints } from "../dist/helpers/get-optimal-size.js";
import { getFormatFeatures } from "../dist/helpers/get-format-features.js";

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

test("failed or zero-size image probes report unsupported formats", async () => {
    globalThis.Image = class {
        width = 1;
        height = 0;
        set src(value) {
            if (value.startsWith("data:image/webp")) {
                this.onerror();
            } else {
                this.onload();
            }
        }
    };
    try {
        assert.equal(await checkWebpFeature(), false);
        assert.equal(await checkAvifFeature(), false);
    } finally {
        delete globalThis.Image;
    }
});

test("format detection is shared between concurrent and later callers", async () => {
    assert.equal(await getFormatFeatures(), null);
    let probes = 0;
    globalThis.Image = class {
        width = 2;
        height = 2;
        set src(value) {
            probes++;
            if (value.startsWith("data:image/avif")) this.onerror();
            else this.onload();
        }
    };
    try {
        assert.deepEqual(await Promise.all([getFormatFeatures(), getFormatFeatures()]), ["webp", "webp"]);
        assert.equal(await getFormatFeatures(), "webp");
        assert.equal(probes, 2);
    } finally {
        delete globalThis.Image;
    }
});
