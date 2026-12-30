export const defaultControlPoints = [160, 320, 640, 1280, 1920];

export const normalizeControlPoints = (points: readonly number[]): readonly number[] => {
    if (points.every((point, index) => Number.isSafeInteger(point) && point > (points[index - 1] ?? 0)) && points.length) {
        return points;
    }
    const valid = points.filter((point) => Number.isSafeInteger(point) && point > 0);
    return valid.length ? [...new Set(valid)].sort((left, right) => left - right) : defaultControlPoints;
};

export const getOptimalSize = (width: number, points: readonly number[], offset = 0): number => {
    const index = points.findIndex((point) => width <= point);
    const last = points.length - 1;
    const shift = Number.isFinite(offset) ? Math.trunc(offset) : 0;
    return points[Math.max(0, Math.min(last, (index < 0 ? last : index) + shift))];
};
