/** What stands on the land. Each is drawn from its foot, `size` px wide. */
import {
    INK,
    PAPER,
    ribbon,
    smooth,
    trace,
    type Pen,
    type Point,
    type Random,
} from "./ink";

export type Drawing = (pen: Pen, at: Point, size: number, next: Random) => void;

/** A round peak with an icing of snow, black on the side of the shade. */
export const mountain: Drawing = (pen, [x, y], size, next) => {
    const half = size * 0.5;
    const height = size * (0.8 + next() * 0.3);
    const lean = size * (next() - 0.5) * 0.16;
    const top = y - height;
    const body = new Path2D();
    body.moveTo(x - half, y);
    body.bezierCurveTo(
        x - half * 0.5,
        y - height * 0.25,
        x + lean - half * 0.42,
        top,
        x + lean,
        top,
    );
    body.bezierCurveTo(
        x + lean + half * 0.42,
        top,
        x + half * 0.5,
        y - height * 0.25,
        x + half,
        y,
    );
    pen.fillStyle = PAPER;
    pen.fill(body);
    pen.save();
    pen.clip(body);
    pen.fillStyle = INK;
    pen.beginPath();
    pen.moveTo(x + lean + half * 0.05, top - 4);
    pen.bezierCurveTo(
        x + lean - half * 0.05,
        y - height * 0.6,
        x + half * 0.5,
        y - height * 0.4,
        x + half * 0.38,
        y + 4,
    );
    pen.lineTo(x + size, y + 4);
    pen.lineTo(x + size, top - 4);
    pen.fill();
    // Snow drips from the peak.
    const line = y - height * 0.66;
    const drip = size * 0.13;
    pen.fillStyle = PAPER;
    pen.lineWidth = size * 0.018 + 0.8;
    pen.beginPath();
    pen.moveTo(x + lean - half, line);
    for (let i = 0; i < 8; i++) {
        const from = x + lean - half + i * drip;
        const low = line + drip * (i % 2 ? 1.5 : 0.8);
        pen.bezierCurveTo(from, low, from + drip, low, from + drip, line);
    }
    pen.lineTo(x + size, top - 9);
    pen.lineTo(x - size, top - 9);
    pen.closePath();
    pen.fill();
    pen.stroke();
    pen.restore();
    pen.lineWidth = size * 0.024 + 1;
    pen.stroke(body);
};

/** A shiny black puff on a stick. */
export const tree: Drawing = (pen, [x, y], size, next) => {
    const r = size * (0.26 + next() * 0.04);
    const middle = y - size * 0.68;
    const puff = new Path2D();
    for (const [dx, dy, scale] of [
        [0, -0.55, 0.8],
        [-0.62, 0.2, 0.75],
        [0.62, 0.2, 0.75],
        [0, 0.15, 0.9],
    ] as const) {
        puff.moveTo(x + dx * r + r * scale, middle + dy * r);
        puff.arc(x + dx * r, middle + dy * r, r * scale, 0, Math.PI * 2);
    }
    pen.lineWidth = size * 0.1;
    pen.beginPath();
    pen.moveTo(x, y);
    pen.quadraticCurveTo(x + size * 0.05, y - size * 0.2, x, middle);
    pen.stroke();
    pen.strokeStyle = PAPER;
    pen.lineWidth = 2.4;
    pen.stroke(puff);
    pen.fillStyle = INK;
    pen.fill(puff);
    pen.lineWidth = size * 0.055;
    pen.beginPath();
    pen.arc(
        x - r * 0.1,
        middle - r * 0.35,
        r * 0.72,
        Math.PI * 1.05,
        Math.PI * 1.45,
    );
    pen.stroke();
    pen.strokeStyle = INK;
};

