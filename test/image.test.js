import assert from "node:assert/strict";
import { afterEach, beforeEach, test } from "node:test";
import { JSDOM } from "jsdom";
import { act, createElement as h, createRef, StrictMode } from "react";
import { renderToString } from "react-dom/server";
import { Image, ImageOptimizerProvider } from "@mts-pjsc/image-optimize";

const dom = new JSDOM("<main></main>", { url: "https://site.test/blog/post/" });
const { document } = dom.window;
const container = document.querySelector("main");
const frames = new Map();
const observed = new Set();
let resize, intersect, root, width;
let nextFrame = 0;

Object.assign(globalThis, {
    window: dom.window, document, IS_REACT_ACT_ENVIRONMENT: true,
    requestAnimationFrame(callback) {
        frames.set(++nextFrame, callback);
        return nextFrame;
    },
    cancelAnimationFrame(id) { frames.delete(id); },
    ResizeObserver: class {
        constructor(callback) { resize = callback; }
        observe(element) { observed.add(element); }
        unobserve(element) { observed.delete(element); }
        disconnect() { observed.clear(); }
    },
    IntersectionObserver: class {
        constructor(callback) { intersect = callback; }
        observe() {}
        disconnect() { intersect = undefined; }
    }
});
const { createRoot, hydrateRoot } = await import("react-dom/client");
const img = () => container.querySelector("img");
const params = () => new URL(img().src).searchParams;
const image = (props) => h(Image, { src: "photo.jpg", alt: "Example", format: "webp", ...props });
const render = async (props) => {
    root ??= createRoot(container);
    await act(() => root.render(image(props)));
};
const flush = async () => {
    await act(() => {
        const callbacks = [...frames.values()];
        frames.clear();
        callbacks.forEach((callback) => callback());
    });
};
const event = async (type) => {
    await act(() => { img().dispatchEvent(new window.Event(type)); });
};

beforeEach(() => {
    width = 250;
    window.devicePixelRatio = 1;
    container.getBoundingClientRect = () => ({ width });
});

afterEach(async () => {
    await act(() => root?.unmount());
    root = undefined;
    assert.equal(frames.size, 0);
    assert.equal(observed.size, 0);
    assert.equal(intersect, undefined);
});

test("uses the document base, updates quality and offset, and forwards ref and load", async () => {
    const refs = [];
    let loads = 0;
    const props = { quality: 70, setRef: (el) => refs.push(el), onLoad: () => loads++ };
    await render(props);
    assert.equal(img().hasAttribute("src"), false);
    await event("load");
    assert.equal(loads, 0);
    await flush();
    assert.equal(params().get("src"), "https://site.test/blog/post/photo.jpg");
    assert.equal(params().get("size"), "320");
    assert.equal(params().get("quality"), "70");
    await render({ ...props, quality: 95, offset: 1 });
    assert.equal(params().get("quality"), "95");
    assert.equal(params().get("size"), "640");
    await event("load");
    assert.equal(loads, 1);
    assert.deepEqual(refs, [img()]);
    await render({ unoptimized: true });
    assert.equal(refs.at(-1), null);
    assert.equal(img().getAttribute("src"), "photo.jpg");
});

test("forwarded refs and setRef expose the same DOM node and are cleared", async () => {
    const ref = createRef();
    const elements = [];
    const setRef = element => elements.push(element);
    await render({ ref, setRef });
    const element = img();
    assert.equal(ref.current, element);
    await flush();
    const callbacks = [];
    await render({ ref: node => { callbacks.push(node); }, setRef });
    assert.equal(ref.current, null);
    assert.equal(img(), element);
    await act(() => root.render(null));
    assert.deepEqual(elements, [element, null]);
    assert.deepEqual(callbacks, [element, null]);
});

