// Line icons on a 20 x 20 grid. They take the text color, and are hidden from screen readers:
// give the button or link around them a label.
function Icon({ d, strokeWidth = 2 }: { d: string; strokeWidth?: number }) {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={d} />
    </svg>
  );
}

export const ArrowRight = () => <Icon d="M3.5 10h13M11 4.5 16.5 10 11 15.5" />;
export const ArrowLeft = () => <Icon d="M16.5 10h-13M9 4.5 3.5 10 9 15.5" />;
export const Check = () => <Icon d="m4.5 10.5 3.7 3.7 7.3-8" strokeWidth={2.6} />;
export const Plus = () => <Icon d="M10 4v12M4 10h12" />;
export const Bars = () => <Icon d="M3 6h14M3 10h14M3 14h14" />;
export const Close = () => <Icon d="m5 5 10 10M15 5 5 15" />;
