import { createRef, type ReactElement } from "react";
import {
    Image,
    ImageOptimizerProvider,
    checkAvifFeature,
    checkWebpFeature,
    getOptimizedImageUrl,
    type IImageOptions,
    type ImageFormat,
    type ImageOptimizerConfig,
    type ImageOptimizerProviderProps,
    type ImageUrlOptions
} from "@mts-pjsc/image-optimize";

declare function expectType<T>(value: T): void;

const config: ImageOptimizerConfig = {
    origin: "https://cdn.example.com",
    controlPoints: [320, 640] as const,
    format: "auto",
    resizeStrategy: "grow-only"
};
const props: IImageOptions = {
    src: "/photo.jpg",
    alt: "Photo",
    loading: "lazy",
    mode: "responsive",
    sizes: "50vw",
    setRef: element => element?.decode(),
    onLoad: event => event.currentTarget.naturalWidth
};
const ref = createRef<HTMLImageElement>();
const provider: ImageOptimizerProviderProps = { config, children: <Image {...props} ref={ref} /> };
expectType<ReactElement>(<ImageOptimizerProvider {...provider} />);

Image.imgOrigin = config.origin;
Image.controlPoints = [320, 640];
Image.isUseSourceUrl = false;
Image.isShowDiagnostic = true;

const format: ImageFormat = "webp";
const options: ImageUrlOptions = { src: props.src, width: 640, format };
expectType<string>(getOptimizedImageUrl(options));
expectType<Promise<boolean>>(checkAvifFeature());
expectType<Promise<boolean>>(checkWebpFeature());

// @ts-expect-error Both src and alt are required, unlike native img attributes.
<Image src="/photo.jpg" />;
// @ts-expect-error Missing src.
<Image alt="Photo" />;
// @ts-expect-error The forwarded ref targets the image, not its parent.
<Image {...props} ref={createRef<HTMLDivElement>()} />;
// @ts-expect-error setRef must handle null on unmount.
<Image {...props} setRef={(element: HTMLImageElement) => element.decode()} />;
// @ts-expect-error Unknown resize strategies are not supported.
<ImageOptimizerProvider config={{ resizeStrategy: "always" }} />;
// @ts-expect-error Automatic format detection is not available in the synchronous URL helper.
getOptimizedImageUrl({ ...options, format: "auto" });
// @ts-expect-error A URL request requires an explicit width.
getOptimizedImageUrl({ src: props.src });