/** LinLin's landmark: a bouncy cake under glossy black icing. */
export const cake: Drawing = (pen, [x, y], size) => {
    const line = size * 0.014 + 1;
    const shine = (draw: () => void, width: number) => {
        pen.strokeStyle = PAPER;
        pen.lineWidth = width;
        pen.beginPath();
        draw();
        pen.stroke();
        pen.strokeStyle = INK;
    };
    const tier = (
        cx: number,
        foot: number,
        half: number,
        height: number,
        drips: readonly number[],
    ) => {
        const flat = half * 0.2;
        const top = foot - height;
        // The sides bulge, as if the cake were breathing.
        const bulge = half * 0.09;
        const body = new Path2D();
        body.moveTo(cx - half, top);
        body.quadraticCurveTo(
            cx - half - bulge * 2,
            foot - height * 0.4,
            cx - half,
            foot,
        );
        body.ellipse(cx, foot, half, flat, 0, Math.PI, 0, true);
        body.quadraticCurveTo(
            cx + half + bulge * 2,
            foot - height * 0.4,
            cx + half,
            top,
        );
        body.ellipse(cx, top, half, flat, 0, 0, Math.PI, true);
        pen.fillStyle = PAPER;
        pen.fill(body);
        // A layer of cream, and the shade on the east side.
        pen.save();
        pen.clip(body);
        pen.fillStyle = INK;
        pen.beginPath();
        pen.moveTo(cx + half * 0.8, top);
        pen.quadraticCurveTo(
            cx + half * 0.98,
            foot - height * 0.3,
            cx + half * 0.72,
            foot + flat,
        );
        pen.lineTo(cx + half * 1.4, foot + flat);
        pen.lineTo(cx + half * 1.4, top);
        pen.fill();
        pen.restore();
        pen.lineWidth = line * 1.25;
        pen.stroke(body);

        // The icing, one drip after the other around the front.
        const icing = new Path2D();
        const count = drips.length;
        const rim = half * 1.05;
        const at = (n: number): Point => {
            const angle = Math.PI * (1 - n / count);
            return [cx + Math.cos(angle) * rim, top + Math.sin(angle) * flat];
        };
        icing.moveTo(...at(0));
        const glints: [Point, number, number][] = [];
        drips.forEach((long, i) => {
            const [a, b] = [at(i), at(i + 1)];
            const run = height * long;
            const [ax, bx] = [a[0], b[0]];
            const low = Math.max(a[1], b[1]) + run;
            icing.bezierCurveTo(
                ax,
                low + run * 0.32,
                bx,
                low + run * 0.32,
                bx,
                b[1] + run * 0.12,
            );
            glints.push([
                [ax + (bx - ax) * 0.36, low - run * 0.5],
                run * 0.42,
                bx - ax,
            ]);
        });
        icing.lineTo(...at(count));
        icing.ellipse(cx, top, rim, flat * 1.1, 0, 0, Math.PI, true);
        pen.fillStyle = INK;
        pen.fill(icing);
        pen.lineWidth = line;
        pen.stroke(icing);
        for (const [[gx, gy], long, wide] of glints)
            if (wide > size * 0.035)
                shine(() => {
                    pen.moveTo(gx, gy);
                    pen.lineTo(gx, gy + long);
                }, line * 0.95);
        // The light on the top.
        shine(() => {
            pen.ellipse(
                cx,
                top,
                rim * 0.84,
                flat * 0.74,
                0,
                Math.PI * 0.62,
                Math.PI * 1.3,
            );
        }, line * 1.1);
        return top;
    };
    const cherry = (cx: number, cy: number, r: number) => {
        pen.fillStyle = INK;
        pen.beginPath();
        pen.arc(cx, cy, r, 0, Math.PI * 2);
        pen.fill();
        shine(() => {
            pen.arc(cx, cy, r + line * 0.5, 0, Math.PI * 2);
        }, line * 0.8);
        shine(() => {
            pen.arc(cx, cy, r * 0.58, Math.PI * 1.05, Math.PI * 1.5);
        }, r * 0.24);
    };
    /** Balls of cream around the foot of a tier. */
    const piping = (cx: number, foot: number, half: number, count: number) => {
        for (let n = 0; n < count; n++) {
            // From the sides to the front.
            const i = n % 2 ? count - 1 - (n - 1) / 2 : n / 2;
            const angle = Math.PI * (1 - (i + 0.5) / count);
            const r = half * (0.075 + 0.03 * Math.sin(angle));
            pen.fillStyle = PAPER;
            pen.lineWidth = line;
            pen.beginPath();
            pen.arc(
                cx + Math.cos(angle) * half * 1.04,
                foot + Math.sin(angle) * half * 0.2,
                r,
                0,
                Math.PI * 2,
            );
            pen.fill();
            pen.stroke();
        }
    };

    const [a, b, c] = [size * 0.46, size * 0.31, size * 0.18];
    const first = tier(
        x,
        y,
        a,
        size * 0.25,
        [0.3, 0.5, 0.34, 0.62, 0.4, 0.55, 0.32, 0.5, 0.3],
    );
    piping(x, y, a, 15);
    const second = tier(
        x - size * 0.012,
        first,
        b,
        size * 0.21,
        [0.3, 0.56, 0.36, 0.6, 0.34, 0.52, 0.3],
    );
    piping(x - size * 0.012, first, b, 11);
    const third = tier(
        x + size * 0.008,
        second,
        c,
        size * 0.17,
        [0.32, 0.6, 0.4, 0.58, 0.32],
    );
    piping(x + size * 0.008, second, c, 9);

    // A curl of cream, and the cherry.
    const cx = x + size * 0.008;
    pen.fillStyle = PAPER;
    pen.lineWidth = line;
    for (const [half, lift] of [
        [0.095, 0.0],
        [0.066, 0.042],
    ] as const) {
        pen.beginPath();
        pen.ellipse(
            cx,
            third - size * lift,
            size * half,
            size * 0.034,
            0,
            0,
            Math.PI * 2,
        );
        pen.fill();
        pen.stroke();
    }
    const r = size * 0.052;
    const cy = third - size * 0.108;
    cherry(cx, cy, r);
    pen.lineWidth = line * 1.1;
    pen.beginPath();
    pen.moveTo(cx, cy - r * 0.8);
    pen.bezierCurveTo(
        cx,
        cy - r * 2.4,
        cx + r,
        cy - r * 3,
        cx + r * 2,
        cy - r * 2.7,
    );
    pen.stroke();
};

