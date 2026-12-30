"use client";

import { type FormatType, getFormatFeatures } from "../helpers/get-format-features.js";
import { type ImageOptimizerConfig, OptimizerContext } from "./ImageOptimizerProvider.js";
import { type Measurement, measureWidth, observeSize } from "../helpers/observe-size.js";
import { createImageSource, skipOptimization } from "../helpers/build-image-url.js";
import { defaultControlPoints, getOptimalSize, normalizeControlPoints } from "../helpers/get-optimal-size.js";
import React from "react";

export interface IImageOptions extends React.ImgHTMLAttributes<HTMLImageElement>, ImageOptimizerConfig {
    src: string;
    alt: string;
    offset?: number;
    mode?: "container" | "responsive";
    rootMargin?: string;
    setRef?: (elem: HTMLImageElement | null) => void;
}

interface Request {
    src?: string;
    srcSet?: string;
    fallback?: string;
}

// Without a source, browsers can report the width of the alt text instead of the CSS image box.
const placeholder = "data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7";

const useVisibility = (image: HTMLImageElement | null, lazy: boolean, rootMargin = "300px"): boolean => {
    const [visible, setVisible] = React.useState(false);
    const wait = lazy && !visible && typeof IntersectionObserver !== "undefined";
    React.useEffect(() => {
        if (!image || !wait) {
            return void 0;
        }
        let observer: IntersectionObserver;
        try {
            observer = new IntersectionObserver((entries) => {
                if (entries.some((entry) => entry.isIntersecting)) {
                    setVisible(true);
                }
            }, { rootMargin });
            observer.observe(image);
        } catch {
            // Invalid root margins must not prevent the image from loading.
            const frame = requestAnimationFrame(() => {
                setVisible(true);
            });
            return (): void => cancelAnimationFrame(frame);
        }
        return (): void => observer.disconnect();
    }, [image, wait, rootMargin]);
    return !wait;
};

const useFormat = (detect: boolean): FormatType | undefined => {
    const [detected, setDetected] = React.useState<FormatType>();
    React.useEffect(() => {
        if (!detect || detected !== void 0) {
            return void 0;
        }
        let active = true;
        void getFormatFeatures().then((format) => {
            if (active) {
                setDetected(format);
            }
        });
        return (): void => {
            active = false;
        };
    }, [detect, detected]);
    return detected;
};

const useImageWidth = (
    image: HTMLImageElement | null,
    { src, resizeStrategy: strategy }: IImageOptions,
    diagnostic: boolean
): number | undefined => {
    const [measured, setMeasured] = React.useState<{ src: string; width: number }>();
    React.useEffect(() => {
        if (!image) {
            return void 0;
        }
        let previous: Measurement | undefined;
        let frame: number | undefined;
        const measure = (): void => {
            frame = void 0;
            const next = measureWidth(image, previous?.fromParent ?? false);
            if (next.width <= 0 || (previous && (previous.width === next.width || strategy === "once" ||
                (strategy === "grow-only" && next.width < previous.width)))) {
                return;
            }
            previous = next;
            if (diagnostic) {
                // eslint-disable-next-line no-console
                console.log("Image optimization: measured width", next.width);
            }
            setMeasured({ src, width: next.width });
        };
        const schedule = (): void => {
            frame ??= requestAnimationFrame(measure);
        };
        const stop = observeSize(image, schedule);
        schedule();
        return (): void => {
            stop();
            if (frame !== void 0) {
                cancelAnimationFrame(frame);
            }
        };
    }, [image, src, strategy, diagnostic]);
    return measured?.src === src ? measured.width : void 0;
};

interface RequestOptions extends ImageOptimizerConfig {
    src: string;
    pixels: number;
    responsive: boolean;
    offset?: number;
}

