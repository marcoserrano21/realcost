import { ImageResponse } from "next/og";
import { BrandMarkSvg } from "@/lib/brandMark";

export const dynamic = "force-static";

export function GET() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: "#07070b",
        }}
      >
        <BrandMarkSvg size={168} />
      </div>
    ),
    { width: 192, height: 192 }
  );
}
