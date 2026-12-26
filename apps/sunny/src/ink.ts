/** The tools of an early cartoon: round shapes, one thick line, solid blacks. */
export type Point = readonly [x: number, y: number];
export type Random = () => number;
export type Pen = CanvasRenderingContext2D;

export const INK = "#0b0b0b";
export const PAPER = "#fff";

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

/** Rounds the corners of a closed shape (Chaikin). */
export const smooth = (points: readonly Point[], times = 3): Point[] => {
    let shape = [...points];
    for (let i = 0; i < times; i++)
        shape = shape.flatMap(([ax, ay], n): Point[] => {
            const [bx, by] = shape[(n + 1) % shape.length] ?? [ax, ay];
            return [
                [ax * 0.75 + bx * 0.25, ay * 0.75 + by * 0.25],
                [ax * 0.25 + bx * 0.75, ay * 0.25 + by * 0.75],
            ];
        });
    return shape;
};

export const trace = (points: readonly Point[], closed = true): Path2D => {
    const path = new Path2D();
    for (const [x, y] of points) path.lineTo(x, y);
    if (closed) path.closePath();
    return path;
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

/**
 * Screentone: black dots on a grid turned by 45°, larger where `shade` (0 to
 * 1) is darker.
 */
export const screentone = (
    pen: Pen,
    [w, h]: Point,
    pitch: number,
    shade: (x: number, y: number) => number,
) => {
    const dots = new Path2D();
    const row = pitch / 2;
    for (let j = 0; j * row < h; j++)
        for (let i = 0; i * pitch < w; i++) {
            const [x, y] = [i * pitch + (j % 2) * row, j * row];
            // The area of a dot, not its radius, makes the shade.
            const radius = pitch * Math.sqrt(shade(x, y) / (2 * Math.PI));
            if (radius < 0.35) continue;
            dots.moveTo(x + radius, y);
            dots.arc(x, y, radius, 0, Math.PI * 2);
        }
    pen.fillStyle = INK;
    pen.fill(dots);
};

/** A strip along a line, with its width at each point. */
export const ribbon = (
    line: readonly Point[],
    width: (i: number) => number,
): Point[] => {
    const side = (way: number) =>
        line.map(([x, y], i): Point => {
            const [ax, ay] = line[i - 1] ?? [x, y];
            const [bx, by] = line[i + 1] ?? [x, y];
            const long = Math.hypot(bx - ax, by - ay) / (way * width(i) * 0.5);
            return [x - (by - ay) / long, y + (bx - ax) / long];
        });
    return smooth([...side(1), ...side(-1).reverse()]);
};
