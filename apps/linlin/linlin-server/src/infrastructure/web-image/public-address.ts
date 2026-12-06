import { isIP } from "node:net";

/** IPv4 ranges that are not the public internet (RFC 6890 and friends). */
const PRIVATE_V4: [number, number][] = [
    [0x00000000, 8], // "this" network
    [0x0a000000, 8], // private
    [0x64400000, 10], // carrier-grade NAT
    [0x7f000000, 8], // loopback
    [0xa9fe0000, 16], // link-local, cloud metadata
    [0xac100000, 12], // private
    [0xc0000000, 24], // IETF protocol assignments
    [0xc0000200, 24], // documentation
    [0xc0a80000, 16], // private
    [0xc6120000, 15], // benchmarking
    [0xc6336400, 24], // documentation
    [0xcb007100, 24], // documentation
    [0xe0000000, 4], // multicast
    [0xf0000000, 4], // reserved, broadcast
];

const v4Number = (ip: string): number =>
    ip.split(".").reduce((n, octet) => n * 256 + Number(octet), 0);

const isPublicV4 = (ip: string): boolean => {
    const n = v4Number(ip);
    return PRIVATE_V4.every(([base, bits]) => {
        const size = 2 ** (32 - bits);
        return Math.floor(n / size) !== Math.floor(base / size);
    });
};

/** The 8 groups of an IPv6 address, as numbers. */
const v6Groups = (ip: string): number[] => {
    let address = ip.toLowerCase().split("%")[0] ?? "";
    const v4Tail = /(\d+\.\d+\.\d+\.\d+)$/.exec(address)?.[1];
    if (v4Tail) {
        const n = v4Number(v4Tail);
        address = address.replace(
            v4Tail,
            `${Math.floor(n / 65536).toString(16)}:${(n % 65536).toString(16)}`,
        );
    }
    const [head = "", tail] = address.split("::");
    const left = head ? head.split(":") : [];
    const right = tail ? tail.split(":") : [];
    const middle: string[] =
        tail === undefined
            ? []
            : Array<string>(8 - left.length - right.length).fill("0");
    return [...left, ...middle, ...right].map((group) => parseInt(group, 16));
};

const isPublicV6 = (ip: string): boolean => {
    const g = v6Groups(ip);
    if (g.length !== 8 || g.some((n) => Number.isNaN(n))) return false;
    const [a = 0, b = 0, , , , f = 0, h7 = 0, h8 = 0] = g;
    const embeddedV4 = `${h7 >> 8}.${h7 & 255}.${h8 >> 8}.${h8 & 255}`;
    // ::, ::1 and IPv4-compatible (::a.b.c.d)
    if (g.slice(0, 6).every((n) => n === 0)) return false;
    // IPv4-mapped (::ffff:a.b.c.d): judged as the IPv4 address.
    if (g.slice(0, 5).every((n) => n === 0) && f === 0xffff) {
        return isPublicV4(embeddedV4);
    }
    if (a === 0x64 && b === 0xff9b) return false; // NAT64
    if ((a & 0xfe00) === 0xfc00) return false; // unique local
    if ((a & 0xffc0) === 0xfe80) return false; // link-local
    if ((a & 0xff00) === 0xff00) return false; // multicast
    if (a === 0x2001 && b === 0x0db8) return false; // documentation
    return true;
};

/** Whether `ip` is an address on the public internet. */
export const isPublicAddress = (ip: string): boolean => {
    switch (isIP(ip)) {
        case 4:
            return isPublicV4(ip);
        case 6:
            return isPublicV6(ip);
        default:
            return false;
    }
};