/** Hawkeye and Ennies are drawn in a square of 1 around their middle. */
const TURN = 0.62;
const turned = ([x, y]: Point): Point => [
    x * Math.cos(TURN) - y * Math.sin(TURN),
    x * Math.sin(TURN) + y * Math.cos(TURN),
];
const scaled = (points: readonly Point[], [x, y]: Point, size: number) =>
    points.map(([px, py]): Point => [x + px * size, y + py * size]);

/** From the tip of the handle, around the head, back to the throat. */
const ROLL = 48;
const HANDLE = 10;
const roll: Point[] = Array.from({ length: ROLL }, (_, i): Point => {
    if (i < HANDLE) {
        const t = i / HANDLE;
        return turned([0.015 * Math.sin(t * 6), 0.47 - t * 0.31]);
    }
    const angle =
        Math.PI * (0.42 - ((i - HANDLE) / (ROLL - HANDLE - 1)) * 1.82);
    return turned([Math.cos(angle) * 0.2, Math.sin(angle) * 0.255 - 0.15]);
});
/** It swells as it rises. */
const swell = (i: number) =>
    i < HANDLE
        ? 0.075
        : 0.06 + 0.05 * Math.sin(((i - HANDLE) / (ROLL - HANDLE)) * Math.PI);

/** Around the wave and its foam, for the surf. */
export const RACKET: Point[] = smooth(
    [
        ...Array.from({ length: 33 }, (_, i): Point => {
            const angle = Math.PI * (0.67 + (i / 32) * 1.66);
            return [Math.cos(angle) * 0.265, Math.sin(angle) * 0.32 - 0.15];
        }),
        [0.05, 0.2] as const,
        [0.045, 0.48] as const,
        [-0.045, 0.48] as const,
        [-0.05, 0.2] as const,
    ].map(turned),
    2,
);

