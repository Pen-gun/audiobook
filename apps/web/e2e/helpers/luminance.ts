import type { Locator } from "@playwright/test";

/**
 * The WCAG relative luminance (0 to 1) of the lightest pixel the element shows, and its colour. The outer 2px are left
 * out: when the element ends between two pixels, they mix with the page around it.
 */
export async function lightestPixel(target: Locator): Promise<{ luminance: number; rgb: string }> {
  const png = (await target.screenshot({ animations: "disabled" })).toString("base64");
  // The page decodes it, which saves a PNG library.
  return target.page().evaluate(async (data) => {
    const EDGE = 2;
    const image = new Image();
    image.src = `data:image/png;base64,${data}`;
    await image.decode();
    const canvas = document.createElement("canvas");
    canvas.width = image.width - 2 * EDGE;
    canvas.height = image.height - 2 * EDGE;
    const context = canvas.getContext("2d")!;
    context.drawImage(image, -EDGE, -EDGE);
    const pixels = context.getImageData(0, 0, canvas.width, canvas.height).data;
    const linear = (channel: number) => {
      const c = channel / 255;
      return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    };
    let lightest = { luminance: -1, rgb: "" };
    for (let i = 0; i < pixels.length; i += 4) {
      const [r, g, b] = [pixels[i]!, pixels[i + 1]!, pixels[i + 2]!];
      const luminance = 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b);
      if (luminance > lightest.luminance) lightest = { luminance, rgb: `${r},${g},${b}` };
    }
    return lightest;
  }, png);
}
