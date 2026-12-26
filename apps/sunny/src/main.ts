import { drawChart } from "./chart";
import { startVoyage } from "./voyage";

const sheet = document.querySelector<HTMLCanvasElement>("#chart");
if (sheet) {
    const plot = startVoyage(sheet);
    const draw = () => {
        plot();
        drawChart(sheet);
    };
    // The lettering decides where the lines stop: it has to be there first.
    void Promise.allSettled(
        ["1em 'Almendra SC'", "italic 1em 'IM Fell English'"].map((font) =>
            document.fonts.load(font),
        ),
    ).then(() => {
        let waiting = 0;
        new ResizeObserver(() => {
            cancelAnimationFrame(waiting);
            waiting = requestAnimationFrame(draw);
        }).observe(sheet);
    });
}
