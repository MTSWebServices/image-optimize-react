import React from "react";
import { createRoot } from "react-dom/client";
import { Image, ImageOptimizerProvider } from "@mts-pjsc/image-optimize";

const root = createRoot(document.querySelector("main"));
const config = { endpoint: "/resize", format: "webp", quality: 82, controlPoints: [160, 320, 640] };

window.useSourceUrl = value => { Image.isUseSourceUrl = value; };
window.mount = (props) => root.render(props === null ? null :
    <ImageOptimizerProvider config={config}>
        <Image
            src="photo.jpg"
            alt="Landscape"
            style={{ width: "100%" }}
            onLoad={({ currentTarget }) => {
                currentTarget.dataset.loaded = currentTarget.currentSrc;
                currentTarget.dataset.loads = String(Number(currentTarget.dataset.loads ?? 0) + 1);
            }}
            onError={({ currentTarget }) => {
                currentTarget.dataset.error = "true";
            }}
            {...props}
        />
    </ImageOptimizerProvider>
);
