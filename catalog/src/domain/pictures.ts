/** The 12 built-in pictures (SPEC.md section 4). Web draws one SVG file per key and takes the alt text from here. */
export const pictures = [
  { key: "mug", alt: "A round stoneware mug with a handle" },
  { key: "teapot", alt: "A ceramic teapot with a lid and a spout" },
  { key: "lamp", alt: "A table lamp with a round shade" },
  { key: "backpack", alt: "A canvas backpack with two front pockets" },
  { key: "chair", alt: "A folding camp chair with armrests" },
  { key: "bottle", alt: "A steel water bottle with a screw cap" },
  { key: "notebook", alt: "A linen notebook with a ribbon marker" },
  { key: "pen", alt: "A brass fountain pen with a cap" },
  { key: "clock", alt: "A round desk clock with two hands" },
  { key: "scarf", alt: "A wool scarf with fringed ends" },
  { key: "hat", alt: "A felt hat with a short brim" },
  { key: "gloves", alt: "A pair of knitted gloves" },
] as const;

export type PictureKey = (typeof pictures)[number]["key"];

export const pictureKeys = pictures.map((picture) => picture.key) as [PictureKey, ...PictureKey[]];
