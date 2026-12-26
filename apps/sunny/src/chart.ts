/**
 * Draws the chart as an early cartoon would, in ink only: the sea and its
 * waves, the islands where the page puts them, the mainland on the edges.
 */
import {
    INK,
    PAPER,
    inside,
    random,
    screentone,
    smooth,
    trace,
    type Pen,
    type Point,
    type Random,
} from "./ink";
import {
    cake,
    courthouse,
    hawkeye,
    mountain,
    tree,
    type Drawing,
} from "./terrain";

interface Standing {
    draw: Drawing;
    at: Point;
    size: number;
}
interface Land {
    shores: Point[][];
    standing: Standing[];
    /** All black and shiny, like the pads of a paw. */
    solid?: boolean;
}

const ring = (
    [cx, cy]: Point,
    [rx, ry]: Point,
    turn = 0,
    wave: (angle: number) => number = () => 1,
    count = 40,
): Point[] =>
    Array.from({ length: count }, (_, i) => {
        const angle = (i / count) * Math.PI * 2;
        const x = Math.cos(angle) * rx * wave(angle);
        const y = Math.sin(angle) * ry * wave(angle);
        return [
            cx + x * Math.cos(turn) - y * Math.sin(turn),
            cy + x * Math.sin(turn) + y * Math.cos(turn),
        ];
    });

const wood = (
    [cx, cy]: Point,
    [rx, ry]: Point,
    count: number,
    size: number,
    next: Random,
): Standing[] =>
    Array.from({ length: count }, () => {
        const angle = next() * Math.PI * 2;
        const far = Math.sqrt(next());
        return {
            draw: tree,
            at: [
                cx + Math.cos(angle) * far * rx,
                cy + Math.sin(angle) * far * ry,
            ],
            size: size * (0.85 + next() * 0.3),
        };
    });

/** The shape of each island, in a square of `s` px around its middle. */
const ISLANDS: Record<string, (s: number, next: Random) => Land> = {
    // A cake, on a coast piped like cream.
    linlin: (s, next) => ({
        shores: [
            ring(
                [0, s * 0.09],
                [s * 0.47, s * 0.27],
                0,
                (a) => 0.88 + 0.12 * Math.abs(Math.sin(a * 5.5 + 0.4)) ** 0.7,
                200,
            ),
        ],
        standing: [
            { draw: cake, at: [0, s * 0.16], size: s * 0.62 },
            ...[
                [-0.375, 0.07, 0.1],
                [-0.335, 0.16, 0.085],
                [0.37, 0.05, 0.085],
                [0.365, 0.15, 0.1],
            ].map(([x = 0, y = 0, size = 0]) => ({
                draw: tree,
                at: [x * s, y * s] as const,
                size: size * s * (0.95 + next() * 0.1),
            })),
        ],
    }),
    // A round rock, for the courthouse and two groves.
    ennies: (s, next) => ({
        shores: [
            ring(
                [0, s * 0.2],
                [s * 0.45, s * 0.2],
                0,
                (a) => 1 + 0.025 * Math.sin(a * 7 + 1),
                160,
            ),
        ],
        standing: [
            { draw: courthouse, at: [0, s * 0.2], size: s * 0.56 },
            ...[
                [-0.37, 0.19, 0.1],
                [-0.33, 0.27, 0.085],
                [0.365, 0.2, 0.1],
                [0.33, 0.28, 0.085],
            ].map(([x = 0, y = 0, size = 0]) => ({
                draw: tree,
                at: [x * s, y * s] as const,
                size: size * s * (0.95 + next() * 0.1),
            })),
        ],
    }),
    // A tennis court with rounded corners.
    hawkeye: (s, next) => ({
        shores: [
            ring(
                [0, s * 0.2],
                [s * 0.44, s * 0.19],
                0,
                (a) =>
                    (Math.abs(Math.cos(a)) ** 3.4 +
                        Math.abs(Math.sin(a)) ** 3.4) **
                    (-1 / 3.4),
                160,
            ),
        ],
        standing: [
            { draw: hawkeye, at: [0, s * 0.27], size: s * 0.74 },
            ...[
                [-0.35, 0.1, 0.095],
                [0.355, 0.1, 0.095],
            ].map(([x = 0, y = 0, size = 0]) => ({
                draw: tree,
                at: [x * s, y * s] as const,
                size: size * s * (0.95 + next() * 0.1),
            })),
        ],
    }),
    // The app's paw, and nothing else.
    kuma: (s) => ({
        solid: true,
        shores: [
            ring(
                [0, s * 0.17],
                [s * 0.27, s * 0.23],
                0,
                // Narrow at the top, with a dent between two lobes below.
                (a) =>
                    1 +
                    0.05 * Math.cos(2 * a) -
                    0.13 * Math.exp(-(((a - Math.PI / 2) / 0.42) ** 2)) +
                    0.05 * Math.sin(a),
                120,
            ),
            ring([-s * 0.37, -s * 0.03], [s * 0.085, s * 0.122], -0.45),
            ring([-s * 0.145, -s * 0.25], [s * 0.093, s * 0.135], -0.15),
            ring([s * 0.145, -s * 0.25], [s * 0.093, s * 0.135], 0.15),
            ring([s * 0.37, -s * 0.03], [s * 0.085, s * 0.122], 0.45),
        ],
        standing: [],
    }),
};

