/** What stands on the land. Each is drawn from its foot, `size` px wide. */
import {
    INK,
    LAND,
    RED,
    mix,
    roughen,
    stroke,
    trace,
    type Pen,
    type Point,
    type Random,
} from "./ink";

export type Drawing = (pen: Pen, at: Point, size: number, next: Random) => void;

export const mountain: Drawing = (pen, [x, y], size, next) => {
    const height = size * (0.72 + next() * 0.3);
    const peak: Point = [x + (next() - 0.5) * size * 0.14, y - height];
    const left: Point = [x - size * 0.52, y];
    const right: Point = [x + size * 0.52, y + size * 0.03];
    const finest = Math.max(4, size * 0.09);
    // Slopes sag a little between the peak and the foot.
    const sag = (foot: Point): Point => {
        const middle = mix(peak, foot, 0.5);
        return [middle[0], middle[1] + height * 0.07];
    };
    const west = roughen([left, sag(left), peak], 0.2, next, false, finest);
    const east = roughen([peak, sag(right), right], 0.2, next, false, finest);
    pen.fillStyle = LAND;
    pen.fill(trace([...west, ...east]));

    // The ridge comes down from the peak; the east side is in the shade.
    const foot: Point = [x + size * 0.07, y - height * 0.3];
    const ridge = roughen([peak, foot], 0.4, next, false, finest);
    const lines = Math.max(5, Math.round(size / 6));
    for (let i = 1; i < lines; i++) {
        const t = i / lines;
        const from = east[Math.round(t * (east.length - 1))] ?? right;
        const inward =
            size * (0.1 + 0.1 * Math.sin(t * Math.PI) + next() * 0.05);
        stroke(
            pen,
            [from, [from[0] - inward, from[1] + inward * 0.75]],
            size * 0.004 + 0.45,
            next,
        );
    }
    stroke(pen, ridge, size * 0.006 + 0.5, next);
    stroke(pen, west, size * 0.008 + 0.6, next);
    stroke(pen, east, size * 0.013 + 0.8, next);
};

export const hill: Drawing = (pen, [x, y], size, next) => {
    const arc = Array.from({ length: 13 }, (_, i): Point => {
        const turn = Math.PI * (1 - i / 12);
        return [
            x + Math.cos(turn) * size * 0.5,
            y - Math.sin(turn) * size * 0.34,
        ];
    });
    pen.fillStyle = LAND;
    pen.fill(trace(arc));
    stroke(pen, arc, 0.9, next);
    for (let i = 8; i < 12; i++) {
        const from = arc[i];
        if (!from) continue;
        stroke(
            pen,
            [from, [from[0] - size * 0.05, from[1] + size * 0.13]],
            0.6,
            next,
        );
    }
};

export const tree: Drawing = (pen, [x, y], size, next) => {
    // A crown of small leafy bumps.
    const bumps = 7;
    const crown = Array.from({ length: bumps * 6 + 1 }, (_, i): Point => {
        const turn = (i / (bumps * 6)) * Math.PI * 2 + Math.PI / 2;
        const bump = Math.abs(Math.sin((i / 6) * Math.PI));
        const radius = size * (0.34 + 0.08 * bump);
        return [
            x + Math.cos(turn) * radius,
            y - size * 0.72 + Math.sin(turn) * radius * 1.08,
        ];
    });
    stroke(
        pen,
        [
            [x, y],
            [x, y - size * 0.4],
        ],
        1.2,
        next,
    );
    pen.fillStyle = LAND;
    pen.fill(trace(crown));
    stroke(pen, crown, 0.8, next);
    for (let i = 0; i < 3; i++) {
        const px = x + size * (0.08 + i * 0.09);
        stroke(
            pen,
            [
                [px, y - size * (0.85 - i * 0.05)],
                [px - size * 0.04, y - size * (0.42 + i * 0.05)],
            ],
            0.6,
            next,
        );
    }
};

