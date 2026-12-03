import { generatePublicProfileOgImage, OG_IMAGE_SIZE } from "@/lib/og-image";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const alt = "EcoMiles 環境貢献レポート";
export const size = OG_IMAGE_SIZE;
export const contentType = "image/png";

export default async function Image({
	params,
}: {
	params: Promise<{ handle: string }>;
}) {
	const { handle } = await params;
	return generatePublicProfileOgImage(handle);
}