/** The mainland, in fractions of the sheet: it runs off the edges. */
const mainland = (w: number, h: number, next: Random): Land[] => {
    const wide = w > h;
    const coasts: Point[][] = wide
        ? [
              [
                  [0.7, -0.2],
                  [0.71, 0.07],
                  [0.755, 0.12],
                  [0.745, 0.2],
                  [0.8, 0.27],
                  [0.855, 0.25],
                  [0.88, 0.34],
                  [0.935, 0.37],
                  [0.945, 0.47],
                  [1.2, 0.52],
                  [1.2, -0.2],
              ],
              [
                  [-0.2, 0.86],
                  [0.04, 0.88],
                  [0.075, 0.94],
                  [0.14, 0.95],
                  [0.17, 1.2],
                  [-0.2, 1.2],
              ],
          ]
        : [
              [
                  [1.2, 0.19],
                  [0.9, 0.205],
                  [0.86, 0.245],
                  [0.76, 0.26],
                  [0.79, 0.305],
                  [0.9, 0.33],
                  [0.92, 0.37],
                  [1.2, 0.385],
              ],
              [
                  [-0.2, 0.51],
                  [0.08, 0.52],
                  [0.13, 0.56],
                  [0.09, 0.6],
                  [0.16, 0.65],
                  [0.1, 0.7],
                  [-0.2, 0.72],
              ],
          ];
    const unit = Math.min(w, h) / 900;
    return coasts.map((coast, side) => {
        const shore = smooth(coast.map(([x, y]): Point => [x * w, y * h]));
        const standing: Standing[] = [];
        const step = 92 * Math.max(0.62, unit);
        // Mountains inland, woods closer to the shore.
        for (let y = -step; y < h + step; y += step * 0.55)
            for (let x = -step; x < w + step; x += step * 0.95) {
                const at: Point = [
                    x + (next() - 0.5) * step * 0.6,
                    y + (next() - 0.5) * step * 0.3,
                ];
                const room = (d: number) =>
                    [
                        [d, 0],
                        [-d, 0],
                        [0, d * 0.5],
                        [0, -d * 1.1],
                    ].every(([dx = 0, dy = 0]) =>
                        inside([at[0] + dx, at[1] + dy], shore),
                    );
                if (room(step * 0.95))
                    standing.push({
                        draw: mountain,
                        at,
                        size: step * (0.85 + next() * 0.55),
                    });
                else if (side > 0 && room(step * 0.42) && next() < 0.5)
                    standing.push(
                        ...wood(
                            at,
                            [step * 0.24, step * 0.13],
                            4,
                            step * 0.27,
                            next,
                        ),
                    );
            }
        // A grove all along the eastern shore.
        const gap = step * 0.34;
        for (let y = 0; side === 0 && y < h; y += gap * 0.8)
            for (let x = 0; x < w; x += gap) {
                const at: Point = [
                    x + (next() - 0.5) * gap * 0.7,
                    y + (next() - 0.5) * gap * 0.5,
                ];
                const within = (d: number) =>
                    Array.from({ length: 8 }, (_, i): Point => {
                        const angle = (i / 8) * Math.PI * 2;
                        return [
                            at[0] + Math.cos(angle) * d,
                            at[1] + Math.sin(angle) * d,
                        ];
                    }).every((point) => inside(point, shore));
                if (within(step * 0.3) && !within(step * 0.85) && next() < 0.8)
                    standing.push({
                        draw: tree,
                        at,
                        size: step * (0.34 + next() * 0.16),
                    });
            }
        return { shores: [shore], standing };
    });
};

