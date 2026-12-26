/**
 * Draws the chart: the sea and its currents along the shores, the islands
 * where the page puts them, and the mainland around the edges.
 */
import {
    INK,
    LAND,
    RED,
    SEA,
    inside,
    random,
    roughen,
    stroke,
    trace,
    type Pen,
    type Point,
    type Random,
} from "./ink";
import { cake, hill, house, mountain, tree, type Drawing } from "./terrain";

interface Standing {
    draw: Drawing;
    at: Point;
    size: number;
}
interface Land {
    shores: Point[][];
    standing: Standing[];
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
    // A coast piped like icing, around the cake.
    linlin: (s, next) => ({
        shores: [
            ring(
                [0, s * 0.06],
                [s * 0.47, s * 0.31],
                0,
                (a) => 0.9 + 0.1 * Math.abs(Math.sin(a * 6.5 + 0.4)),
                120,
            ),
            ring([s * 0.44, -s * 0.24], [s * 0.05, s * 0.03]),
            ring([-s * 0.42, s * 0.33], [s * 0.035, s * 0.022]),
        ],
        standing: [
            { draw: cake, at: [0, s * 0.13], size: s * 0.46 },
            { draw: hill, at: [-s * 0.31, -s * 0.03], size: s * 0.12 },
            { draw: hill, at: [-s * 0.25, s * 0.02], size: s * 0.1 },
            { draw: hill, at: [s * 0.3, -s * 0.05], size: s * 0.11 },
            ...wood(
                [s * 0.33, s * 0.1],
                [s * 0.07, s * 0.07],
                14,
                s * 0.046,
                next,
            ),
            ...wood(
                [-s * 0.33, s * 0.12],
                [s * 0.05, s * 0.05],
                9,
                s * 0.046,
                next,
            ),
            { draw: house, at: [-s * 0.12, s * 0.27], size: s * 0.034 },
            { draw: house, at: [-s * 0.06, s * 0.29], size: s * 0.034 },
            { draw: house, at: [-s * 0.16, s * 0.3], size: s * 0.034 },
        ],
    }),
    // The app's paw, as an archipelago.
    kuma: (s, next) => ({
        shores: [
            ring(
                [0, s * 0.17],
                [s * 0.27, s * 0.26],
                0,
                (a) => 1 + 0.07 * Math.sin(a) + 0.05 * Math.cos(2 * a),
            ),
            ring([-s * 0.39, -s * 0.02], [s * 0.09, s * 0.125], -0.5),
            ring([-s * 0.15, -s * 0.29], [s * 0.1, s * 0.135], -0.2),
            ring([s * 0.16, -s * 0.29], [s * 0.1, s * 0.135], 0.2),
            ring([s * 0.39, -s * 0.03], [s * 0.09, s * 0.125], 0.5),
        ],
        standing: [
            { draw: mountain, at: [-s * 0.08, s * 0.13], size: s * 0.17 },
            { draw: mountain, at: [s * 0.08, s * 0.14], size: s * 0.19 },
            { draw: mountain, at: [0, s * 0.18], size: s * 0.2 },
            { draw: hill, at: [s * 0.16, s * 0.19], size: s * 0.1 },
            ...wood(
                [-s * 0.1, s * 0.28],
                [s * 0.12, s * 0.07],
                22,
                s * 0.046,
                next,
            ),
            { draw: house, at: [s * 0.08, s * 0.29], size: s * 0.034 },
            { draw: house, at: [s * 0.13, s * 0.31], size: s * 0.034 },
            { draw: house, at: [s * 0.06, s * 0.33], size: s * 0.034 },
            { draw: hill, at: [-s * 0.39, s * 0.0], size: s * 0.1 },
            ...wood(
                [-s * 0.15, -s * 0.26],
                [s * 0.05, s * 0.07],
                9,
                s * 0.046,
                next,
            ),
            { draw: mountain, at: [s * 0.16, -s * 0.23], size: s * 0.13 },
            ...wood([s * 0.39, 0], [s * 0.04, s * 0.05], 6, s * 0.046, next),
        ],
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
                  [1.2, 0.24],
                  [0.9, 0.26],
                  [0.86, 0.31],
                  [0.76, 0.33],
                  [0.79, 0.39],
                  [0.9, 0.42],
                  [0.92, 0.47],
                  [1.2, 0.49],
              ],
              [
                  [-0.2, 0.68],
                  [0.08, 0.69],
                  [0.13, 0.74],
                  [0.09, 0.8],
                  [0.16, 0.86],
                  [0.12, 0.93],
                  [0.2, 1.2],
                  [-0.2, 1.2],
              ],
          ];
    const unit = Math.min(w, h) / 900;
    return coasts.map((coast) => {
        const shore = coast.map(([x, y]): Point => [x * w, y * h]);
        const standing: Standing[] = [];
        const step = 62 * Math.max(0.62, unit);
        // Mountains inland, woods closer to the shore.
        for (let y = -step; y < h + step; y += step * 0.6)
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
                else if (room(step * 0.42) && next() < 0.62)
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
        return { shores: [shore], standing };
    });
};

