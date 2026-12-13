import { ICON_SIZE, type IconProps } from './icons';

const SHIP = 'M0-34 28 30 0 17-28 30Z';
const PLACES = ['translate(128 66)', 'translate(64 178)', 'translate(192 178)'];

export function FleetGlyph({ size = ICON_SIZE.md, ...rest }: IconProps) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width={size}
      height={size}
      viewBox="0 0 256 256"
      fill="none"
      stroke="currentColor"
      strokeLinejoin="round"
      {...rest}
    >
      {PLACES.map((place) => (
        <path
          key={place}
          d={SHIP}
          transform={`${place} scale(1.6)`}
          vectorEffect="non-scaling-stroke"
          strokeWidth={1.25}
        />
      ))}
    </svg>
  );
}