test("props override scoped configuration and mutable Image defaults", async () => {
    const { imgOrigin, controlPoints } = Image;
    try {
        Image.imgOrigin = "https://static.test";
        Image.controlPoints = [300, 600];
        await render({ width: 250 });
        assert.equal(params().get("src"), "https://static.test/photo.jpg");
        assert.equal(params().get("size"), "300");
        const config = { origin: "https://provider.test", controlPoints: [400] };
        await act(() => root.render(h(ImageOptimizerProvider, { config }, image({ width: 250, controlPoints: [500] }))));
        assert.equal(params().get("src"), "https://provider.test/photo.jpg");
        assert.equal(params().get("size"), "500");
    } finally {
        Image.imgOrigin = imgOrigin;
        Image.controlPoints = controlPoints;
    }
});

test("coalesces resize events and reacts to a DPR change without changing the container", async () => {
    await render();
    await flush();
    width = 400;
    resize([{ target: img() }, { target: container }]);
    assert.equal(frames.size, 1);
    await flush();
    assert.equal(params().get("size"), "640");
    window.devicePixelRatio = 2;
    window.dispatchEvent(new window.Event("resize"));
    await flush();
    assert.equal(params().get("size"), "1280");
    width = 120;
    resize([{ target: img() }]);
    await flush();
    assert.equal(params().get("size"), "320");
});

test("without ResizeObserver a hidden image is measured on window resize using its CSS width", async () => {
    const observer = globalThis.ResizeObserver;
    delete globalThis.ResizeObserver;
    try {
        width = 0;
        await render();
        await flush();
        assert.equal(img().hasAttribute("src"), false);
        width = 900;
        img().getBoundingClientRect = () => ({ width: 200 });
        window.dispatchEvent(new window.Event("resize"));
        await flush();
        assert.equal(params().get("size"), "320");
    } finally {
        globalThis.ResizeObserver = observer;
    }
});

test("siblings share their parent observer until the last image unmounts", async () => {
    root = createRoot(container);
    const first = image({ key: "first" });
    const second = image({ key: "second", src: "second.jpg" });
    await act(() => root.render([first, second]));
    await flush();
    assert.equal(observed.size, 3);
    await act(() => root.render([second]));
    assert.deepEqual(observed, new Set([container, img()]));
    width = 500;
    resize([{ target: container }]);
    await flush();
    assert.equal(params().get("size"), "640");
});

test("intrinsic image dimensions do not trigger repeated DPR upscaling", async () => {
    window.devicePixelRatio = 2;
    await render();
    await flush();
    assert.equal(params().get("size"), "640");
    Object.defineProperty(img(), "naturalWidth", { value: 640 });
    img().getBoundingClientRect = () => ({ width: 639.91 });
    resize([{ target: img() }]);
    await flush();
    assert.equal(params().get("size"), "640");
    width = 450;
    resize([{ target: container }]);
    await flush();
    assert.equal(params().get("size"), "1280");
});

test("grow-only and once respect source changes and cancel obsolete frames", async () => {
    await render({ resizeStrategy: "grow-only" });
    await flush();
    width = 100;
    resize([{ target: img() }]);
    await flush();
    assert.equal(params().get("size"), "320");
    await render({ src: "b.jpg" });
    await render({ src: "c.jpg", resizeStrategy: "once" });
    assert.equal(frames.size, 1);
    await flush();
    width = 900;
    resize([{ target: img() }]);
    await flush();
    assert.equal(params().get("size"), "160");
    assert.ok(params().get("src").endsWith("/c.jpg"));
});

test("a failed optimized request falls back once, with an opt-out", async () => {
    let errors = 0;
    const onError = () => errors++;
    await render({ onError, sizes: "100vw" });
    assert.ok(img().srcset.includes("640w"));
    await event("error");
    assert.equal(img().src, "https://site.test/blog/post/photo.jpg");
    assert.equal(img().srcset, "");
    assert.equal(errors, 0);
    await event("error");
    assert.equal(errors, 1);
    await render({ onError, src: "other.jpg", fallback: false });
    await flush();
    await event("error");
    assert.equal(errors, 2);
    assert.equal(params().get("format"), "webp");
});

