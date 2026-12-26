/** What stands on the land. Each is drawn from its foot, `size` px wide. */
import { INK, PAPER, type Pen, type Point, type Random } from "./ink";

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

/** Ennies' landmark: a courthouse and its tower, before a sun that never sets. */
export const courthouse: Drawing = (pen, [x, y], size) => {
    const line = size * 0.014 + 1;
    const at = (dx: number, dy: number): Point => [
        x + dx * size,
        y - dy * size,
    ];
    const shape = (points: readonly (readonly [number, number])[]) => {
        const path = new Path2D();
        points.forEach(([dx, dy], i) =>
            i ? path.lineTo(...at(dx, dy)) : path.moveTo(...at(dx, dy)),
        );
        path.closePath();
        return path;
    };
    const paint = (path: Path2D, fill: string, width = line * 1.25) => {
        pen.fillStyle = fill;
        pen.fill(path);
        pen.lineWidth = width;
        pen.stroke(path);
    };
    const shine = (from: Point, bend: Point, to: Point, width = line) => {
        pen.strokeStyle = PAPER;
        pen.lineWidth = width;
        pen.beginPath();
        pen.moveTo(...from);
        pen.quadraticCurveTo(...bend, ...to);
        pen.stroke();
        pen.strokeStyle = INK;
    };

    // The sun, and its rays: one long, one short.
    const [sx, sy] = at(0, 0.66);
    pen.lineWidth = line * 1.4;
    for (let i = 0; i < 20; i++) {
        const angle = (i / 20) * Math.PI * 2;
        const [from, to] = [0.37, i % 2 ? 0.43 : 0.49];
        pen.beginPath();
        pen.moveTo(
            sx + Math.cos(angle) * from * size,
            sy + Math.sin(angle) * from * size,
        );
        pen.lineTo(
            sx + Math.cos(angle) * to * size,
            sy + Math.sin(angle) * to * size,
        );
        pen.stroke();
    }
    const sun = new Path2D();
    sun.arc(sx, sy, size * 0.32, 0, Math.PI * 2);
    paint(sun, PAPER);

    // The wings: a colonnade under a black roof.
    paint(
        shape([
            [-0.44, 0.02],
            [-0.44, 0.27],
            [0.44, 0.27],
            [0.44, 0.02],
        ]),
        PAPER,
    );
    for (const side of [-1, 1]) {
        for (const dx of [0.2, 0.285, 0.37]) {
            const column = new Path2D();
            const [left, top] = at(side * dx - 0.02, 0.27);
            column.roundRect(left, top, size * 0.04, size * 0.25, size * 0.012);
            paint(column, INK, line * 0.5);
        }
        const roof = shape([
            [side * 0.12, 0.27],
            [side * 0.5, 0.27],
            [side * 0.43, 0.37],
            [side * 0.12, 0.37],
        ]);
        paint(roof, INK);
    }
    shine(at(-0.44, 0.3), at(-0.43, 0.33), at(-0.4, 0.345));

    // The tower, that swells a little like all that is drawn here.
    const tower = new Path2D();
    tower.moveTo(...at(-0.16, 0));
    tower.quadraticCurveTo(...at(-0.185, 0.3), ...at(-0.15, 0.62));
    tower.lineTo(...at(0.15, 0.62));
    tower.quadraticCurveTo(...at(0.185, 0.3), ...at(0.16, 0));
    tower.closePath();
    paint(tower, PAPER);
    // Its shade, on the east side.
    pen.save();
    pen.clip(tower);
    pen.fillStyle = INK;
    pen.beginPath();
    pen.moveTo(...at(0.115, 0.62));
    pen.quadraticCurveTo(...at(0.14, 0.3), ...at(0.11, 0));
    pen.lineTo(...at(0.3, 0));
    pen.lineTo(...at(0.3, 0.62));
    pen.fill();
    pen.restore();
    pen.stroke(tower);

    const spire = new Path2D();
    spire.moveTo(...at(-0.21, 0.61));
    spire.quadraticCurveTo(...at(-0.05, 0.72), ...at(0, 1.04));
    spire.quadraticCurveTo(...at(0.05, 0.72), ...at(0.21, 0.61));
    spire.quadraticCurveTo(...at(0, 0.56), ...at(-0.21, 0.61));
    paint(spire, INK);
    shine(at(-0.12, 0.665), at(-0.055, 0.73), at(-0.035, 0.82), line * 1.2);

    // A round window, with the scales in it.
    const [wx, wy] = at(-0.015, 0.45);
    const r = size * 0.085;
    const window = new Path2D();
    window.arc(wx, wy, r, 0, Math.PI * 2);
    paint(window, PAPER);
    pen.lineWidth = line * 0.9;
    pen.beginPath();
    pen.moveTo(wx, wy - r * 0.62);
    pen.lineTo(wx, wy + r * 0.6);
    pen.moveTo(wx - r * 0.55, wy - r * 0.38);
    pen.lineTo(wx + r * 0.55, wy - r * 0.38);
    pen.stroke();
    pen.fillStyle = INK;
    for (const side of [-1, 1]) {
        pen.beginPath();
        pen.arc(wx + side * r * 0.52, wy + r * 0.02, r * 0.26, 0, Math.PI);
        pen.fill();
    }

    // The door, and the steps up to it.
    const door = new Path2D();
    const [left, foot] = at(-0.08, 0);
    door.moveTo(left, foot);
    door.lineTo(left, foot - size * 0.15);
    door.arc(left + size * 0.065, foot - size * 0.15, size * 0.065, Math.PI, 0);
    door.lineTo(left + size * 0.13, foot);
    door.closePath();
    paint(door, INK);
    shine(at(-0.055, 0.05), at(-0.058, 0.12), at(-0.05, 0.165));
    for (const [half, dy] of [
        [0.47, 0],
        [0.51, -0.035],
        [0.55, -0.07],
    ] as const) {
        const step = new Path2D();
        const [stepX, stepY] = at(-half, dy + 0.02);
        step.roundRect(
            stepX,
            stepY,
            half * 2 * size,
            size * 0.035,
            size * 0.01,
        );
        paint(step, PAPER, line);
    }
};

