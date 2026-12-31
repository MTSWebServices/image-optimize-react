# @mts-pjsc/image-optimize

[![npm version](https://img.shields.io/npm/v/@mts-pjsc/image-optimize.svg?style=flat)](https://www.npmjs.com/package/@mts-pjsc/image-optimize)
[![License: Apache-2.0](https://img.shields.io/badge/license-Apache--2.0-blue.svg)](LICENSE)
[![Contributor Covenant](https://img.shields.io/badge/Contributor%20Covenant-2.1-4baaaa.svg)](CODE_OF_CONDUCT.md)

A React component for automatic image optimization. Works in conjunction with the [Image Optimizer](https://github.com/MobileTeleSystems/image-optimize) microservice.

## Overview

This library provides a drop-in replacement for the standard `<img>` element that automatically optimizes images based on the user's device, screen size, and browser capabilities. The component communicates with a backend optimization service to deliver the most efficient image format and size.

## Features

- **Responsive resizing** — automatically selects optimal image dimensions based on container size and device pixel ratio
- **Modern format support** — converts images to WebP or AVIF when supported by the browser
- **Quality control** — configurable compression quality for fine-tuned optimization
- **Adaptive sizing**: a shared `ResizeObserver` tracks layout changes, with a window resize fallback
- **Native responsive images**: generate `srcSet` from control points or supply your own
- **Lazy loading**: native `loading="lazy"` and deferred container measurements near the viewport
- **Next.js compatible** — includes "use client" directive for React Server Components support
- **Zero configuration** — works out of the box with sensible defaults

## Prerequisites

The [Image Optimizer](https://github.com/MobileTeleSystems/image-optimize) microservice must be accessible at `/optimizer/optimize` or a custom `endpoint`. Configure the server's allowed sources and sizes to match your application.

Upgrade the service to support `format=auto` before upgrading the component. Forward `Accept` through your CDN and honor `Vary: Accept` when caching images. For older services, configure an explicit format such as `webp` or `original` on `ImageOptimizerProvider`.

## Installation

```bash
npm install @mts-pjsc/image-optimize
```

## Requirements

- React 17.0.0 or higher.

`Image` is now a function component. A React `ref` points to the underlying `HTMLImageElement`, not a class instance. Use `ref.current.currentSrc` to read the selected URL. The `setRef` callback and static configuration properties remain available.

## Basic Usage

Replace standard `<img>` elements with the `Image` component:

```tsx
import { Image } from "@mts-pjsc/image-optimize";

function App() {
    return (
        <Image
            src="/images/hero-banner.png"
            alt="Hero banner"
        />
    );
}
```

## API Reference

### Image Component

The `Image` component accepts all standard `<img>` attributes plus the following:

| Prop | Type | Default | Description |
|------|------|---------|-------------|
| `src` | `string` | — | Required. Image source URL |
| `alt` | `string` | — | Required. Alternative text for accessibility |
| `offset` | `number` | `0` | Adjust the selected size breakpoint (-1 for smaller, +1 for larger) |
| `quality` | `number` | — | Rounded and clamped to 1-100. Non-finite values use the server default |
| `setRef` | `(elem: HTMLImageElement \| null) => void` | — | Callback to receive the underlying img element reference |
| `format` | `string` | `auto` | `auto` lets the service select a format from the browser's `Accept` header. Explicit choices: `avif`, `webp`, `jpeg`, `png`, `original` |
| `origin` | `string` | `document.baseURI` | Absolute base URL for resolving relative source paths |
| `endpoint` | `string` | `/optimizer/optimize` | Absolute URL or root-relative path to the optimizer |
| `controlPoints` | `readonly number[]` | `[160, 320, 640, 1280, 1920]` | Positive integer widths. Invalid entries and duplicates are ignored |
| `mode` | `string` | `container` | `responsive` generates width candidates for the browser. Providing `sizes` implies `responsive` unless explicitly overridden |
| `resizeStrategy` | `string` | `adaptive` | In container mode: `adaptive`, `grow-only` or `once` per source |
| `rootMargin` | `string` | `300px` | IntersectionObserver margin for lazy measurement |
| `unoptimized` | `boolean` | `false` | Render the supplied URL directly |
| `fallback` | `boolean` | `true` | Retry the original URL once if an optimized request fails. Set to `false` if clients must not request the original directly |

`onLoad` receives the actual image load event. With fallback enabled, `onError` fires only if the original also fails. A caller-supplied `srcSet` takes precedence and is passed through with `src` unchanged. The component also passes through data URLs, blob URLs, GIFs and SVGs. `original` resizes supported formats without converting them; it bypasses the optimizer if the filename does not identify a supported format.

### Responsive Images and SSR

```tsx
<Image
    src="/hero.jpg"
    origin="https://cdn.example.com"
    format="auto"
    width={1280}
    height={720}
    sizes="(max-width: 768px) 100vw, 50vw"
    fetchPriority="high"
    alt="Mountain view"
/>
```

For optimized HTML before hydration, use an absolute source or explicit `origin` and either a positive `width` or responsive mode. This also works with `auto`. In responsive mode the browser selects a candidate; `width` and `offset` only affect the fallback `src`, not the width descriptors. While a URL is pending the component omits `src`. Reserve space with `width` and `height` or a CSS `aspect-ratio` to avoid layout shifts.

### Scoped Configuration

```tsx
import { Image, ImageOptimizerProvider } from "@mts-pjsc/image-optimize";

<ImageOptimizerProvider config={{ origin: "https://cdn.example.com", quality: 80, fallback: false }}>
    <Image src="/item.jpg" alt="Product" loading="lazy" resizeStrategy="grow-only" />
</ImageOptimizerProvider>
```

Props override the nearest provider, which overrides static defaults. Prefer a provider for SSR or multiple applications sharing the same page.

### Static Configuration

Configure global behavior through static properties:

```tsx
import { Image } from "@mts-pjsc/image-optimize";

// Skip optimization and use original URLs (useful for local development)
Image.isUseSourceUrl = process.env.NODE_ENV !== "production";

// Override image origin for CORS or microfrontend scenarios
Image.imgOrigin = "https://cdn.example.com";

// Custom breakpoints for responsive sizing (default: [160, 320, 640, 1280, 1920])
Image.controlPoints = [320, 640, 1024, 1440, 2560];

// Enable diagnostic logging in development
Image.isShowDiagnostic = true;
```

## Examples

### With Quality Control

```tsx
<Image
    src="/images/photo.jpg"
    alt="High quality photo"
    quality={85}
/>
```

### With Size Offset

```tsx
// Request a larger size than calculated (useful for hero images)
<Image
    src="/images/banner.png"
    alt="Banner"
    offset={1}
/>
```

### With Ref Callback

Use a regular React ref or the `setRef` callback:

```tsx
function Preview() {
    const ref = React.useRef<HTMLImageElement>(null);
    return <Image ref={ref} src="/images/chart.png" alt="Chart" />;
}
```

```tsx
<Image
    src="/images/chart.png"
    alt="Chart"
    setRef={(elem) => {
        if (elem) {
                console.log("Image element mounted", elem);
        }
    }}
/>
```

### Development Configuration

```tsx
// In your app initialization
import { Image } from "@mts-pjsc/image-optimize";

if (process.env.NODE_ENV !== "production") {
    Image.isUseSourceUrl = true;
    Image.isShowDiagnostic = true;
}
```

## How It Works

1. In container mode, measure the rendered width and multiply by the device pixel ratio.
2. Select the next control point and apply the integer part of `offset` within bounds.
3. Pass `format=auto` to the service without running client-side codec checks, or request the configured output format.
4. Build the optimizer URL and let React update the image attributes.
5. Coalesce layout changes in a single animation frame per image. `grow-only` ignores smaller measurements and `once` keeps the first nonzero measurement.

## Helper Functions

Build an optimizer URL for a background image or preload without mounting React:

```ts
import { getOptimizedImageUrl } from "@mts-pjsc/image-optimize";

const url = getOptimizedImageUrl({
    src: "/background.jpg",
    origin: "https://cdn.example.com",
    width: 1280,
    quality: 85,
    format: "webp"
});
```

The synchronous helper uses the exact requested integer width and defaults to `original`. Pass `format: "auto"` to request server negotiation. Outside the browser, pass `origin` for relative sources. If no valid request can be built, the helper returns the original URL.

The standalone browser probes remain available for other uses. `Image` does not call them:

```tsx
import { checkWebpFeature, checkAvifFeature } from "@mts-pjsc/image-optimize";

const supportsWebP = await checkWebpFeature();
const supportsAvif = await checkAvifFeature();
```

## License

Apache-2.0

## Contributing

Run `npm run check` to lint, typecheck, build and test the library with coverage and public API type checks.
Then run `npm run test:browser` for Chromium, Firefox and WebKit. See [CONTRIBUTING.md](./CONTRIBUTING.md)
for setup and coverage requirements.

## Related Projects

- [Image Optimizer](https://github.com/MobileTeleSystems/image-optimize) — Backend microservice for image optimization
