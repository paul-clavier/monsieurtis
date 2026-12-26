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
        ["1em 'Ranchers'", "italic 1em 'IM Fell English'"].map((font) =>
            document.fonts.load(font),
        ),
    ).then(() => {
        draw();
        // Once the window stops moving; until then the plate is stretched.
        let waiting = 0;
        new ResizeObserver(() => {
            clearTimeout(waiting);
            waiting = window.setTimeout(draw, 120);
        }).observe(sheet);
    });
}
