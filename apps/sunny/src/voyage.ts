/** The ship's route from one island to the other, and the ship on it. */
const SVG = "http://www.w3.org/2000/svg";
const SPEED = 0.0011;

export const startVoyage = (sheet: Element) => {
    const route = document.querySelector<SVGPathElement>("#route");
    const marks = document.querySelector<SVGGElement>("#marks");
    const ship = document.querySelector<HTMLElement>(".ship");
    const ports = [...document.querySelectorAll<HTMLElement>("[data-port]")];
    if (!route || !marks || !ship) return () => undefined;

    const calm = matchMedia("(prefers-reduced-motion: reduce)");
    let at = calm.matches ? 0.5 : 0.2;
    let goal = 0.5;
    let sailedAt = 0;
    let frame = 0;

    const place = () => {
        if (!route.getAttribute("d")) return;
        const length = route.getTotalLength();
        const { x, y } = route.getPointAtLength(at * length);
        ship.style.translate = `${x}px ${y}px`;
    };
    const sail = (now: number) => {
        const passed = Math.min(50, now - sailedAt);
        sailedAt = now;
        at += (goal - at) * (1 - Math.exp(-passed * SPEED));
        place();
        frame = Math.abs(goal - at) > 0.001 ? requestAnimationFrame(sail) : 0;
    };
    const go = (to: number) => {
        goal = to;
        // The bow points to where the ship is going.
        ship.classList.toggle("west", to < at);
        if (calm.matches || frame) return;
        sailedAt = performance.now();
        frame = requestAnimationFrame(sail);
    };

    ports.forEach((port, i) => {
        const link = port.closest("a");
        const near = i === 0 ? 0.16 : 0.84;
        for (const event of ["pointerenter", "focus"])
            link?.addEventListener(event, () => go(near));
    });

    const plot = () => {
        const origin = sheet.getBoundingClientRect();
        const [from, to] = ports.map((port) => {
            const { left, top } = port.getBoundingClientRect();
            return { x: left - origin.left, y: top - origin.top };
        });
        if (!from || !to) return;
        const [dx, dy] = [to.x - from.x, to.y - from.y];
        // It dips south out of the first port and swings into the second.
        const wide = Math.abs(dx) > Math.abs(dy);
        const [a, b] = wide
            ? [
                  [from.x + dx * 0.3, from.y + dx * 0.42],
                  [from.x + dx * 0.62, to.y - dx * 0.12],
              ]
            : [
                  [from.x + dy * 0.5, from.y + dy * 0.4],
                  [to.x - dy * 0.1, from.y + dy * 0.6],
              ];
        route.setAttribute(
            "d",
            `M${from.x} ${from.y}C${a.join(" ")} ${b.join(" ")} ${to.x} ${to.y}`,
        );
        // Each cross has a white one under it, to show on black land.
        marks.replaceChildren(
            ...[from, to].flatMap(({ x, y }) =>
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
        place();
    };
    go(goal);
    return plot;
};