/** Hawkeye's landmark: a tennis ball with the eye of a hawk, behind the net. */
export const hawkeye: Drawing = (pen, [x, y], size) => {
    const line = size * 0.014 + 1;
    const at = (dx: number, dy: number): Point => [
        x + dx * size,
        y - dy * size,
    ];

    // The lines of the court, around the net.
    pen.lineWidth = line;
    pen.beginPath();
    pen.moveTo(...at(-0.4, 0.13));
    pen.lineTo(...at(-0.46, -0.1));
    pen.lineTo(...at(0.46, -0.1));
    pen.lineTo(...at(0.4, 0.13));
    pen.moveTo(...at(0, 0));
    pen.lineTo(...at(0, -0.1));
    pen.stroke();

    // The ball, with its shade on the east side.
    const r = size * 0.36;
    const [cx, cy] = at(0, 0.44);
    const ball = new Path2D();
    ball.arc(cx, cy, r, 0, Math.PI * 2);
    pen.fillStyle = PAPER;
    pen.fill(ball);
    pen.save();
    pen.clip(ball);
    pen.fillStyle = INK;
    pen.beginPath();
    pen.rect(cx - r * 2, cy - r * 2, r * 4, r * 4);
    pen.arc(cx - r * 0.13, cy - r * 0.08, r * 0.98, 0, Math.PI * 2);
    pen.fill("evenodd");
    // The seam: one curve above the eye, one under it.
    for (const side of [-1, 1]) {
        const seam = new Path2D();
        seam.arc(cx, cy + side * r * 1.42, r * 0.92, 0, Math.PI * 2);
        pen.strokeStyle = INK;
        pen.lineWidth = line * 4.4;
        pen.stroke(seam);
        pen.strokeStyle = PAPER;
        pen.lineWidth = line * 2;
        pen.stroke(seam);
    }
    pen.restore();
    pen.strokeStyle = INK;
    pen.lineWidth = line * 1.7;
    pen.stroke(ball);

    // The eye, under a brow that frowns.
    const eye = new Path2D();
    eye.moveTo(cx - r * 0.72, cy - r * 0.2);
    eye.quadraticCurveTo(cx, cy - r * 0.34, cx + r * 0.7, cy + r * 0.16);
    eye.quadraticCurveTo(
        cx - r * 0.2,
        cy + r * 0.72,
        cx - r * 0.72,
        cy - r * 0.2,
    );
    pen.fillStyle = PAPER;
    pen.fill(eye);
    pen.save();
    pen.clip(eye);
    const [ix, iy] = [cx - r * 0.08, cy + r * 0.04];
    pen.lineWidth = line;
    pen.beginPath();
    pen.arc(ix, iy, r * 0.29, 0, Math.PI * 2);
    pen.stroke();
    pen.fillStyle = INK;
    pen.beginPath();
    pen.arc(ix, iy, r * 0.2, 0, Math.PI * 2);
    pen.fill();
    pen.fillStyle = PAPER;
    pen.beginPath();
    pen.arc(ix - r * 0.07, iy - r * 0.05, r * 0.06, 0, Math.PI * 2);
    pen.fill();
    pen.restore();
    pen.lineWidth = line * 1.3;
    pen.stroke(eye);
    pen.fillStyle = INK;
    pen.beginPath();
    pen.moveTo(cx - r * 0.88, cy - r * 0.42);
    pen.quadraticCurveTo(
        cx + r * 0.1,
        cy - r * 0.52,
        cx + r * 0.78,
        cy + r * 0.2,
    );
    pen.quadraticCurveTo(cx, cy - r * 0.24, cx - r * 0.88, cy - r * 0.42);
    pen.fill();
    pen.stroke();

    // The net, that sags in the middle.
    const [half, tall, sag] = [0.45, 0.15, 0.025];
    const top = (dx: number) => tall - sag * (1 - (dx / half) ** 2);
    const net = new Path2D();
    net.moveTo(...at(-half, 0));
    net.lineTo(...at(-half, tall));
    net.quadraticCurveTo(...at(0, tall - sag * 2), ...at(half, tall));
    net.lineTo(...at(half, 0));
    net.closePath();
    pen.fillStyle = PAPER;
    pen.fill(net);
    pen.lineWidth = line * 0.6;
    pen.beginPath();
    for (let i = 1; i < 18; i++) {
        const dx = -half + (i / 18) * half * 2;
        pen.moveTo(...at(dx, 0));
        pen.lineTo(...at(dx, top(dx)));
    }
    for (const dy of [0.035, 0.07]) {
        pen.moveTo(...at(-half, dy));
        pen.lineTo(...at(half, dy));
    }
    pen.stroke();
    pen.lineWidth = line;
    pen.stroke(net);
    // Its white band, between two black posts.
    for (const [color, width] of [
        [INK, 4.4],
        [PAPER, 2.4],
    ] as const) {
        pen.strokeStyle = color;
        pen.lineWidth = line * width;
        pen.beginPath();
        pen.moveTo(...at(-half, tall));
        pen.quadraticCurveTo(...at(0, tall - sag * 2), ...at(half, tall));
        pen.stroke();
    }
    pen.strokeStyle = INK;
    pen.lineWidth = line * 3;
    pen.beginPath();
    for (const side of [-half, half]) {
        pen.moveTo(...at(side, -0.01));
        pen.lineTo(...at(side, tall + 0.025));
    }
    pen.stroke();
};
