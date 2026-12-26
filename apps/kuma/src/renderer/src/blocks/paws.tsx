import { cn } from "@monsieurtis/ui/lib/utils";
import type { CSSProperties } from "react";
import "./paws.css";

/** Kuma's logo: a tall pad, and four small toes spread wide. */
export const PawLogo = ({ className }: { className?: string }) => (
    <svg
        viewBox="0 0 32 32"
        fill="currentColor"
        aria-hidden
        className={cn("size-6 shrink-0", className)}
    >
        <path d="M15.6 12.2c3.9 0 6.7 2.9 6.9 7 .2 4.9-2.3 10.3-6.8 10.3S8.7 24.3 8.8 19.4c.1-4.2 2.9-7.2 6.8-7.2Z" />
        <ellipse
            cx="4.6"
            cy="14.6"
            rx="2.8"
            ry="3.4"
            transform="rotate(-28 4.6 14.6)"
        />
        <ellipse
            cx="10.7"
            cy="6.3"
            rx="2.9"
            ry="3.6"
            transform="rotate(-20 10.7 6.3)"
        />
        <ellipse
            cx="20.4"
            cy="6.2"
            rx="2.9"
            ry="3.6"
            transform="rotate(16 20.4 6.2)"
        />
        <ellipse
            cx="27.3"
            cy="14"
            rx="2.8"
            ry="3.4"
            transform="rotate(24 27.3 14)"
        />
    </svg>
);

/** The prints, as [x, y, radius]: the big spot, then those around it. */
const PRINTS = [
    [
        [17, 29, 6.5],
        [4, 22, 3],
        [22.5, 17.5, 2.7],
        [11.5, 42, 3.5],
        [25.5, 39.5, 2.5],
    ],
    [
        [49, 21, 6.5],
        [46, 5, 3.3],
        [38, 12, 3],
        [58, 29, 3],
        [46, 33.5, 2.6],
    ],
    [
        [81, 28, 6],
        [71, 13.5, 3],
        [87.5, 19.5, 2.6],
        [93.5, 32, 3.4],
        [82, 41, 3],
        [92, 43, 4],
    ],
] as const;

/** Spots walking by while the model works. */
export const ThinkingPaws = ({ className }: { className?: string }) => (
    <svg
        viewBox="0 0 98 48"
        fill="currentColor"
        role="status"
        aria-label="Thinking"
        className={cn("h-6 w-auto shrink-0", className)}
    >
        {PRINTS.map((print, step) =>
            print.map(([cx, cy, r], spot) => (
                <circle
                    key={`${step}-${spot}`}
                    className="paw-spot"
                    cx={cx}
                    cy={cy}
                    r={r}
                    style={{ "--at": step * 450 + spot * 60 } as CSSProperties}
                />
            )),
        )}
    </svg>
);