/** Hawkeye's racket: a wave that rolls up, with seaweed for strings. */
export const racket: Drawing = (pen, at, size) => {
    const line = pen.lineWidth;
    const place = (points: readonly Point[]) => scaled(points, at, size);

    // The seaweed grows across the calm water in the middle.
    pen.save();
    pen.translate(...at);
    pen.rotate(TURN);
    pen.scale(size, size);
    pen.translate(0, -0.15);
    pen.fillStyle = PAPER;
    pen.beginPath();
    pen.ellipse(0, 0, 0.19, 0.245, 0, 0, Math.PI * 2);
    pen.fill();
    pen.clip();
    pen.fillStyle = INK;
    const strand = (from: number, isAcross: boolean) => {
        const spot = (t: number): Point => {
            const sway = from + 0.011 * Math.sin(t * 34 + from * 40);
            return isAcross ? [t, sway] : [sway, t];
        };
        pen.lineWidth = isAcross ? 0.009 : 0.014;
        pen.beginPath();
        for (let t = -0.26; t <= 0.26; t += 0.01) pen.lineTo(...spot(t));
        pen.stroke();
        if (isAcross) return;
        // Its leaves, one on each side in turn.
        for (let n = 0; n < 5; n++) {
            const [x, y] = spot(-0.17 + n * 0.085);
            const side = n % 2 ? 1 : -1;
            pen.beginPath();
            pen.ellipse(
                x + side * 0.014,
                y - 0.01,
                0.019,
                0.0075,
                -side * 0.7,
                0,
                Math.PI * 2,
            );
            pen.fill();
        }
    };
    for (const x of [-0.11, -0.037, 0.037, 0.11]) strand(x, false);
    for (const y of [-0.15, -0.075, 0, 0.075, 0.15]) strand(y, true);
    pen.restore();

    // The water, with its currents.
    pen.fillStyle = INK;
    pen.strokeStyle = INK;
    pen.lineWidth = line;
    const body = trace(place(ribbon(roll, swell)));
    pen.fill(body);
    pen.stroke(body);
    pen.strokeStyle = PAPER;
    pen.lineWidth = size * 0.009;
    for (const [side, from, to] of [
        [-0.23, 1, 40],
        [0.05, 4, 46],
        [0.3, 0, 34],
    ] as const) {
        const current = roll.map(([x, y], i): Point => {
            const [ax, ay] = roll[i - 1] ?? [x, y];
            const [bx, by] = roll[i + 1] ?? [x, y];
            const long = Math.hypot(bx - ax, by - ay) / (side * swell(i));
            return [x - (by - ay) / long, y + (bx - ax) / long];
        });
        pen.stroke(trace(place(current.slice(from, to)), false));
    }
    pen.strokeStyle = INK;

    // It breaks: foam along its back, that ends in a curl over the throat.
    const foam: [Point, number][] = [];
    const [mx, my] = turned([0, -0.15]);
    for (let i = 25; i < ROLL; i++) {
        const [x, y] = roll[i]!;
        const far = (i - 25) / (ROLL - 25);
        const out = (swell(i) * 0.55) / Math.hypot(x - mx, y - my);
        foam.push([
            [x + (x - mx) * out, y + (y - my) * out],
            0.014 + 0.028 * far + (i % 3 ? 0 : 0.01),
        ]);
    }
    const curl = turned([-0.13, 0.08]);
    foam.push([curl, 0.075]);
    // The spray.
    for (const [x, y, r] of [
        [-0.25, 0.12, 0.014],
        [-0.21, 0.19, 0.018],
        [-0.14, 0.22, 0.011],
    ] as const)
        foam.push([turned([x, y]), r]);
    for (const [color, grow] of [
        [INK, line],
        [PAPER, 0],
    ] as const) {
        pen.fillStyle = color;
        for (const [[x, y], r] of foam) {
            pen.beginPath();
            pen.arc(
                at[0] + x * size,
                at[1] + y * size,
                r * size + grow,
                0,
                Math.PI * 2,
            );
            pen.fill();
        }
    }
    pen.lineWidth = line;
    pen.beginPath();
    for (let a = 0; a < Math.PI * 3.4; a += 0.15)
        pen.lineTo(
            at[0] + (curl[0] + Math.cos(a - 1) * a * 0.0052) * size,
            at[1] + (curl[1] + Math.sin(a - 1) * a * 0.0052) * size,
        );
    pen.stroke();
};

