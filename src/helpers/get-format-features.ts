
import { checkAvifFeature } from "./check-avif-feature.js";
import { checkWebpFeature } from "./check-webp-feature.js";


export type FormatType = "avif" | "webp" | null;

let detection: Promise<FormatType> | undefined;

const checkFormats = async (): Promise<FormatType> => {
    if (await checkAvifFeature()) {
        return "avif";
    }
    return await checkWebpFeature() ? "webp" : null;
};

export const getFormatFeatures = async (): Promise<FormatType> => {
    if (typeof Image === "undefined") {
        return null;
    }
    detection ??= checkFormats().catch(() => null);
    return detection;
};
