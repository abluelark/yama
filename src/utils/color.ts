export type RGB = readonly [number, number, number];

const CANVAS_LUMINANCE = relativeLuminance([16, 16, 18]);
const MINIMUM_CONTRAST = 4.5;

interface HSL {
  hue: number;
  saturation: number;
  lightness: number;
}

function relativeLuminance(rgb: RGB): number {
  const channels = rgb.map((channel) => {
    const value = channel / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  return channels[0] * 0.2126 + channels[1] * 0.7152 + channels[2] * 0.0722;
}

export function contrastWithCanvas(rgb: RGB): number {
  const luminance = relativeLuminance(rgb);
  return (Math.max(luminance, CANVAS_LUMINANCE) + 0.05) / (Math.min(luminance, CANVAS_LUMINANCE) + 0.05);
}

function toHsl(rgb: RGB): HSL {
  const red = rgb[0] / 255;
  const green = rgb[1] / 255;
  const blue = rgb[2] / 255;
  const maximum = Math.max(red, green, blue);
  const minimum = Math.min(red, green, blue);
  const delta = maximum - minimum;
  const lightness = (maximum + minimum) / 2;
  if (delta === 0) return { hue: 0, saturation: 0, lightness };

  const saturation = delta / (1 - Math.abs(2 * lightness - 1));
  let hue: number;
  if (maximum === red) hue = 60 * (((green - blue) / delta) % 6);
  else if (maximum === green) hue = 60 * ((blue - red) / delta + 2);
  else hue = 60 * ((red - green) / delta + 4);
  return { hue: hue < 0 ? hue + 360 : hue, saturation, lightness };
}

function toRgb({ hue, saturation, lightness }: HSL): RGB {
  const chroma = (1 - Math.abs(2 * lightness - 1)) * saturation;
  const segment = hue / 60;
  const intermediate = chroma * (1 - Math.abs((segment % 2) - 1));
  const [red, green, blue] = segment < 1
    ? [chroma, intermediate, 0]
    : segment < 2
      ? [intermediate, chroma, 0]
      : segment < 3
        ? [0, chroma, intermediate]
        : segment < 4
          ? [0, intermediate, chroma]
          : segment < 5
            ? [intermediate, 0, chroma]
            : [chroma, 0, intermediate];
  const match = lightness - chroma / 2;
  return [red, green, blue].map((channel) => Math.round((channel + match) * 255)) as unknown as RGB;
}

function hex(rgb: RGB): string {
  return `#${rgb.map((channel) => channel.toString(16).padStart(2, '0')).join('')}`;
}

/** Preserve the cover hue while ensuring accent text and dark button labels remain readable. */
export function accentFromPalette(palette: RGB[]): string | undefined {
  const candidates = palette.map((rgb) => ({ rgb, hsl: toHsl(rgb) }))
    .filter(({ hsl }) => hsl.saturation >= 0.16)
    .sort((left, right) => right.hsl.saturation - left.hsl.saturation);
  const candidate = candidates[0];
  if (!candidate) return undefined;

  const saturation = Math.min(0.88, Math.max(0.48, candidate.hsl.saturation));
  let lightness = Math.min(0.78, Math.max(0.56, candidate.hsl.lightness));
  let color: RGB = candidate.rgb;
  for (; lightness <= 0.86; lightness += 0.02) {
    color = toRgb({ hue: candidate.hsl.hue, saturation, lightness });
    if (contrastWithCanvas(color) >= MINIMUM_CONTRAST) return hex(color);
  }
  return hex(color);
}
