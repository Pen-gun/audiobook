type Rgb = [number, number, number];

/** "#rrggbb" or "rgb(r g b / a)", as red, green, blue and alpha. */
function parse(colour: string): [...Rgb, number] {
  const hex = /^#([\da-f]{2})([\da-f]{2})([\da-f]{2})$/i.exec(colour);
  if (hex) return [parseInt(hex[1]!, 16), parseInt(hex[2]!, 16), parseInt(hex[3]!, 16), 1];
  const rgb = /^rgb\((\d+) (\d+) (\d+) \/ ([\d.]+)\)$/.exec(colour);
  if (rgb) return [Number(rgb[1]), Number(rgb[2]), Number(rgb[3]), Number(rgb[4])];
  throw new Error(`Cannot read the colour ${colour}`);
}

/** `colour` painted over an opaque `under`. */
function over(colour: string, under: Rgb): Rgb {
  const [r, g, b, a] = parse(colour);
  return [r * a + under[0] * (1 - a), g * a + under[1] * (1 - a), b * a + under[2] * (1 - a)];
}

function luminance(rgb: Rgb): number {
  const [r, g, b] = rgb.map((channel) => {
    const c = channel / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  }) as Rgb;
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** WCAG contrast ratio of `foreground` on `background`, which lies on `page` when it is translucent. */
export function contrast(foreground: string, background: string, page = "#ffffff"): number {
  const [r, g, b] = parse(page);
  const under = over(background, [r, g, b]);
  const [light, dark] = [luminance(over(foreground, under)), luminance(under)].sort((x, y) => y - x) as [number, number];
  return (light + 0.05) / (dark + 0.05);
}
