export const OG_IMAGE_SIZE = { width: 1200, height: 630 } as const;
export const OG_IMAGE_ALT = "RealCost — Same dollars. Different life.";
export const OG_IMAGE_CONTENT_TYPE = "image/png";

export type OgCardProps = {
  price?: string;
  bandLabel?: string;
};

/**
 * Shared 1200x630 Satori-compatible card used by opengraph-image.tsx,
 * twitter-image.tsx, and /api/og/route.tsx.
 */
export function OgCard({ price, bandLabel }: OgCardProps) {
  return (
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        padding: "72px 84px",
        backgroundColor: "#07070b",
        backgroundImage:
          "linear-gradient(145deg, #07070b 0%, #0b1124 58%, #14101c 100%)",
        color: "#f4f4f7",
        fontFamily: "system-ui, sans-serif",
      }}
    >
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          gap: 16,
        }}
      >
        <div
          style={{
            display: "flex",
            fontSize: 30,
            fontWeight: 700,
            color: "#d4b483",
            letterSpacing: "-0.02em",
          }}
        >
          RealCost
        </div>
        <div
          style={{
            width: 72,
            height: 4,
            borderRadius: 2,
            backgroundImage: "linear-gradient(90deg, #d4b483 0%, #7aa2ff 100%)",
          }}
        />
      </div>

      {price ? (
        <div
          style={{
            display: "flex",
            flexDirection: "column",
          }}
        >
          <div
            style={{
              display: "flex",
              fontSize: 92,
              fontWeight: 700,
              lineHeight: 1.02,
              letterSpacing: "-0.04em",
              color: "#f4f4f7",
            }}
          >
            {price}
          </div>
          {bandLabel ? (
            <div
              style={{
                display: "flex",
                fontSize: 40,
                fontWeight: 600,
                lineHeight: 1.2,
                color: "#7aa2ff",
                marginTop: 22,
              }}
            >
              {`It cost them ${bandLabel}.`}
            </div>
          ) : null}
          <div
            style={{
              display: "flex",
              fontSize: bandLabel ? 32 : 42,
              fontWeight: 500,
              lineHeight: 1.25,
              color: bandLabel ? "#f4f4f7" : "#d4b483",
              marginTop: 18,
            }}
          >
            What does it cost you?
          </div>
        </div>
      ) : (
        <div
          style={{
            display: "flex",
            flexDirection: "column",
          }}
        >
          <div
            style={{
              display: "flex",
              fontSize: 68,
              fontWeight: 700,
              lineHeight: 1.08,
              letterSpacing: "-0.03em",
              color: "#f4f4f7",
            }}
          >
            Same dollars. Different life.
          </div>
          <div
            style={{
              display: "flex",
              fontSize: 30,
              fontWeight: 400,
              lineHeight: 1.35,
              color: "#a8a8b8",
              marginTop: 24,
            }}
          >
            Turn any price into hours of your life.
          </div>
        </div>
      )}

      <div
        style={{
          display: "flex",
          flexDirection: "column",
          gap: 16,
        }}
      >
        <div
          style={{
            width: "100%",
            height: 2,
            backgroundImage:
              "linear-gradient(90deg, rgba(212, 180, 131, 0.45) 0%, rgba(122, 162, 255, 0.35) 55%, rgba(7, 7, 11, 0) 100%)",
          }}
        />
        {price ? (
          <div
            style={{
              display: "flex",
              fontSize: 22,
              fontWeight: 400,
              color: "#a8a8b8",
            }}
          >
            Your wage stays on your device.
          </div>
        ) : null}
      </div>
    </div>
  );
}
