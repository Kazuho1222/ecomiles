import { ImageResponse } from "next/og";
import { SHARE_PERIOD_LABELS, type SharePeriod } from "@/lib/eco-utils";
import { getPublicProfileByHandle } from "@/lib/stats";

export const OG_IMAGE_SIZE = {
	width: 1200,
	height: 630,
};

let cachedJapaneseFont: Promise<ArrayBuffer | null> | null = null;

const loadJapaneseFont = (): Promise<ArrayBuffer | null> => {
	if (cachedJapaneseFont) return cachedJapaneseFont;

	cachedJapaneseFont = (async () => {
		try {
			// Legacy IE User-Agent を指定して Satori 対応の TTF/WOFF URL を取得
			const cssRes = await fetch(
				"https://fonts.googleapis.com/css2?family=Noto+Sans+JP:wght@700&display=swap",
				{
					headers: {
						"User-Agent":
							"Mozilla/5.0 (compatible; MSIE 9.0; Windows NT 6.1; Trident/5.0)",
					},
					signal: AbortSignal.timeout(3000),
				},
			);
			if (!cssRes.ok) return null;
			const css = await cssRes.text();
			const match = css.match(/url\(([^)]+\.(?:ttf|otf|woff))\)/i);
			if (!match?.[1]) return null;

			const fontRes = await fetch(match[1], {
				signal: AbortSignal.timeout(3000),
			});
			if (!fontRes.ok) return null;
			return await fontRes.arrayBuffer();
		} catch {
			return null;
		}
	})();

	return cachedJapaneseFont;
};

const fetchAvatarDataUri = async (
	avatarUrl: string | null,
): Promise<string | null> => {
	if (!avatarUrl) return null;
	try {
		const res = await fetch(avatarUrl, {
			signal: AbortSignal.timeout(2000),
		});
		if (!res.ok) return null;
		const contentType = res.headers.get("content-type") || "image/png";
		if (!contentType.startsWith("image/")) return null;
		const buf = Buffer.from(await res.arrayBuffer());
		return `data:${contentType};base64,${buf.toString("base64")}`;
	} catch {
		return null;
	}
};

