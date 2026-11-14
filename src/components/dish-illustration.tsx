import type { Recipe } from "@/features/recipes/types";

// 네트워크 요청 없이 표시되는 가벼운 SVG 일러스트입니다.
export function DishIllustration({
  kind,
  className = "",
}: {
  kind: Recipe["illustration"];
  className?: string;
}) {
  return (
    <svg
      viewBox="0 0 360 280"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <ellipse
        cx="184"
        cy="242"
        rx="122"
        ry="16"
        fill="#493a23"
        opacity=".09"
      />
      <circle cx="180" cy="137" r="119" fill="#faf8ed" />
      <circle cx="180" cy="137" r="105" stroke="#dedbcf" strokeWidth="2" />
      <circle cx="180" cy="137" r="93" fill="#efecdf" />
      {kind === "rice" && (
        <>
          <path
            d="M96 155C91 109 123 66 178 66s89 42 86 88c-2 34-168 39-168 1Z"
            fill="#d87938"
          />
          {Array.from({ length: 42 }, (_, i) => (
            <rect
              key={i}
              x={108 + ((i * 29) % 134)}
              y={85 + ((i * 19) % 81)}
              width="9"
              height="4"
              rx="2"
              transform={`rotate(${i * 23} ${108 + ((i * 29) % 134)} ${85 + ((i * 19) % 81)})`}
              fill={i % 3 === 0 ? "#f1b66a" : "#b7562b"}
            />
          ))}
          <path
            d="M147 85c11-14 22-16 37-10 18-7 41 4 39 22 18 16 8 41-12 44-10 19-40 17-48 4-24 3-39-24-25-40-5-6 0-15 9-20Z"
            fill="#fffaf0"
          />
          <circle cx="181" cy="108" r="24" fill="#efa82f" />
          <circle cx="174" cy="100" r="7" fill="#f8c558" />
          {[0, 1, 2, 3, 4, 5].map((n) => (
            <ellipse
              key={n}
              cx={125 + n * 20}
              cy={156 + (n % 2) * 10}
              rx="6"
              ry="3"
              fill="#46713a"
              transform={`rotate(-25 ${125 + n * 20} 156)`}
            />
          ))}
        </>
      )}
      {kind === "pasta" && (
        <>
          <ellipse cx="180" cy="140" rx="79" ry="67" fill="#d99b42" />
          {Array.from({ length: 12 }, (_, i) => (
            <path
              key={i}
              d={`M${117 + i * 4} ${113 + i * 5}c65-70 133 45 37 56s-49-91 41-55c51 22-12 74-41 41`}
              stroke={i % 2 ? "#f2cc75" : "#e7b55c"}
              strokeWidth="4"
              strokeLinecap="round"
            />
          ))}
          <circle cx="133" cy="132" r="14" fill="#c44e32" />
          <circle cx="219" cy="159" r="12" fill="#ca5032" />
          <circle cx="206" cy="102" r="10" fill="#ce5938" />
          <path
            d="M177 122c-39-32-26-51 7-25 22-27 41-16 12 17Z"
            fill="#527947"
          />
          <path d="m184 99 4 29" stroke="#365e32" strokeWidth="2" />
        </>
      )}
      {kind === "salad" && (
        <>
          {Array.from({ length: 11 }, (_, i) => (
            <ellipse
              key={i}
              cx={128 + ((i * 37) % 112)}
              cy={96 + ((i * 29) % 88)}
              rx="29"
              ry="17"
              fill={i % 2 ? "#7f9e4f" : "#4e7643"}
              transform={`rotate(${i * 35} ${128 + ((i * 37) % 112)} ${96 + ((i * 29) % 88)})`}
            />
          ))}
          {[
            { x: 140, y: 99 },
            { x: 199, y: 116 },
            { x: 158, y: 154 },
            { x: 212, y: 163 },
          ].map(({ x, y }) => (
            <g key={x}>
              <rect
                x={x}
                y={y}
                width="30"
                height="26"
                rx="4"
                transform={`rotate(17 ${x} ${y})`}
                fill="#e8c27b"
              />
              <path
                d={`m${x + 4} ${y + 7} 21 7`}
                stroke="#cf9b54"
                strokeWidth="2"
              />
            </g>
          ))}
          <circle cx="123" cy="149" r="12" fill="#cd5a3c" />
          <circle cx="218" cy="96" r="12" fill="#cd5a3c" />
        </>
      )}
      {kind === "toast" && (
        <>
          <path
            d="m112 99 104-16 38 95-117 25Z"
            fill="#b97940"
            stroke="#ad6d36"
            strokeWidth="8"
            strokeLinejoin="round"
          />
          <path d="m119 105 91-14 33 80-101 24Z" fill="#e9c588" />
          <path d="m124 126 69-20 42 50-87 29Z" fill="#f0b83e" />
          <path
            d="m137 122 26-2 12-10 19 10 21 2 2 23 15 14-28 6-16 12-16-8-23 3-2-18-16-15Z"
            fill="#fff1bc"
          />
          <path
            d="m151 134 19-3m15 19 21-6m-37 13 12-4"
            stroke="#eac364"
            strokeWidth="4"
            strokeLinecap="round"
          />
        </>
      )}
      <path
        d="M304 69v146"
        stroke="#9c9c8e"
        strokeWidth="6"
        strokeLinecap="round"
      />
      <path
        d="M293 49v31c0 16 22 16 22 0V49m-11 0v31"
        stroke="#9c9c8e"
        strokeWidth="4"
        strokeLinecap="round"
      />
      <path
        d="M58 104v110"
        stroke="#9c9c8e"
        strokeWidth="6"
        strokeLinecap="round"
      />
      <ellipse cx="58" cy="76" rx="12" ry="26" fill="#a4a497" />
    </svg>
  );
}
