/** The mapmaker's pen: every stroke wobbles, and always in the same way. */
export type Point = readonly [x: number, y: number];
export type Random = () => number;
export type Pen = CanvasRenderingContext2D;

export const INK = "#2b231d";
export const RED = "#a9301f";
export const LAND = "#f0e8d3";
export const SEA = "#cfd8cd";

/** The same seed draws the same map, whatever the size of the window. */
export const random = (seed: number): Random => {
    let state = seed;
    return () => {
        state = (state + 0x6d2b79f5) | 0;
        let t = Math.imul(state ^ (state >>> 15), 1 | state);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
};

export const mix = (a: Point, b: Point, t: number): Point => [
    a[0] + (b[0] - a[0]) * t,
    a[1] + (b[1] - a[1]) * t,
];

/** Breaks a line into a shore: each half of a segment moves off it a little. */
export const roughen = (
    points: readonly Point[],
    amount: number,
    next: Random,
    closed = true,
    finest = 5,
): Point[] => {
    const split = (a: Point, b: Point): Point[] => {
        const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
        if (Math.hypot(dx, dy) < finest) return [a];
        const off = (next() - 0.5) * amount;
        const middle = mix(a, b, 0.4 + next() * 0.2);
        const moved: Point = [middle[0] - dy * off, middle[1] + dx * off];
        return [...split(a, moved), ...split(moved, b)];
    };
    const ends = closed ? [...points.slice(1), points[0]] : points.slice(1);
    const line = ends.flatMap((end, i) => {
        const from = points[i];
        return from && end ? split(from, end) : [];
    });
    const last = points.at(-1);
    return closed || !last ? line : [...line, last];
};

export const trace = (points: readonly Point[], closed = true): Path2D => {
    const path = new Path2D();
    for (const [x, y] of points) path.lineTo(x, y);
    if (closed) path.closePath();
    return path;
};

/** A line whose weight changes along the way, as a nib does. */
export const stroke = (
    pen: Pen,
    points: readonly Point[],
    weight: number,
    next: Random,
) => {
    let pressure = 1;
    points.forEach((to, i) => {
        const from = points[i - 1];
        if (!from) return;
        pressure += (next() - 0.5) * 0.35;
        pressure = Math.min(1.45, Math.max(0.6, pressure));
        pen.lineWidth = weight * pressure;
        pen.beginPath();
        pen.moveTo(...from);
        pen.lineTo(...to);
        pen.stroke();
    });
};

export const inside = ([x, y]: Point, shape: readonly Point[]): boolean => {
    let within = false;
    shape.forEach(([ax, ay], i) => {
        const [bx, by] = shape.at(i - 1) ?? [ax, ay];
        if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax)
            within = !within;
    });
    return within;
};