export const generatePublicProfileOgImage = async (
	handle: string,
	period: SharePeriod = "total",
) => {
	const [data, fontData] = await Promise.all([
		getPublicProfileByHandle(handle),
		loadJapaneseFont(),
	]);

	const fonts = fontData
		? [
				{
					name: "NotoSansJP",
					data: fontData,
					weight: 700 as const,
					style: "normal" as const,
				},
			]
		: undefined;

	if (!data) {
		return new ImageResponse(
			(
				<div
					style={{
						width: "100%",
						height: "100%",
						display: "flex",
						flexDirection: "column",
						alignItems: "center",
						justifyContent: "center",
						background: "linear-gradient(135deg, #059669 0%, #0d9488 50%, #0891b2 100%)",
						color: "#ffffff",
						fontFamily: fontData ? "NotoSansJP" : "sans-serif",
					}}
				>
					<div style={{ fontSize: 72, fontWeight: 700, display: "flex" }}>
						EcoMiles
					</div>
					<div
						style={{
							fontSize: 28,
							marginTop: 16,
							opacity: 0.9,
							display: "flex",
						}}
					>
						移動を、地球への貢献に。
					</div>
				</div>
			),
			{
				...OG_IMAGE_SIZE,
				fonts,
			},
		);
	}

	const metrics = data.metricsByPeriod[period];
	const avatarSrc = await fetchAvatarDataUri(data.profile.avatarUrl);
	const initial = (data.profile.displayName || "A").slice(0, 1).toUpperCase();
	const periodLabel = SHARE_PERIOD_LABELS[period];

	return new ImageResponse(
		(
			<div
				style={{
					width: "100%",
					height: "100%",
					padding: "56px 64px",
					display: "flex",
					flexDirection: "column",
					justifyContent: "space-between",
					background: "linear-gradient(135deg, #059669 0%, #0d9488 50%, #0891b2 100%)",
					color: "#ffffff",
					fontFamily: fontData ? "NotoSansJP" : "sans-serif",
				}}
			>
				{/* ヘッダー */}
				<div
					style={{
						display: "flex",
						justifyContent: "space-between",
						alignItems: "center",
						width: "100%",
					}}
				>
					<div style={{ display: "flex", flexDirection: "column" }}>
						<div
							style={{
								fontSize: 64,
								fontWeight: 700,
								letterSpacing: "-0.03em",
								lineHeight: 1,
								display: "flex",
							}}
						>
							EcoMiles
						</div>
						<div
							style={{
								fontSize: 22,
								marginTop: 8,
								color: "#d1fae5",
								display: "flex",
							}}
						>
							環境貢献レポート（{periodLabel}）
						</div>
					</div>

					<div
						style={{
							display: "flex",
							alignItems: "center",
							backgroundColor: "rgba(255,255,255,0.18)",
							border: "2px solid rgba(255,255,255,0.3)",
							borderRadius: 28,
							padding: "14px 24px",
						}}
					>
						{avatarSrc ? (
							<img
								src={avatarSrc}
								alt={data.profile.displayName}
								width={56}
								height={56}
								style={{
									borderRadius: 9999,
									objectFit: "cover",
									marginRight: 16,
								}}
							/>
						) : (
							<div
								style={{
									width: 56,
									height: 56,
									borderRadius: 9999,
									backgroundColor: "rgba(255,255,255,0.25)",
									display: "flex",
									alignItems: "center",
									justifyContent: "center",
									fontSize: 24,
									fontWeight: 700,
									marginRight: 16,
								}}
							>
								{initial}
							</div>
						)}
						<div style={{ display: "flex", flexDirection: "column" }}>
							<div style={{ fontSize: 24, fontWeight: 700, display: "flex" }}>
								{data.profile.displayName}
							</div>
							<div
								style={{
									fontSize: 16,
									color: "#d1fae5",
									display: "flex",
								}}
							>
								@{data.profile.handle}
							</div>
						</div>
					</div>
				</div>

				{/* メイン指標 */}
				<div
					style={{
						display: "flex",
						width: "100%",
						alignItems: "stretch",
					}}
				>
					{/* 左カード: CO2削減量 */}
					<div
						style={{
							flex: 1,
							display: "flex",
							flexDirection: "column",
							justifyContent: "center",
							backgroundColor: "rgba(255,255,255,0.14)",
							border: "2px solid rgba(255,255,255,0.24)",
							borderRadius: 32,
							padding: "32px 36px",
							marginRight: 24,
						}}
					>
						<div
							style={{
								fontSize: 22,
								color: "#d1fae5",
								marginBottom: 12,
								display: "flex",
							}}
						>
							CO2削減量
						</div>
						<div style={{ display: "flex", alignItems: "baseline" }}>
							<div
								style={{
									fontSize: 88,
									fontWeight: 700,
									lineHeight: 1,
									display: "flex",
								}}
							>
								{metrics.totalCO2Reduction.toFixed(2)}
							</div>
							<div
								style={{
									fontSize: 36,
									marginLeft: 12,
									opacity: 0.75,
									display: "flex",
								}}
							>
								kg
							</div>
						</div>
					</div>

					{/* 右カラム */}
					<div
						style={{
							flex: 1,
							display: "flex",
							flexDirection: "column",
							justifyContent: "space-between",
						}}
					>
						<div style={{ display: "flex", marginBottom: 20 }}>
							<div
								style={{
									flex: 1,
									display: "flex",
									flexDirection: "column",
									backgroundColor: "rgba(255,255,255,0.14)",
									border: "2px solid rgba(255,255,255,0.24)",
									borderRadius: 24,
									padding: "22px 24px",
									marginRight: 20,
								}}
							>
								<div
									style={{
										fontSize: 16,
										color: "#d1fae5",
										marginBottom: 8,
										display: "flex",
									}}
								>
									守った氷
								</div>
								<div style={{ display: "flex", alignItems: "baseline" }}>
									<div style={{ fontSize: 38, fontWeight: 700, display: "flex" }}>
										{metrics.iceSaved.toFixed(1)}
									</div>
									<div
										style={{
											fontSize: 18,
											marginLeft: 6,
											opacity: 0.75,
											display: "flex",
										}}
									>
										kg
									</div>
								</div>
							</div>

							<div
								style={{
									flex: 1,
									display: "flex",
									flexDirection: "column",
									backgroundColor: "rgba(255,255,255,0.14)",
									border: "2px solid rgba(255,255,255,0.24)",
									borderRadius: 24,
									padding: "22px 24px",
								}}
							>
								<div
									style={{
										fontSize: 16,
										color: "#d1fae5",
										marginBottom: 8,
										display: "flex",
									}}
								>
									杉の木換算
								</div>
								<div style={{ display: "flex", alignItems: "baseline" }}>
									<div style={{ fontSize: 38, fontWeight: 700, display: "flex" }}>
										{metrics.cedarTrees.toFixed(2)}
									</div>
									<div
										style={{
											fontSize: 18,
											marginLeft: 6,
											opacity: 0.75,
											display: "flex",
										}}
									>
										本
									</div>
								</div>
							</div>
						</div>

						<div
							style={{
								display: "flex",
								justifyContent: "space-between",
								alignItems: "center",
								backgroundColor: "rgba(255,255,255,0.14)",
								border: "2px solid rgba(255,255,255,0.24)",
								borderRadius: 24,
								padding: "22px 28px",
							}}
						>
							<div style={{ display: "flex", flexDirection: "column" }}>
								<div
									style={{
										fontSize: 16,
										color: "#d1fae5",
										marginBottom: 4,
										display: "flex",
									}}
								>
									獲得エコポイント
								</div>
								<div style={{ display: "flex", alignItems: "baseline" }}>
									<div style={{ fontSize: 44, fontWeight: 700, display: "flex" }}>
										{metrics.totalPoints.toLocaleString()}
									</div>
									<div
										style={{
											fontSize: 20,
											marginLeft: 8,
											opacity: 0.75,
											display: "flex",
										}}
									>
										pts
									</div>
								</div>
							</div>
							<div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end" }}>
								<div style={{ fontSize: 16, color: "#d1fae5", display: "flex" }}>
									エコ移動距離
								</div>
								<div style={{ fontSize: 28, fontWeight: 700, display: "flex" }}>
									{metrics.totalDistance.toFixed(1)} km
								</div>
							</div>
						</div>
					</div>
				</div>

				{/* フッター */}
				<div
					style={{
						display: "flex",
						justifyContent: "space-between",
						alignItems: "center",
						borderTop: "1px solid rgba(255,255,255,0.25)",
						paddingTop: 20,
						fontSize: 18,
						color: "#d1fae5",
					}}
				>
					<div style={{ display: "flex" }}>
						EcoMiles — 移動を、地球への貢献に。
					</div>
					<div style={{ display: "flex" }}>
						獲得バッジ {data.badges.length} 個 / 活動 {metrics.activityCount} 回
					</div>
				</div>
			</div>
		),
		{
			...OG_IMAGE_SIZE,
			fonts,
		},
	);
};
