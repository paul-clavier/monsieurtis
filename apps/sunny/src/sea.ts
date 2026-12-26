/**
 * The sea and its sky, drawn like a cel of the anime: flat tones, ink-less
 * foam, clouds piled on the horizon. Without WebGL, the page's gradient stays.
 */
const VERTEX = `
attribute vec2 at;
void main() { gl_Position = vec4(at, 0.0, 1.0); }`;

const FRAGMENT = `
precision highp float;
uniform vec2 size;
uniform float time;
uniform float horizon;

float hash(vec2 p) {
    p = fract(p * vec2(123.34, 345.45));
    p += dot(p, p + 34.345);
    return fract(p.x * p.y);
}
float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x),
               mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
float fbm(vec2 p) {
    float sum = 0.0, weight = 0.5;
    for (int i = 0; i < 4; i++) {
        sum += weight * noise(p);
        p = mat2(1.6, 1.2, -1.2, 1.6) * p;
        weight *= 0.5;
    }
    return sum;
}

/* How deep inside a bank of cumulus p is: round heads, one next to the other. */
float cloud(vec2 p, float scale, float seed) {
    float deep = -1.0;
    float x = p.x * scale;
    for (int i = -2; i <= 2; i++) {
        float cell = floor(x) + float(i);
        float r = hash(vec2(cell, seed));
        float pile = noise(vec2(cell * 0.23, seed + 7.0));
        float radius = 0.45 + 0.5 * r;
        vec2 middle = vec2(cell + 0.5, pile * pile * 3.4 - 0.55 + 0.5 * r);
        vec2 d = vec2(x, p.y * scale) - middle;
        /* Under its head, a cloud goes down to the sea. */
        if (d.y < 0.0) d.y *= 0.25;
        /* Smaller heads all around, like a cauliflower. */
        radius *= 0.86 + 0.17 * abs(sin(atan(d.y, d.x) * 3.0 + r * 6.0));
        deep = max(deep, radius - length(d));
    }
    return deep;
}

vec3 sky(vec2 p) {
    vec3 color = mix(vec3(0.62, 0.88, 0.98), vec3(0.07, 0.47, 0.84),
                     smoothstep(0.0, 0.62, p.y));
    float haze = fbm(vec2(p.x * 1.3 + time * 0.006, p.y * 7.0));
    color = mix(color, vec3(0.93, 0.98, 1.0), 0.55 * smoothstep(0.58, 0.72, haze) * smoothstep(0.2, 0.45, p.y));

    float far = cloud(p + vec2(time * 0.0025, 0.03), 9.0, 3.0);
    color = mix(color, vec3(0.80, 0.93, 0.99), smoothstep(0.0, 0.02, far));

    vec2 q = p + vec2(time * 0.005, 0.0);
    q += 0.012 * (vec2(noise(q * 26.0), noise(q * 26.0 + 9.0)) - 0.5);
    float near = cloud(q, 5.2, 11.0);
    if (near > 0.0) {
        /* Lit from the upper left, in three flat tones. */
        float lit = near - cloud(q + vec2(-0.022, 0.03), 5.2, 11.0);
        vec3 tone = vec3(1.0);
        tone = mix(tone, vec3(0.86, 0.94, 0.99), smoothstep(0.10, 0.09, lit));
        tone = mix(tone, vec3(0.76, 0.89, 0.97), smoothstep(-0.02, -0.03, lit) * smoothstep(0.13, 0.15, near));
        color = mix(color, tone, smoothstep(0.0, 0.025, near));
    }
    return color;
}

vec3 sea(vec2 p) {
    /* From the horizon to the shore: far waves are thin, near ones are wide. */
    float below = -p.y;
    float depth = 0.16 / (below + 0.012);
    vec2 at = vec2(p.x * depth * 5.0, depth * 5.0 + time * 0.42);
    at.x += 0.6 * sin(at.y * 0.8 + time * 0.3);
    float near = smoothstep(0.0, 0.5, below);

    float swell = sin(at.y * 2.3 + 2.6 * noise(at * 0.55 + time * 0.08));
    float chop = fbm(at * vec2(0.9, 1.7) + vec2(time * 0.10, 0.0));
    float height = 0.45 * swell + 1.5 * (chop - 0.5);

    vec3 color = mix(vec3(0.10, 0.58, 0.83), vec3(0.02, 0.33, 0.66), near);
    color = mix(color, vec3(0.02, 0.25, 0.55), 0.75 * step(height, -0.32));
    color = mix(color, vec3(0.09, 0.62, 0.82), 0.8 * step(0.22, height));
    color = mix(color, vec3(0.32, 0.82, 0.90), 0.85 * step(0.46, height));

    /* Foam: threads where two waves meet, and crests. */
    float thread = abs(fbm(at * vec2(1.1, 2.0) + vec2(-time * 0.07, time * 0.05)) - 0.5);
    float wide = mix(0.004, 0.016, near);
    float foam = smoothstep(wide, wide * 0.4, thread) * step(0.0, height);
    foam = max(foam, step(0.63, height));
    color = mix(color, vec3(0.97, 1.0, 1.0), foam * mix(0.65, 1.0, near));

    /* The light of the sky, close to the horizon. */
    return mix(vec3(0.66, 0.89, 0.97), color, smoothstep(0.0, 0.035, below));
}

void main() {
    vec2 p = vec2(gl_FragCoord.x / size.y, gl_FragCoord.y / size.y - horizon);
    gl_FragColor = vec4(p.y > 0.0 ? sky(p) : sea(p), 1.0);
}`;

