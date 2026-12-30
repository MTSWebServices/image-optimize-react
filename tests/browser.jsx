import React from "react";
import { createRoot } from "react-dom/client";
import { Image, ImageOptimizerProvider } from "@mts-pjsc/image-optimize";

const root = createRoot(document.querySelector("main"));
const config = { endpoint: "/resize", format: "webp", quality: 82, controlPoints: [160, 320, 640] };

window.mount = (props) => root.render(
    <ImageOptimizerProvider config={config}>
        <Image
            src="photo.jpg"
            alt="Landscape"
            style={{ width: "100%" }}
            onLoad={({ currentTarget }) => {
                currentTarget.dataset.loaded = currentTarget.currentSrc;
            }}
            onError={({ currentTarget }) => {
                currentTarget.dataset.error = "true";
            }}
            {...props}
        />
    </ImageOptimizerProvider>
);
