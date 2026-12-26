/**
 * A courthouse above the falls, before a sun that never sets: Enies Lobby, where
 * the name comes from. Same drawing as public/favicon.svg.
 */
export const Logo = ({ className }: { className?: string }) => (
    <svg viewBox="0 0 32 32" className={className} aria-hidden>
        <rect width="32" height="32" rx="7" fill="#0a4a9e" />
        <circle cx="16" cy="13" r="9.500" fill="#ffd25e" />
        <path
            d="M16 4l3.500 6v5H24v6h3.500v3.500h-23V21H8v-6h4.500v-5z"
            fill="#fff"
        />
        <path d="M14.500 21v-3.500a1.500 1.500 0 0 1 3 0V21z" fill="#0a4a9e" />
        <path
            d="M7 24.500h3V29H7zM14.500 24.500h3V29h-3zM22 24.500h3V29h-3z"
            fill="#8cc4ff"
        />
    </svg>
);
