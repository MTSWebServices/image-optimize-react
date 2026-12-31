export const checkWebpFeature = async (): Promise<boolean> => new Promise<boolean>((resolve) => {
    const img = new Image();
    img.onload = (): void => {
        const result = (img.width > 0) && (img.height > 0);
        resolve(result);
    };
    img.onerror = (): void => {
        resolve(false);
    };
    img.src = "data:image/webp;base64,UklGRhoAAABXRUJQVlA4TA0AAAAvAAAAEAcQERGIiP4HAA==";
});
