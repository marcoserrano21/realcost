import { ImageResponse } from "next/og";
import { OgCard } from "@/lib/ogImage";

export const alt = "RealCost — Same dollars. Different life.";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function Image() {
  return new ImageResponse(<OgCard />, { ...size });
}