const compile = (gl: WebGLRenderingContext): WebGLProgram | null => {
    const program = gl.createProgram();
    for (const [type, source] of [
        [gl.VERTEX_SHADER, VERTEX],
        [gl.FRAGMENT_SHADER, FRAGMENT],
    ] as const) {
        const shader = gl.createShader(type);
        if (!shader) return null;
        gl.shaderSource(shader, source);
        gl.compileShader(shader);
        gl.attachShader(program, shader);
    }
    gl.linkProgram(program);
    if (gl.getProgramParameter(program, gl.LINK_STATUS)) return program;
    console.error(
        gl.getProgramInfoLog(program),
        ...(gl.getAttachedShaders(program) ?? []).map((shader) =>
            gl.getShaderInfoLog(shader),
        ),
    );
    return null;
};

/** Enough for flat tones, and kind to the battery. */
const MAX_PIXELS = 1_600_000;
const FRAME_MS = 1000 / 30;

const start = (canvas: HTMLCanvasElement) => {
    const gl = canvas.getContext("webgl", { antialias: false });
    const program = gl && compile(gl);
    if (!program) return canvas.remove();

    gl.useProgram(program);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    // One triangle, larger than the screen.
    const corners = new Float32Array([-1, -1, 3, -1, -1, 3]);
    gl.bufferData(gl.ARRAY_BUFFER, corners, gl.STATIC_DRAW);
    const at = gl.getAttribLocation(program, "at");
    gl.enableVertexAttribArray(at);
    gl.vertexAttribPointer(at, 2, gl.FLOAT, false, 0, 0);
    const [size, time, horizon] = ["size", "time", "horizon"].map((name) =>
        gl.getUniformLocation(program, name),
    ) as [WebGLUniformLocation, WebGLUniformLocation, WebGLUniformLocation];

    const ship = document.querySelector<HTMLElement>(".ship");
    const calm = matchMedia("(prefers-reduced-motion: reduce)");
    let drawnAt = -Infinity;

    const draw = (now: number) => {
        gl.uniform1f(time, 40 + now / 1000);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        drawnAt = now;
    };
    const resize = () => {
        const { clientWidth: width, clientHeight: height } = canvas;
        const scale = Math.min(
            devicePixelRatio,
            Math.sqrt(MAX_PIXELS / (width * height)),
        );
        canvas.width = Math.round(width * scale);
        canvas.height = Math.round(height * scale);
        gl.viewport(0, 0, canvas.width, canvas.height);
        gl.uniform2f(size, canvas.width, canvas.height);
        gl.uniform1f(horizon, 1 - (ship?.offsetTop ?? height / 2) / height);
        draw(calm.matches ? 0 : performance.now());
    };
    const loop = (now: number) => {
        if (!calm.matches && now - drawnAt >= FRAME_MS - 2) draw(now);
        requestAnimationFrame(loop);
    };
    new ResizeObserver(resize).observe(canvas);
    canvas.addEventListener("webglcontextlost", () => canvas.remove());
    requestAnimationFrame(loop);
};

const canvas = document.querySelector<HTMLCanvasElement>("#sea");
if (canvas) start(canvas);
