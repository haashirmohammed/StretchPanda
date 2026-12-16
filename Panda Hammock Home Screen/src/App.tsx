import BubbleButton from './BubbleButton'

export default function App() {
  return (
    <main
      className="min-h-dvh sm:flex sm:items-center sm:justify-center sm:p-8"
      style={{
        background:
          "linear-gradient(to bottom, #000 0 112px, #ddd9d1 112px 100%)",
      }}
    >
      <section
        className="relative mx-auto flex min-h-dvh w-full max-w-[390px] flex-col overflow-hidden bg-[#fceb95] sm:min-h-[844px] sm:rounded-[38px] sm:shadow-[0_24px_80px_rgba(45,35,29,0.22)]"
        aria-label="StretchPanda home screen"
      >
        <header className="flex h-[112px] items-start justify-center bg-black px-7 pt-[52px]">
          <div className="flex items-center gap-1.5" aria-label="StretchPanda logo">
            <svg
              className="h-[26px] w-[30px] shrink-0"
            viewBox="0 0 170 150"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
            role="img"
            aria-label="Seated panda resting in a hammock"
          >
            <path
              d="M8 12H162"
              stroke="#FFFFFF"
              strokeWidth="5"
              strokeLinecap="round"
            />
            <path
              d="M17 15L23 114M153 15L147 114"
              stroke="#FFFFFF"
              strokeWidth="2.5"
              strokeLinecap="round"
            />
            <path
              d="M23 108C46 143 123 147 147 108"
              stroke="#FFFFFF"
              strokeWidth="4.5"
              strokeLinecap="round"
            />
            <path
              d="M27 111C52 128 117 131 143 111"
              stroke="#FFFFFF"
              strokeWidth="1.5"
              strokeLinecap="round"
              strokeDasharray="4 5"
              opacity="0.7"
            />

            <g transform="rotate(-5 85 76)">
              <path
                d="M59 70C51 82 49 104 58 119C69 128 102 127 113 113C119 94 111 76 99 68Z"
                fill="#704B47"
              />
              <ellipse cx="84" cy="57" rx="32" ry="29" fill="#FCEB95" />
              <ellipse cx="61" cy="37" rx="11" ry="12" fill="#704B47" />
              <ellipse cx="108" cy="39" rx="11" ry="12" fill="#704B47" />
              <ellipse
                cx="72"
                cy="56"
                rx="8"
                ry="12"
                fill="#704B47"
                transform="rotate(32 72 56)"
              />
              <ellipse
                cx="97"
                cy="57"
                rx="8"
                ry="12"
                fill="#704B47"
                transform="rotate(-28 97 57)"
              />
              <circle cx="73" cy="56" r="2.5" fill="#111111" />
              <circle cx="96" cy="57" r="2.5" fill="#111111" />
              <ellipse cx="84" cy="71" rx="12" ry="9" fill="#FFF2B5" />
              <path
                d="M79 68C79 64 89 64 90 68C89 73 80 73 79 68Z"
                fill="#704B47"
              />
              <path
                d="M84.5 73V77M84.5 77C81 77 79 76 77.5 74.5M84.5 77C88 77 90 76 91.5 74.5"
                stroke="#704B47"
                strokeWidth="1.5"
                strokeLinecap="round"
              />

              <path
                d="M67 79C62 91 68 99 83 105"
                stroke="#704B47"
                strokeWidth="15"
                strokeLinecap="round"
              />
              <path
                d="M103 78C106 89 101 98 89 105"
                stroke="#704B47"
                strokeWidth="15"
                strokeLinecap="round"
              />
              <ellipse
                cx="57"
                cy="116"
                rx="18"
                ry="12"
                fill="#704B47"
                transform="rotate(-12 57 116)"
              />
              <ellipse
                cx="110"
                cy="116"
                rx="18"
                ry="12"
                fill="#704B47"
                transform="rotate(12 110 116)"
              />
              <ellipse cx="109" cy="114" rx="7" ry="5" fill="#FCEB95" opacity="0.55" />
            </g>
            </svg>

            <h1 className="wordmark text-left text-[23px] uppercase leading-none tracking-[-0.075em] text-[#fceb95]">
              StretchPanda
            </h1>
          </div>
        </header>

        <div className="flex flex-1 items-center justify-center px-6 pb-10">
          <div className="-translate-y-[20px]">
            <BubbleButton label="TBD" />
          </div>
        </div>
      </section>
    </main>
  )
}