interface Box {
    x: number;
    y: number;
    width: number;
    height: number;
}

/** White that fades out around the lettering, so that nothing crosses it. */
const clearing = (pen: Pen, { x, y, width, height }: Box) => {
    pen.fillStyle = "rgb(255 255 255 / 0.15)";
    for (let grow = 40; grow >= 0; grow -= 2) {
        pen.beginPath();
        pen.roundRect(
            x - grow,
            y - grow * 0.7,
            width + grow * 2,
            height + grow * 1.4,
            grow + 14,
        );
        pen.fill();
    }
};

/**
 * How dark the sea is, from 0 to 1: it deepens towards the land and stays
 * clear around the lettering. Painted small, then read back for the dots.
 */
const depths = ([w, h]: Point, shores: Path2D, lettering: Box[]) => {
    const small = 0.25;
    const layer = document.createElement("canvas");
    layer.width = Math.ceil(w * small);
    layer.height = Math.ceil(h * small);
    const pen = layer.getContext("2d", { willReadFrequently: true });
    if (!pen) return () => 0;
    pen.fillStyle = "#fff";
    pen.fillRect(0, 0, layer.width, layer.height);
    pen.scale(small, small);
    pen.lineJoin = "round";
    pen.strokeStyle = "rgb(0 0 0 / 0.04)";
    const reach = Math.min(110, Math.min(w, h) * 0.15);
    for (let width = reach; width > 10; width -= reach / 14) {
        pen.lineWidth = width;
        pen.stroke(shores);
    }
    for (const text of lettering) clearing(pen, text);
    const { data } = pen.getImageData(0, 0, layer.width, layer.height);
    return (x: number, y: number) => {
        const at =
            Math.min(layer.height - 1, Math.floor(y * small)) * layer.width +
            Math.min(layer.width - 1, Math.floor(x * small));
        return 1 - (data[at * 4] ?? 255) / 255;
    };
};

type Swell = "breaker" | "pair" | "ripple";

/** A breaker that curls and splashes, two that chase each other, or ripples. */
const wave = (pen: Pen, [x, y]: Point, size: number, kind: Swell) => {
    const crest = (cx: number, scale: number, splash: boolean) => {
        const at = (dx: number, dy: number): Point => [
            x + (cx + dx * scale) * size,
            y + dy * scale * size,
        ];
        pen.beginPath();
        pen.moveTo(...at(-1.15, 0));
        pen.bezierCurveTo(
            ...at(-0.6, 0),
            ...at(-0.6, -0.95),
            ...at(0.05, -0.95),
        );
        pen.bezierCurveTo(
            ...at(0.68, -0.95),
            ...at(0.7, -0.14),
            ...at(0.24, -0.14),
        );
        pen.bezierCurveTo(
            ...at(-0.1, -0.14),
            ...at(-0.08, -0.6),
            ...at(0.2, -0.56),
        );
        pen.moveTo(...at(0.5, 0.02));
        pen.quadraticCurveTo(...at(0.85, 0.06), ...at(1.1, -0.14));
        pen.stroke();
        if (!splash) return;
        // Drops fly off the crest.
        pen.fillStyle = INK;
        for (const [dx, dy, r] of [
            [0.62, -1.12, 0.1],
            [0.92, -0.8, 0.075],
            [0.98, -1.2, 0.055],
        ] as const) {
            pen.beginPath();
            pen.arc(...at(dx, dy), r * scale * size, 0, Math.PI * 2);
            pen.fill();
        }
    };
    if (kind === "breaker") return crest(0, 1.1, true);
    if (kind === "pair") {
        crest(-0.65, 0.95, false);
        return crest(1.1, 0.66, true);
    }
    // Ripples: a long line, and a short one under it.
    for (const [from, bumps, dy] of [
        [-1.3, 3, -0.15],
        [-0.45, 2, 0.4],
    ] as const) {
        pen.beginPath();
        pen.moveTo(x + from * size, y + dy * size);
        for (let i = 0; i < bumps * 2; i++) {
            const left = from + i * 0.42;
            const lift = i % 2 ? 0.3 : -0.3;
            pen.quadraticCurveTo(
                x + (left + 0.21) * size,
                y + (dy + lift) * size,
                x + (left + 0.42) * size,
                y + dy * size,
            );
        }
        pen.stroke();
    }
};

