/** The ship's route from one island to the next, and the ship on it. */
const SVG = "http://www.w3.org/2000/svg";
const SPEED = 0.0011;
/** How far from a port the ship waits, as a part of the leg. */
const OFFSHORE = 0.16;

interface Spot {
    x: number;
    y: number;
}

/** It dips south out of the first port and swings into the second. */
const leg = (from: Spot, to: Spot): string => {
    const [dx, dy] = [to.x - from.x, to.y - from.y];
    const wide = Math.abs(dx) > Math.abs(dy);
    // Going down, it swings out on the side where the next island is.
    const side = Math.sign(dx) || 1;
    const [a, b] = wide
        ? [
              [from.x + dx * 0.3, from.y + dx * 0.42],
              [from.x + dx * 0.62, to.y - dx * 0.12],
          ]
        : [
              [from.x + side * dy * 0.5, from.y + dy * 0.4],
              [to.x - side * dy * 0.1, from.y + dy * 0.6],
          ];
    return `M${from.x} ${from.y}C${a.join(" ")} ${b.join(" ")} ${to.x} ${to.y}`;
};

const lengthOf = (path: string): number => {
    const element = document.createElementNS(SVG, "path");
    element.setAttribute("d", path);
    return element.getTotalLength();
};

export const startVoyage = (sheet: Element) => {
    const route = document.querySelector<SVGPathElement>("#route");
    const marks = document.querySelector<SVGGElement>("#marks");
    const ship = document.querySelector<HTMLElement>(".ship");
    const islands = [...document.querySelectorAll<HTMLElement>(".place")];
    if (!route || !marks || !ship) return () => undefined;

    const calm = matchMedia("(prefers-reduced-motion: reduce)");
    /** Where the ship waits by each island, from 0 to 1 on the route. */
    let stops: number[] = [];
    /** The island it goes to, or none: then it is at sea on the first leg. */
    let heading: number | null = null;
    let rest = 0.5;
    let at = 0;
    let sailedAt = 0;
    let frame = 0;

    const goal = () => (heading === null ? rest : (stops[heading] ?? rest));
    const place = () => {
        if (!route.getAttribute("d")) return;
        const length = route.getTotalLength();
        const { x, y } = route.getPointAtLength(at * length);
        ship.style.translate = `${x}px ${y}px`;
    };
    const sail = (now: number) => {
        const passed = Math.min(50, now - sailedAt);
        sailedAt = now;
        at += (goal() - at) * (1 - Math.exp(-passed * SPEED));
        place();
        frame = Math.abs(goal() - at) > 0.001 ? requestAnimationFrame(sail) : 0;
    };
    const go = () => {
        // The bow points to where the ship is going.
        ship.classList.toggle("west", goal() < at);
        if (calm.matches || frame) return;
        sailedAt = performance.now();
        frame = requestAnimationFrame(sail);
    };

    islands.forEach((island, i) => {
        for (const event of ["pointerenter", "focus"])
            island.addEventListener(event, () => {
                heading = i;
                go();
            });
    });

    let sailing = false;
    return () => {
        const origin = sheet.getBoundingClientRect();
        const spot = (element: Element): Spot => {
            const { left, top } = element.getBoundingClientRect();
            return { x: left - origin.left, y: top - origin.top };
        };
        const ports = islands.map((island) => {
            const arrive = island.querySelector("[data-port]") ?? island;
            const depart = island.querySelector("[data-depart]") ?? arrive;
            return { arrive: spot(arrive), depart: spot(depart) };
        });
        const legs = ports.slice(1).flatMap(({ arrive }, i) => {
            const from = ports[i];
            return from ? [leg(from.depart, arrive)] : [];
        });
        if (!legs.length) return;
        route.setAttribute("d", legs.join(""));

        const lengths = legs.map(lengthOf);
        const total = lengths.reduce((sum, length) => sum + length, 0);
        let sailed = 0;
        const ends = lengths.map((length) => (sailed += length));
        stops = ports.map((_, i) => {
            const before = lengths[i - 1];
            return before === undefined
                ? ((lengths[0] ?? 0) * OFFSHORE) / total
                : ((ends[i - 1] ?? 0) - before * OFFSHORE) / total;
        });
        rest = (lengths[0] ?? 0) / 2 / total;

        // Each cross has a white one under it, to show on black land.
        marks.replaceChildren(
            ...ports
                .flatMap(({ arrive, depart }) =>
                    arrive.x === depart.x && arrive.y === depart.y
                        ? [arrive]
                        : [arrive, depart],
                )
                .flatMap(({ x, y }) =>
                    ["clear", ""].map((name) => {
                        const cross = document.createElementNS(SVG, "path");
                        cross.setAttribute("class", name);
                        cross.setAttribute(
                            "d",
                            `M${x - 7} ${y - 6}q7 5 14 12M${x + 7} ${y - 7}q-8 6-14 14`,
                        );
                        return cross;
                    }),
                ),
        );
        if (!sailing) {
            sailing = true;
            at = calm.matches ? rest : (stops[0] ?? 0);
            go();
        }
        place();
    };
};