export const ROCK: Point[] = smooth(
    [
        [0.185, 0.35],
        [0.2, 0.25],
        [0.25, 0.185],
        [0.33, 0.175],
        [0.385, 0.23],
        [0.41, 0.35],
        [0.35, 0.385],
        [0.23, 0.38],
    ],
    1,
);

/** Hawkeye's ball: a round rock, whose crack is the seam. */
export const rock: Drawing = (pen, at, size) => {
    const stone = trace(scaled(ROCK, at, size));
    pen.fillStyle = PAPER;
    pen.fill(stone);
    pen.save();
    pen.clip(stone);
    // Its side in the shade.
    pen.fillStyle = INK;
    pen.fill(
        trace(
            scaled(
                [
                    [0.42, 0.17],
                    [0.33, 0.17],
                    [0.355, 0.24],
                    [0.325, 0.275],
                    [0.34, 0.325],
                    [0.29, 0.335],
                    [0.27, 0.36],
                    [0.17, 0.36],
                    [0.17, 0.42],
                    [0.42, 0.42],
                ],
                at,
                size,
            ),
        ),
    );
    pen.stroke(
        trace(
            scaled(
                [
                    [0.262, 0.17],
                    [0.275, 0.215],
                    [0.26, 0.25],
                    [0.232, 0.275],
                    [0.19, 0.285],
                ],
                at,
                size,
            ),
            false,
        ),
    );
    pen.restore();
    pen.stroke(stone);
};

const SHEETS = 7;
/** On the table: a page seen from above, before it is laid down. */
const laid = ([x, y]: Point, sheet: number): Point => {
    const turn = -0.36 + [0.1, -0.12, 0.05, 0.16, -0.06, 0.09, 0][sheet]!;
    const slide = [0.02, -0.025, 0.015, -0.01, 0.025, -0.015, 0][sheet]!;
    return [
        x * Math.cos(turn) - y * Math.sin(turn) + slide,
        (x * Math.sin(turn) + y * Math.cos(turn)) * 0.58 + 0.17 - sheet * 0.058,
    ];
};
const CORNERS: Point[] = [
    [-0.27, -0.36],
    [0.27, -0.36],
    [0.27, 0.36],
    [-0.27, 0.36],
];
/** With points all along the edges: the waves keep away from them. */
export const PAGES: Point[][] = Array.from({ length: SHEETS }, (_, sheet) =>
    CORNERS.flatMap(([ax, ay], n) => {
        const [bx, by] = CORNERS[(n + 1) % CORNERS.length]!;
        return Array.from({ length: 8 }, (_, i): Point => {
            const t = i / 8;
            return laid([ax + (bx - ax) * t, ay + (by - ay) * t], sheet);
        });
    }),
);
/** Half of a section sign. The other half is the same, upside down. */
const HOOK: Point[] = [
    [0.17, -0.27],
    [0.1, -0.37],
    [-0.03, -0.39],
    [-0.15, -0.32],
    [-0.14, -0.21],
    [0, -0.13],
    [0.14, -0.06],
    [0.18, 0.04],
    [0.1, 0.13],
];

/** Ennies' landmark: a pile of pages, a section sign on the last one. */
export const pages: Drawing = (pen, at, size) => {
    PAGES.forEach((page, sheet) => {
        // Its shadow on the one below, then the page.
        pen.fillStyle = INK;
        const shadow = trace(scaled(page, [at[0], at[1] + size * 0.022], size));
        pen.fill(shadow);
        pen.stroke(shadow);
        const paper = trace(scaled(page, at, size));
        pen.fillStyle = PAPER;
        pen.fill(paper);
        pen.stroke(paper);
        if (sheet < SHEETS - 1) return;
        pen.fillStyle = INK;
        for (const way of [1, -1])
            pen.fill(
                trace(
                    scaled(
                        ribbon(
                            HOOK.map(
                                ([x, y]): Point => [
                                    x * way * 0.95,
                                    y * way * 0.78,
                                ],
                            ),
                            () => 0.078,
                        ).map((point) => laid(point, sheet)),
                        at,
                        size,
                    ),
                ),
            );
    });
};