const compass = (pen: Pen, [x, y]: Point, radius: number) => {
    pen.save();
    pen.translate(x, y);
    pen.lineWidth = 1.4;
    for (const r of [0.6, 0.66]) {
        pen.beginPath();
        pen.arc(0, 0, radius * r, 0, Math.PI * 2);
        pen.stroke();
    }
    const star = (from: number, count: number, long: number, wide: number) => {
        for (let i = 0; i < count; i++) {
            pen.save();
            pen.rotate(from + (i / count) * Math.PI * 2);
            for (const side of [-1, 1]) {
                pen.beginPath();
                pen.moveTo(0, 0);
                pen.lineTo(side * wide * radius, -wide * radius);
                pen.lineTo(0, -long * radius);
                pen.closePath();
                pen.fillStyle = side < 0 ? PAPER : INK;
                pen.fill();
                pen.stroke();
            }
            pen.restore();
        }
    };
    star(Math.PI / 8, 8, 0.52, 0.05);
    star(Math.PI / 4, 4, 0.72, 0.085);
    star(0, 4, 1, 0.115);
    pen.fillStyle = INK;
    pen.font = `${radius * 0.3}px "Ranchers", serif`;
    pen.textAlign = "center";
    pen.fillText("N", 0, -radius * 1.09);
    pen.restore();
};

/** The frame of a title card: a thick line and a thin one, corners rounded. */
const frame = (pen: Pen, w: number, h: number) => {
    const small = Math.min(w, h) < 600;
    const edge = small ? 9 : 18;
    const round = small ? 16 : 28;
    const outline = (inset: number, radius: number) => {
        const path = new Path2D();
        path.roundRect(inset, inset, w - 2 * inset, h - 2 * inset, radius);
        return path;
    };
    const margin = new Path2D();
    margin.rect(0, 0, w, h);
    margin.addPath(outline(edge, round));
    pen.fillStyle = PAPER;
    pen.fill(margin, "evenodd");
    const gap = small ? 5 : 8;
    pen.strokeStyle = PAPER;
    pen.lineWidth = gap;
    pen.stroke(outline(edge + gap / 2, round - gap / 2));
    pen.strokeStyle = INK;
    pen.lineWidth = small ? 3 : 5;
    pen.stroke(outline(edge, round));
    pen.lineWidth = small ? 1.2 : 1.8;
    pen.stroke(outline(edge + gap, round - gap));
};

