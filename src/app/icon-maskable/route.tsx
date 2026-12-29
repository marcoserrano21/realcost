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
        {/* Outer dial radius is 132px inside the 512px canvas (well within 80% safe circle). */}
        <BrandMarkSvg size={352} />
      </div>
    ),
    { width: 512, height: 512 }
  );
}
