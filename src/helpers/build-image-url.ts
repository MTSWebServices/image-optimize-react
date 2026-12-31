export type ImageFormat = "auto" | "avif" | "webp" | "jpeg" | "png" | "original";

export interface ImageUrlOptions {
    src: string;
    width: number;
    origin?: string;
    endpoint?: string;
    quality?: number;
    format?: ImageFormat;
}

export interface ImageSource {
    original: string;
    url?: (width: number) => string;
}

const defaultEndpoint = "/optimizer/optimize";
const relativeBase = "https://optimizer.invalid";

export const skipOptimization = (src: string): boolean => !src.trim() ||
    (/^(?:data|blob):|^[^?#]*\.(?:gif|svgz?)(?:[?#]|$)/iu).test(src.trim());

const getOutput = (source: URL, format: ImageFormat): string | undefined => {
    if (format === "auto") {
        return "auto";
    }
    const extension = (/\.\w+$/u).exec(source.pathname)?.[0].slice(1).toLowerCase();
    const output = format === "original" ? extension : format;
    if (output === "jpg") {
        return "jpeg";
    }
    return output !== void 0 && ["avif", "webp", "jpeg", "png"].includes(output) ? output : void 0;
};

const buildSource = (
    source: URL,
    target: URL,
    { format, quality }: { format: ImageFormat; quality?: number }
): ImageSource => {
    const original = source.href;
    const output = getOutput(source, format);
    if (output === void 0 || !(/^https?:$/u).test(source.protocol) || !(/^https?:$/u).test(target.protocol) ||
        (source.pathname === target.pathname && source.searchParams.has("src"))) {
        return { original };
    }
    source.hash = "";
    target.searchParams.set("src", source.href);
    target.searchParams.set("format", output);
    if (typeof quality === "number" && Number.isFinite(quality)) {
        target.searchParams.set("quality", String(Math.max(1, Math.min(100, Math.round(quality)))));
    }
    return {
        original,
        url: (width): string => {
            target.searchParams.set("size", String(width));
            return target.origin === relativeBase ? target.pathname + target.search : target.href;
        }
    };
};

export const createImageSource = ({
    src,
    origin,
    endpoint = defaultEndpoint,
    quality,
    format = "original"
}: Omit<ImageUrlOptions, "width">): ImageSource => {
    if (skipOptimization(src)) {
        return { original: src };
    }

    try {
        const source = new URL(src, origin);
        const relative = endpoint.startsWith("/") && !endpoint.startsWith("//");
        const target = new URL(endpoint, relative ? relativeBase : void 0);
        return buildSource(source, target, { format, quality });
    } catch {
        return { original: src };
    }
};

export const getOptimizedImageUrl = (options: ImageUrlOptions): string => {
    const { width, origin = typeof document === "undefined" ? void 0 : document.baseURI } = options;
    const source = createImageSource({ ...options, origin });
    return Number.isSafeInteger(width) && width > 0 ? source.url?.(width) ?? source.original : source.original;
};
