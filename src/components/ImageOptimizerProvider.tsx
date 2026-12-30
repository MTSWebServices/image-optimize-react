"use client";

import type { ImageFormat } from "../helpers/build-image-url.js";
import React from "react";

export interface ImageOptimizerConfig {
    origin?: string;
    endpoint?: string;
    controlPoints?: readonly number[];
    quality?: number;
    format?: ImageFormat | "auto";
    unoptimized?: boolean;
    fallback?: boolean;
    resizeStrategy?: "adaptive" | "grow-only" | "once";
}

export const OptimizerContext = React.createContext<ImageOptimizerConfig>({});
OptimizerContext.displayName = "ImageOptimizerContext";

export interface ImageOptimizerProviderProps {
    config: ImageOptimizerConfig;
    children?: React.ReactNode;
}

export const ImageOptimizerProvider = ({ config, children }: ImageOptimizerProviderProps): React.ReactElement => (
    // eslint-disable-next-line @eslint-react/no-context-provider -- React 17 and 18 require Context.Provider.
    <OptimizerContext.Provider value={config}>{children}</OptimizerContext.Provider>
);