const getRequest = (options: RequestOptions): Request => {
    const {
        src,
        origin,
        format,
        pixels,
        responsive,
        offset,
        fallback = true,
        controlPoints = defaultControlPoints
    } = options;
    if (format === "auto" || (origin === void 0 && !(/^https?:\/\//iu).test(src)) || (!responsive && !(pixels > 0))) {
        return {};
    }
    const { original, url } = createImageSource({ ...options, format });
    if (!url) {
        return { src: original };
    }
    const points = normalizeControlPoints(controlPoints);
    return {
        src: url(getOptimalSize(pixels, points, offset)),
        srcSet: responsive ? points.map((point) => `${url(point)} ${String(point)}w`).join(", ") : void 0,
        fallback: fallback ? original : void 0
    };
};

interface ImageDefaults {
    isShowDiagnostic: boolean;
    imgOrigin?: string;
    controlPoints: number[];
    isUseSourceUrl: boolean;
}

const resolveOptions = (props: IImageOptions, config: ImageOptimizerConfig, defaults: ImageDefaults): {
    attributes: React.ImgHTMLAttributes<HTMLImageElement>;
    options: IImageOptions;
} => {
    const {
        src,
        srcSet,
        setRef,
        mode,
        rootMargin,
        offset,
        origin = config.origin ?? defaults.imgOrigin,
        endpoint = config.endpoint,
        quality = config.quality,
        controlPoints = config.controlPoints ?? defaults.controlPoints,
        format = config.format ?? "auto",
        resizeStrategy = config.resizeStrategy,
        fallback = config.fallback ?? true,
        unoptimized = config.unoptimized ?? defaults.isUseSourceUrl,
        ...attributes
    } = props;
    return {
        attributes,
        options: {
            src,
            srcSet,
            setRef,
            mode,
            rootMargin,
            offset,
            origin,
            endpoint,
            quality,
            controlPoints,
            format,
            resizeStrategy,
            fallback,
            unoptimized,
            ...attributes
        }
    };
};

const useRequest = (image: HTMLImageElement | null, options: IImageOptions, diagnostic: boolean): Request => {
    const { src, srcSet, mode, format, rootMargin, unoptimized, sizes, loading, origin } = options;
    const direct = unoptimized === true || Boolean(srcSet) || skipOptimization(src);
    const responsive = mode === "responsive" || (mode === void 0 && Boolean(sizes));
    const visible = useVisibility(image, !direct && loading === "lazy", rootMargin);
    const detected = useFormat(!direct && visible && format === "auto");
    const width = useImageWidth(!direct && !responsive && visible ? image : null, options, diagnostic);
    if (direct) {
        return { src, srcSet };
    }
    return getRequest({
        ...options,
        origin: origin ?? image?.baseURI,
        responsive,
        pixels: responsive ? Number(options.width) : width ?? Number(options.width),
        format: format === "auto" && detected !== void 0 ? detected ?? "original" : format
    });
};

const useImageRef = (ref: React.ForwardedRef<HTMLImageElement>, setRef: IImageOptions["setRef"]):
    [HTMLImageElement | null, React.RefCallback<HTMLImageElement>] => {
    const [image, setImage] = React.useState<HTMLImageElement | null>(null);
    const elementRef = React.useRef<HTMLImageElement | null>(null);
    React.useImperativeHandle<HTMLImageElement | null, HTMLImageElement | null>(ref, () => elementRef.current, []);
    const attach = React.useCallback((node: HTMLImageElement | null): void => {
        elementRef.current = node;
        setRef?.(node);
        setImage(node);
    }, [setRef]);
    return [image, attach];
};

const defaults: ImageDefaults = {
    isShowDiagnostic: false,
    controlPoints: [...defaultControlPoints],
    isUseSourceUrl: false
};

// React 17/18 require forwardRef. The display name is set below.
// eslint-disable-next-line @eslint-react/no-forward-ref, @eslint-react/no-missing-component-display-name
export const Image = Object.assign(React.forwardRef<HTMLImageElement, IImageOptions>((
    props,
    ref
): React.ReactElement => {
    // eslint-disable-next-line @eslint-react/no-use-context -- React 17 and 18 do not expose use().
    const config = React.useContext(OptimizerContext);
    const { attributes, options } = resolveOptions(props, config, Image);
    const [image, attach] = useImageRef(ref, props.setRef);
    const request = useRequest(image, options, Image.isShowDiagnostic);
    const [failure, setFailure] = React.useState<string>();
    if (failure !== void 0 && failure !== request.fallback) {
        setFailure(void 0);
    }

    return (
        <img
            {...attributes}
            alt={attributes.alt}
            onError={(event): void => {
                if (request.fallback !== void 0 && failure === void 0) {
                    setFailure(request.fallback);
                } else if (request.src !== void 0) {
                    attributes.onError?.(event);
                }
            }}
            onLoad={request.src === void 0 ? void 0 : attributes.onLoad}
            ref={attach}
            src={failure ?? request.src ?? placeholder}
            srcSet={failure === void 0 ? request.srcSet : void 0}
        />
    );
}), defaults);
Image.displayName = "Image";