/** LinLin's landmark: a cake as high as a mountain. */
export const cake: Drawing = (pen, [x, y], size, next) => {
    const tier = (foot: number, half: number, height: number) => {
        const flat = half * 0.2;
        const top = foot - height;
        pen.fillStyle = LAND;
        pen.beginPath();
        pen.ellipse(x, foot, half, flat, 0, 0, Math.PI);
        pen.lineTo(x - half, top);
        pen.ellipse(x, top, half, flat, 0, Math.PI, Math.PI * 2);
        pen.lineTo(x + half, foot);
        pen.fill();
        pen.lineWidth = size * 0.009 + 0.4;
        pen.stroke();

        // The shade turns around the east side.
        const lines = Math.round(half / 2.6);
        for (let i = 0; i < lines; i++) {
            const turn = (i / lines) * Math.PI * 0.42;
            const px = x + Math.cos(turn) * half;
            const bend = Math.sin(turn) * flat;
            stroke(
                pen,
                [
                    [px, foot + bend - 1],
                    [
                        px,
                        top +
                            bend +
                            height *
                                (0.92 -
                                    0.55 * (1 - i / lines) ** 0.6 -
                                    0.3 +
                                    next() * 0.14),
                    ],
                ],
                0.65,
                next,
            );
        }
        // Icing runs down from the top.
        const drops = 9;
        pen.beginPath();
        pen.moveTo(x - half, top);
        for (let i = 0; i < drops; i++) {
            const [a, b] = [i, i + 1].map((n) => Math.PI * (1 - n / drops)) as [
                number,
                number,
            ];
            const run = height * (0.26 + next() * 0.34);
            const [ax, bx] = [x + Math.cos(a) * half, x + Math.cos(b) * half];
            const [ay, by] = [
                top + Math.sin(a) * flat,
                top + Math.sin(b) * flat,
            ];
            pen.bezierCurveTo(ax, ay + run * 1.3, bx, by + run * 1.3, bx, by);
        }
        pen.ellipse(x, top, half, flat, 0, 0, Math.PI, true);
        pen.fill();
        pen.lineWidth = size * 0.006 + 0.4;
        pen.stroke();
        return top;
    };
    const cherry = (cx: number, cy: number, r: number) => {
        pen.beginPath();
        pen.arc(cx, cy, r, 0, Math.PI * 2);
        pen.fillStyle = RED;
        pen.fill();
        pen.lineWidth = 0.8;
        pen.stroke();
    };
    const first = tier(y, size * 0.5, size * 0.24);
    const second = tier(first, size * 0.35, size * 0.22);
    for (const side of [-1, 1])
        cherry(x + side * size * 0.425, first - size * 0.02, size * 0.028);
    const third = tier(second, size * 0.2, size * 0.19);
    for (const side of [-1, 1])
        cherry(x + side * size * 0.275, second - size * 0.02, size * 0.026);
    pen.lineWidth = 1;
    pen.beginPath();
    pen.moveTo(x, third - size * 0.05);
    pen.quadraticCurveTo(
        x + size * 0.01,
        third - size * 0.14,
        x + size * 0.07,
        third - size * 0.17,
    );
    pen.stroke();
    cherry(x, third - size * 0.045, size * 0.048);
};

/** A house with a pitched roof; a few make a village. */
export const house: Drawing = (pen, [x, y], size, next) => {
    const [w, h] = [size * 0.42, size * 0.36];
    const wall: Point[] = [
        [x - w, y],
        [x - w, y - h],
        [x + w, y - h],
        [x + w, y],
        [x - w, y],
    ];
    const roof: Point[] = [
        [x - w * 1.2, y - h],
        [x - w * 0.6, y - h * 2.1],
        [x + w * 0.6, y - h * 2.1],
        [x + w * 1.2, y - h],
        [x - w * 1.2, y - h],
    ];
    pen.fillStyle = LAND;
    pen.fill(trace(wall));
    stroke(pen, wall, 0.8, next);
    pen.fillStyle = INK;
    pen.fill(trace(roof));
};
