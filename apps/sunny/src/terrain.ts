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

/** The seam of a tennis ball, `size` px wide: two white curves. */
export const seam: Drawing = (pen, [x, y], size) => {
    const r = size / 2;
    pen.save();
    pen.beginPath();
    pen.arc(x, y, r, 0, Math.PI * 2);
    pen.clip();
    pen.strokeStyle = PAPER;
    pen.lineWidth = size * 0.055;
    // Tilted, to leave the light its corner.
    for (const side of [-1, 1]) {
        pen.beginPath();
        pen.arc(
            x + side * r * 0.98,
            y - side * r * 0.98,
            r * 0.92,
            0,
            Math.PI * 2,
        );
        pen.stroke();
    }
    pen.restore();
};
