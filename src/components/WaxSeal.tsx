import { waxSeals } from "../types";

export function WaxSeal({
  wax = "fleur",
  size = 64,
  className = "",
}: {
  wax?: string;
  size?: number;
  className?: string;
}) {
  const item = waxSeals.find((w) => w.id === wax) ?? waxSeals[0];
  return (
    <span
      className={"waxMedallion " + className}
      style={
        {
          width: size,
          height: size,
          "--wax-bg": item.bg,
          "--wax-rim": item.rim,
          "--wax-ink": item.ink,
        } as React.CSSProperties
      }
      aria-hidden="true"
    >
      <svg viewBox="0 0 64 64" width={size} height={size}>
        <circle
          cx="32"
          cy="32"
          r="24"
          fill="none"
          stroke="currentColor"
          strokeOpacity="0.45"
          strokeWidth="1.2"
        />
        {item.id === "olive" ? (
          <g
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
          >
            <path d="M22 44 C28 36, 36 28, 44 19" />
            <ellipse
              cx="26"
              cy="31"
              rx="4.2"
              ry="2.2"
              transform="rotate(-38 26 31)"
              fill="currentColor"
              fillOpacity="0.35"
            />
            <ellipse
              cx="34"
              cy="24"
              rx="4"
              ry="2.1"
              transform="rotate(-42 34 24)"
              fill="currentColor"
              fillOpacity="0.35"
            />
            <ellipse
              cx="36"
              cy="35"
              rx="4.2"
              ry="2.2"
              transform="rotate(28 36 35)"
              fill="currentColor"
              fillOpacity="0.35"
            />
            <ellipse
              cx="28"
              cy="41"
              rx="3.8"
              ry="2"
              transform="rotate(24 28 41)"
              fill="currentColor"
              fillOpacity="0.35"
            />
          </g>
        ) : item.id === "camellia" ? (
          <g
            fill="currentColor"
            fillOpacity="0.28"
            stroke="currentColor"
            strokeWidth="1.5"
          >
            <circle cx="32" cy="23" r="6.2" />
            <circle cx="40.5" cy="29.5" r="6.2" />
            <circle cx="37.2" cy="39.5" r="6.2" />
            <circle cx="26.8" cy="39.5" r="6.2" />
            <circle cx="23.5" cy="29.5" r="6.2" />
            <circle
              cx="32"
              cy="32"
              r="4.2"
              fill="currentColor"
              fillOpacity="0.85"
            />
          </g>
        ) : item.id === "moon" ? (
          <g fill="currentColor">
            <path d="M35 19 A13 13 0 1 0 44 41 A10 10 0 1 1 35 19 Z" />
            <path d="M42 22 L43.4 25.5 L47 26.8 L43.4 28.2 L42 31.8 L40.6 28.2 L37 26.8 L40.6 25.5 Z" />
            <circle cx="23" cy="24" r="1.4" />
          </g>
        ) : item.id === "snow" ? (
          <g
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            fill="none"
          >
            <path d="M32 16 V48 M18 24 L46 40 M46 24 L18 40" />
            <path d="M28 20 L32 23 L36 20 M28 44 L32 41 L36 44" />
            <path d="M21 28 L25 27 L24 23 M43 36 L39 37 L40 41" />
            <path d="M40 23 L39 27 L43 28 M24 41 L25 37 L21 36" />
          </g>
        ) : item.id === "compass" ? (
          <g fill="currentColor" stroke="currentColor" strokeWidth="1.2">
            <polygon
              points="32,16 35.5,28.5 48,32 35.5,35.5 32,48 28.5,35.5 16,32 28.5,28.5"
              fillOpacity="0.35"
            />
            <polygon points="32,16 34.5,32 32,48 29.5,32" />
            <circle cx="32" cy="32" r="3" />
          </g>
        ) : (
          <text
            x="32"
            y="41"
            textAnchor="middle"
            fill="currentColor"
            fontSize="28"
            fontFamily="Georgia, serif"
          >
            ❦
          </text>
        )}
      </svg>
    </span>
  );
}
