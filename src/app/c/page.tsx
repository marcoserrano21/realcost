import { Suspense } from "react";
import type { Metadata } from "next";
import CompareClient from "./CompareClient";
import BounceLoader from "@/components/BounceLoader";
import { OG_IMAGE_SIZE } from "@/lib/ogImage";
import { buildCompareMetadataCopy, buildOgImageUrl, parseOgParams } from "@/lib/ogParams";

type ComparePageProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export async function generateMetadata({ searchParams }: ComparePageProps): Promise<Metadata> {
  const resolved = await searchParams;
  const parsed = parseOgParams(resolved);
  const copy = buildCompareMetadataCopy(parsed);
  const ogImageUrl = buildOgImageUrl(parsed);

  return {
    title: copy.title,
    description: copy.description,
    openGraph: {
      title: copy.title,
      description: copy.description,
      type: "website",
      images: [
        {
          url: ogImageUrl,
          width: OG_IMAGE_SIZE.width,
          height: OG_IMAGE_SIZE.height,
          alt: copy.imageAlt,
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title: copy.title,
      description: copy.description,
      images: [ogImageUrl],
    },
  };
}

export default function ComparePage() {
  return (
    <Suspense
      fallback={
        <main id="main-content" tabIndex={-1} className="screen-shell">
          <BounceLoader label="Loading" />
        </main>
      }
    >
      <CompareClient />
    </Suspense>
  );
}
