export function ScanIcon({ name, size = 20 }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {name === "camera" ? (
        <>
          <path d="M8 5 6.5 8H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-9a2 2 0 0 0-2-2h-2.5L16 5Z" />
          <circle cx="12" cy="14" r="4" />
        </>
      ) : name === "back" ? (
        <path d="m14 6-6 6 6 6M8 12h13" />
      ) : (
        <>
          <path d="M4 8V4h4m8 0h4v4M4 16v4h4m8 0h4v-4M4 12h16" />
        </>
      )}
    </svg>
  );
}