/** Lines drawn around the shores, as engravers did, wider and lighter. */
const currents = (sheet: HTMLCanvasElement, shores: Path2D, scale: number) => {
    const layer = document.createElement("canvas");
    layer.width = sheet.width;
    layer.height = sheet.height;
    const pen = layer.getContext("2d");
    if (!pen) return layer;
    pen.scale(scale, scale);
    pen.lineJoin = "round";
    const gaps = [4, 9, 15, 22.5, 31.5, 42];
    for (const [i, gap] of [...gaps.entries()].reverse()) {
        pen.globalCompositeOperation = "source-over";
        pen.strokeStyle = `rgb(43 35 29 / ${0.62 - i * 0.085})`;
        pen.lineWidth = gap * 2;
        pen.stroke(shores);
        pen.globalCompositeOperation = "destination-out";
        pen.strokeStyle = "#000";
        pen.lineWidth = gap * 2 - 1.5;
        pen.stroke(shores);
    }
    return layer;
};

const compass = (pen: Pen, [x, y]: Point, radius: number) => {
    pen.save();
    pen.translate(x, y);
    pen.lineWidth = 0.9;
    for (const r of [0.6, 0.66]) {
        pen.beginPath();
        pen.arc(0, 0, radius * r, 0, Math.PI * 2);
        pen.stroke();
    }
    const star = (from: number, count: number, long: number, wide: number) => {
        for (let i = 0; i < count; i++) {
            pen.save();
            pen.rotate(from + (i / count) * Math.PI * 2);
            const north = from === 0 && i === 0;
            for (const side of [-1, 1]) {
                pen.beginPath();
                pen.moveTo(0, 0);
                pen.lineTo(side * wide * radius, -wide * radius);
                pen.lineTo(0, -long * radius);
                pen.closePath();
                pen.fillStyle = side < 0 ? LAND : north ? RED : INK;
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
    pen.font = `${radius * 0.3}px "Almendra SC", serif`;
    pen.textAlign = "center";
    pen.fillText("N", 0, -radius * 1.09);
    pen.restore();
};

/** The frame, with its scale of degrees. */
const frame = (pen: Pen, w: number, h: number) => {
    const edge = Math.min(w, h) < 600 ? 9 : 16;
    const band = edge < 10 ? 4 : 6;
    pen.fillStyle = LAND;
    pen.beginPath();
    pen.rect(0, 0, w, h);
    pen.rect(
        edge + band,
        edge + band,
        w - 2 * (edge + band),
        h - 2 * (edge + band),
    );
    pen.fill("evenodd");
    pen.fillStyle = INK;
    const scale = (length: number, bar: (at: number, size: number) => void) => {
        const count = 2 * Math.round(length / 90) + 1;
        for (let i = 0; i < count; i += 2)
            bar((i * length) / count, length / count);
    };
    const [iw, ih] = [w - 2 * edge, h - 2 * edge];
    scale(iw, (at, size) => {
        pen.fillRect(edge + at, edge, size, band);
        pen.fillRect(edge + at, h - edge - band, size, band);
    });
    scale(ih, (at, size) => {
        pen.fillRect(edge, edge + at, band, size);
        pen.fillRect(w - edge - band, edge + at, band, size);
    });
    pen.lineWidth = 1;
    pen.strokeRect(edge, edge, iw, ih);
    pen.strokeRect(edge + band, edge + band, iw - 2 * band, ih - 2 * band);
    pen.lineWidth = 0.7;
    const inner = edge + band + 4;
    pen.strokeRect(inner, inner, w - 2 * inner, h - 2 * inner);
};

/** The tooth of the paper. */
const grain = (pen: Pen, w: number, h: number) => {
    const tile = document.createElement("canvas");
    tile.width = tile.height = 256;
    const dots = tile.getContext("2d");
    if (!dots) return;
    const next = random(5);
    const image = dots.createImageData(256, 256);
    for (let i = 0; i < image.data.length; i += 4)
        image.data.set([70, 50, 25, next() * 26], i);
    dots.putImageData(image, 0, 0);
    pen.fillStyle = pen.createPattern(tile, "repeat") ?? "transparent";
    pen.fillRect(0, 0, w, h);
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
    pen.strokeStyle = INK;

    const origin = sheet.getBoundingClientRect();
    const box = (element: Element) => {
        const { left, top, width, height } = element.getBoundingClientRect();
        return { x: left - origin.left, y: top - origin.top, width, height };
    };

    const lands = mainland(w, h, random(21)).map(({ shores, standing }) => ({
        shores: shores.map((shore) => roughen(shore, 0.55, random(8))),
        standing,
    }));
    document
        .querySelectorAll<HTMLElement>("[data-island]")
        .forEach((spot, i) => {
            const island = ISLANDS[spot.dataset.island ?? ""];
            if (!island) return;
            const { x, y, width, height } = box(spot);
            const [cx, cy] = [x + width / 2, y + height / 2];
            const next = random(30 + i);
            const move = ([px, py]: Point): Point => [px + cx, py + cy];
            const { shores, standing } = island(width, next);
            lands.push({
                shores: shores.map((shore) =>
                    roughen(shore.map(move), 0.5, next, true, 3.5),
                ),
                standing: standing.map((one) => ({ ...one, at: move(one.at) })),
            });
        });
    const shores = new Path2D();
    for (const land of lands)
        for (const shore of land.shores) shores.addPath(trace(shore));

    // The sea: a wash, darker where it pools along the shores.
    pen.fillStyle = SEA;
    pen.fillRect(0, 0, w, h);
    pen.strokeStyle = "rgb(96 128 124 / 0.032)";
    for (let width = 130; width > 6; width -= 12) {
        pen.lineWidth = width;
        pen.stroke(shores);
    }

    // The winds, from the compass to the edges.
    const rose = document.querySelector("[data-compass]");
    const lines = document.createElement("canvas");
    lines.width = sheet.width;
    lines.height = sheet.height;
    const thin = lines.getContext("2d");
    const middle = rose && box(rose);
    const heart: Point = middle
        ? [middle.x + middle.width / 2, middle.y + middle.height / 2]
        : [w / 2, h / 2];
    if (!thin) return;
    thin.scale(scale, scale);
    thin.strokeStyle = "rgb(43 35 29 / 0.2)";
    thin.lineWidth = 0.7;
    for (let i = 0; i < 32; i++) {
        const angle = (i / 32) * Math.PI * 2;
        thin.beginPath();
        thin.moveTo(...heart);
        thin.lineTo(
            heart[0] + Math.cos(angle) * (w + h),
            heart[1] + Math.sin(angle) * (w + h),
        );
        thin.stroke();
    }
    thin.setTransform(1, 0, 0, 1, 0, 0);
    thin.drawImage(currents(sheet, shores, scale), 0, 0);
    thin.scale(scale, scale);
    // No line crosses the lettering.
    thin.globalCompositeOperation = "destination-out";
    thin.filter = "blur(6px)";
    document.querySelectorAll("[data-lettering]").forEach((text) => {
        const { x, y, width, height } = box(text);
        thin.beginPath();
        thin.roundRect(x - 8, y, width + 16, height, height / 3);
        thin.fill();
    });
    pen.drawImage(lines, 0, 0, w, h);

    // A few waves, far from the shores and the lettering.
    const taken = [
        ...document.querySelectorAll("[data-lettering], [data-compass]"),
    ].map(box);
    const swell = random(14);
    for (let i = 0; i < (w * h) / 9000; i++) {
        const [x, y] = [swell() * w, swell() * h];
        const written = taken.some(
            (one) =>
                x > one.x - 60 &&
                x < one.x + one.width + 60 &&
                y > one.y - 30 &&
                y < one.y + one.height + 30,
        );
        const ashore = lands.some(({ shores: coast }) =>
            coast.some(
                (shore) =>
                    inside([x, y], shore) ||
                    shore.some(([sx, sy]) => Math.hypot(sx - x, sy - y) < 75),
            ),
        );
        if (written || ashore) continue;
        pen.strokeStyle = "rgb(43 35 29 / 0.5)";
        pen.lineWidth = 0.9;
        pen.beginPath();
        pen.moveTo(x - 13, y);
        pen.quadraticCurveTo(x - 7, y - 7, x, y);
        pen.quadraticCurveTo(x + 7, y - 7, x + 13, y);
        pen.stroke();
    }

    // The land, then what stands on it, from the back to the front.
    pen.fillStyle = LAND;
    pen.fill(shores);
    pen.strokeStyle = INK;
    const nib = random(77);
    for (const { shores: coast, standing } of lands) {
        for (const shore of coast)
            stroke(pen, [...shore, ...shore.slice(0, 1)], 1.5, nib);
        for (const { draw, at, size } of [...standing].sort(
            (a, b) => a.at[1] - b.at[1],
        ))
            draw(pen, at, size, nib);
    }

    if (middle) compass(pen, heart, middle.width / 2);
    frame(pen, w, h);
    grain(pen, w, h);
};
