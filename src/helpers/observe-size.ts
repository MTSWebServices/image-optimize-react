export type Listener = () => void;

const listeners = new Map<Element, Set<Listener>>();
let observer: ResizeObserver | undefined;
let pixelRatio = 1;

const onResize = (): void => {
    if (!observer || pixelRatio !== window.devicePixelRatio) {
        pixelRatio = window.devicePixelRatio;
        listeners.forEach((callbacks) => callbacks.forEach((notify) => notify()));
    }
};

const subscribe = (element: Element, notify: Listener): void => {
    let callbacks = listeners.get(element);
    if (!callbacks) {
        callbacks = new Set();
        listeners.set(element, callbacks);
        observer?.observe(element);
    }
    callbacks.add(notify);
};

export const observeSize = (image: HTMLImageElement, notify: Listener): Listener => {
    if (!listeners.size) {
        pixelRatio = window.devicePixelRatio;
        window.addEventListener("resize", onResize);
        if (typeof ResizeObserver !== "undefined") {
            observer = new ResizeObserver((entries) => {
                for (const { target } of entries) {
                    listeners.get(target)?.forEach((callback) => callback());
                }
            });
        }
    }
    const elements = image.parentElement ? [image, image.parentElement] : [image];
    elements.forEach((element) => subscribe(element, notify));
    return () => {
        for (const element of elements) {
            const callbacks = listeners.get(element);
            callbacks?.delete(notify);
            if (callbacks?.size === 0) {
                observer?.unobserve(element);
                listeners.delete(element);
            }
        }
        if (!listeners.size) {
            observer?.disconnect();
            observer = void 0;
            window.removeEventListener("resize", onResize);
        }
    };
};

export interface Measurement {
    width: number;
    fromParent: boolean;
}

export const measureWidth = (image: HTMLImageElement, usedParent: boolean): Measurement => {
    const rendered = image.getBoundingClientRect().width;
    // An unconstrained image grows to the intrinsic size of each response. Do not multiply that size by DPR again.
    const ratio = window.devicePixelRatio || 1;
    if (rendered >= 2 && (!usedParent || Math.abs(rendered - image.naturalWidth) >= 1 || image.hasAttribute("width"))) {
        return { width: rendered * ratio, fromParent: false };
    }
    for (let element = image.parentElement; element; element = element.parentElement) {
        const { width } = element.getBoundingClientRect();
        if (width >= 2) {
            return { width: width * ratio, fromParent: true };
        }
    }
    return { width: 0, fromParent: true };
};