export const drawChart = (sheet: HTMLCanvasElement) => {
    const pen = sheet.getContext("2d");
    if (!pen) return;
    const { clientWidth: w, clientHeight: h } = sheet;
    const scale = Math.min(2, devicePixelRatio);
    sheet.width = Math.round(w * scale);
    sheet.height = Math.round(h * scale);
    pen.scale(scale, scale);
    pen.lineJoin = pen.lineCap = "round";

    const origin = sheet.getBoundingClientRect();
    const box = (element: Element) => {
        const { left, top, width, height } = element.getBoundingClientRect();
        return { x: left - origin.left, y: top - origin.top, width, height };
    };

    const lands: (Land & { cliff: number })[] = mainland(w, h, random(21)).map(
        ({ shores, standing }) => ({
            shores,
            standing,
            cliff: Math.max(7, Math.min(w, h) * 0.014),
        }),
    );
    document
        .querySelectorAll<HTMLElement>("[data-island]")
        .forEach((spot, i) => {
            const island = ISLANDS[spot.dataset.island ?? ""];
            if (!island) return;
            const { x, y, width, height } = box(spot);
            const [cx, cy] = [x + width / 2, y + height / 2];
            const next = random(30 + i);
            const move = ([px, py]: Point): Point => [px + cx, py + cy];
            const { shores, standing, solid } = island(width, next);
            lands.push({
                shores: shores.map((shore) => shore.map(move)),
                standing: standing.map((one) => ({ ...one, at: move(one.at) })),
                solid,
                cliff: solid ? 0 : width * 0.03,
            });
        });
    const shores = new Path2D();
    for (const { shores: coast, cliff } of lands)
        for (const shore of coast) {
            shores.addPath(trace(shore));
            shores.addPath(trace(shore.map(([x, y]) => [x, y + cliff])));
        }

    pen.fillStyle = PAPER;
    pen.fillRect(0, 0, w, h);
    const lettering = [
        ...document.querySelectorAll("[data-lettering], [data-compass]"),
    ].map(box);
    for (const text of lettering) clearing(pen, text);
    screentone(
        pen,
        [w, h],
        w < 600 ? 3.6 : 4.6,
        depths([w, h], shores, lettering),
    );

    const bold = w < 600 ? 2.2 : 3.2;
    pen.strokeStyle = INK;
    pen.lineWidth = bold * 0.85;
    const route = document.querySelector<SVGPathElement>("#route");
    const length = route?.getTotalLength() ?? 0;
    const lane = Array.from({ length: 24 }, (_, i): Point => {
        const at = route?.getPointAtLength((i / 23) * length);
        return [at?.x ?? 0, at?.y ?? 0];
    });
    const swell = random(18);
    const step = w < 600 ? 62 : 118;
    const reach = step * 0.2;
    for (let row = 0; row * step * 0.62 < h; row++)
        for (let column = 0; column * step < w; column++) {
            const x = (column + (row % 2) / 2 + (swell() - 0.5) * 0.4) * step;
            const y = (row + 0.5 + (swell() - 0.5) * 0.4) * step * 0.62;
            const luck = swell();
            const kind =
                luck < 0.4 ? "breaker" : luck < 0.6 ? "pair" : "ripple";
            const free =
                x > reach * 3 &&
                x < w - reach * 3 &&
                y > reach * 3 &&
                y < h - reach * 2 &&
                lettering.every(
                    (text) =>
                        x < text.x - reach * 2 ||
                        x > text.x + text.width + reach * 2 ||
                        y < text.y - reach ||
                        y > text.y + text.height + reach * 1.8,
                ) &&
                lane.every(
                    ([lx, ly]) => Math.hypot(lx - x, ly - y) > reach * 2.6,
                ) &&
                lands.every(({ standing }) =>
                    standing.every(
                        ({ at, size }) =>
                            Math.abs(at[0] - x) > size * 0.3 + reach ||
                            y > at[1] ||
                            y < at[1] - size * 1.1,
                    ),
                ) &&
                lands.every(({ shores: coast }) =>
                    coast.every(
                        (shore) =>
                            !inside([x, y], shore) &&
                            shore.every(
                                ([sx, sy]) =>
                                    Math.hypot(sx - x, sy - y) > reach * 2.3,
                            ),
                    ),
                );
            if (free) wave(pen, [x, y], reach, kind);
        }

    // The surf: white around the land, with one line of ink in it.
    for (const [width, color] of [
        [9.5, INK],
        [7.5, PAPER],
    ] as const) {
        pen.lineWidth = bold * width;
        pen.strokeStyle = color;
        pen.stroke(shores);
    }
    pen.strokeStyle = INK;

    // The land stands on its cliffs, then what is on it, back to front.
    const nib = random(77);
    for (const { shores: coast, standing, cliff, solid } of lands) {
        for (const shore of coast) {
            pen.fillStyle = INK;
            const face = new Path2D();
            for (let drop = 0; drop <= cliff; drop += 1)
                face.addPath(trace(shore.map(([x, y]) => [x, y + drop])));
            pen.fill(face);
            pen.lineWidth = bold;
            pen.stroke(face);
            if (solid) {
                gloss(pen, shore);
                continue;
            }
            pen.fillStyle = PAPER;
            pen.fill(trace(shore));
            pen.stroke(trace(shore));
        }
        for (const { draw, at, size } of [...standing].sort(
            (a, b) => a.at[1] - b.at[1],
        ))
            draw(pen, at, size, nib);
    }

    const rose = document.querySelector("[data-compass]");
    if (rose) {
        const { x, y, width, height } = box(rose);
        compass(pen, [x + width / 2, y + height / 2], width / 2);
    }
    frame(pen, w, h);
};

/** The light on a black shape, along its upper west side. */
const gloss = (pen: Pen, shore: readonly Point[]) => {
    const middle = shore.reduce<Point>(
        ([x, y], [px, py]) => [x + px / shore.length, y + py / shore.length],
        [0, 0],
    );
    const inner = shore.map(
        ([x, y]): Point => [
            middle[0] + (x - middle[0]) * 0.74,
            middle[1] + (y - middle[1]) * 0.74,
        ],
    );
    const xs = shore.map(([x]) => x);
    const part = (from: number, to: number) =>
        trace(
            inner.slice(
                Math.round(from * inner.length),
                Math.round(to * inner.length) + 1,
            ),
            false,
        );
    pen.strokeStyle = PAPER;
    pen.lineWidth = (Math.max(...xs) - Math.min(...xs)) * 0.055;
    pen.stroke(part(0.52, 0.66));
    pen.stroke(part(0.71, 0.73));
    pen.strokeStyle = INK;
};