test("caller-provided srcSet and special sources stay native", async () => {
    await render({ srcSet: "small.jpg 320w, big.jpg 900w", sizes: "50vw" });
    assert.equal(img().srcset, "small.jpg 320w, big.jpg 900w");
    assert.equal(img().getAttribute("src"), "photo.jpg");
    await render({ src: "logo.svg" });
    assert.equal(img().getAttribute("src"), "logo.svg");
    assert.equal(frames.size, 0);
});

test("lazy measurement waits for visibility and cleans up on unmount", async () => {
    await render({ loading: "lazy" });
    assert.equal(frames.size, 0);
    await act(() => intersect([{ isIntersecting: true }]));
    assert.equal(frames.size, 1);
});

test("lazy SSR omits a pending src and hydrates before measuring the first request", async () => {
    const tree = image({ loading: "lazy", width: 250, height: 125 });
    container.innerHTML = renderToString(tree);
    const element = img();
    assert.equal(element.hasAttribute("src"), false);
    assert.equal(element.getAttribute("aria-label"), "Example");
    assert.equal(element.height, 125);
    const errors = [];
    await act(() => { root = hydrateRoot(container, tree, { onRecoverableError: e => errors.push(e) }); });
    assert.deepEqual(errors, []);
    assert.equal(img(), element);
    assert.equal(element.hasAttribute("src"), false);
    window.devicePixelRatio = 2;
    await act(() => intersect([{ isIntersecting: true }]));
    await flush();
    assert.equal(params().get("size"), "640");
    assert.equal(element.alt, "Example");
    assert.equal(element.hasAttribute("aria-label"), false);
});

test("lazy SSR defaults to server negotiation when the URL is known", () => {
    container.innerHTML = renderToString(h(Image, {
        src: "photo.jpg", alt: "Example", loading: "lazy", width: 250, origin: "https://cdn.test"
    }));
    assert.equal(params().get("format"), "auto");
    assert.equal(params().get("size"), "320");
    assert.equal(params().get("src"), "https://cdn.test/photo.jpg");
    assert.equal(img().alt, "Example");
    container.replaceChildren();
});

test("an invalid lazy root margin does not block the image", async () => {
    const observer = globalThis.IntersectionObserver;
    globalThis.IntersectionObserver = class {
        constructor() { throw new SyntaxError("Invalid root margin"); }
    };
    try {
        await render({ loading: "lazy", rootMargin: "invalid" });
        await flush();
        await flush();
        assert.equal(params().get("size"), "320");
    } finally {
        globalThis.IntersectionObserver = observer;
    }
});

test("responsive SSR is stable under hydration with scoped configuration", async () => {
    const config = { origin: "https://cdn.test", endpoint: "/resize", quality: 77, controlPoints: [200, 400] };
    const tree = h(ImageOptimizerProvider, { config }, image({ sizes: "50vw", width: 200, format: "auto", loading: "lazy" }));
    container.innerHTML = renderToString(tree);
    const initial = img().srcset;
    assert.ok(initial.includes("200w") && initial.includes("400w"));
    assert.equal(initial.match(/format=auto/g).length, 2);
    assert.equal(new URL(img().src).pathname, "/resize");
    assert.equal(params().get("src"), "https://cdn.test/photo.jpg");
    assert.equal(params().get("quality"), "77");
    const errors = [];
    await act(() => { root = hydrateRoot(container, tree, { onRecoverableError: (error) => errors.push(error) }); });
    assert.deepEqual(errors, []);
    assert.equal(img().srcset, initial);
    assert.equal(intersect, undefined);
    assert.equal(observed.size, 0);
});

test("StrictMode: auto never probes browser codecs and follows source and format changes", async () => {
    let probes = 0;
    globalThis.Image = class {
        constructor() { probes++; }
    };
    try {
        root = createRoot(container);
        await act(() => root.render(h(StrictMode, null, image({ format: "auto" }))));
        await flush();
        assert.equal(params().get("format"), "auto");
        assert.equal(probes, 0);
        await act(() => root.render(h(StrictMode, null, image({ src: "next.jpg", format: "jpeg" }))));
        await flush();
        assert.equal(params().get("format"), "jpeg");
        assert.ok(params().get("src").endsWith("/next.jpg"));
    } finally {
        delete globalThis.Image;
    }
});
