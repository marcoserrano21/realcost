import { ImageResponse } from "next/og";
import { OgCard, OG_IMAGE_SIZE } from "@/lib/ogImage";
import { parseOgParams } from "@/lib/ogParams";

export function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const parsed = parseOgParams(searchParams);

  return new ImageResponse(
    <OgCard price={parsed?.formattedPrice} bandLabel={parsed?.bandLabel} />,
    {
      ...OG_IMAGE_SIZE,
      headers: {
        "Cache-Control": "public, max-age=3600, s-maxage=86400, stale-while-revalidate=604800",
      },
    }
  );
}
