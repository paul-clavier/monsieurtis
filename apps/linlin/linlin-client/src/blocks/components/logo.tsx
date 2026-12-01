import { Link } from "@tanstack/react-router";

export const Logo = () => (
    <Link to="/" className="brand logo">
        <img
            src="/logo-mark.png"
            alt=""
            width={101}
            height={120}
            className="logo-mark"
            draggable={false}
        />
        <span className="logo-wordmark">Linlin</span>
    </Link>
);
