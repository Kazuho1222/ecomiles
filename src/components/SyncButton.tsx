"use client";

import { useUser } from "@clerk/nextjs";
import confetti from "canvas-confetti";
import { Award, CheckCircle2, Leaf, RefreshCw } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { calculateEarthLifespanExtension } from "@/lib/eco-utils";

interface SyncBadge {
	name: string;
	description: string;
}

interface SyncResult {
	success: boolean;
	newActivitiesCount: number;
	pointsAwardedTotal: number;
	co2ReductionDelta: number;
	newBadges: SyncBadge[];
	newActivityIds?: string[];
}

interface SyncButtonProps {
	provider?: "intervals";
}

export function SyncButton({ provider = "intervals" }: SyncButtonProps) {
	const { user } = useUser();
	const [isSyncing, setIsSyncing] = useState(false);
	const router = useRouter();

	const handleSync = async () => {
		setIsSyncing(true);
		const providerName = "Intervals.icu";
		const syncToastId = toast.loading(`${providerName}からデータを同期中...`, {
			description: "しばらくお待ちください。",
		});

		try {
			const response = await fetch(`/api/${provider}/sync`, {
				method: "POST",
			});

			if (response.ok) {
				const result: SyncResult = await response.json();
				toast.dismiss(syncToastId);

				if (result.newActivitiesCount > 0) {
					// 1. 同期されたIDを既読リストに追加して重複トーストを防ぐ
					if (user?.id) {
						try {
							localStorage.setItem(
								`lastManualSyncTime_${user.id}`,
								Date.now().toString(),
							);

							if (result.newActivityIds) {
								const activityKey = `seenActivityIds_${user.id}`;
								const storedIds = localStorage.getItem(activityKey);
								const seenIds = new Set<string>(
									storedIds ? JSON.parse(storedIds) : [],
								);

								result.newActivityIds.forEach((id) => {
									seenIds.add(id);
								});
								localStorage.setItem(
									activityKey,
									JSON.stringify(Array.from(seenIds).slice(0, 50)),
								);
							}

							if (result.newBadges && result.newBadges.length > 0) {
								const badgeKey = `seenBadgeNames_${user.id}`;
								const storedNames = localStorage.getItem(badgeKey);
								const seenNames = new Set<string>(
									storedNames ? JSON.parse(storedNames) : [],
								);

								result.newBadges.forEach((b) => {
									seenNames.add(b.name);
								});
								localStorage.setItem(
									badgeKey,
									JSON.stringify(Array.from(seenNames).slice(0, 50)),
								);
							}
						} catch (error) {
							console.warn(
								"Failed to persist seen IDs/badges to localStorage:",
								error,
							);
						}
					}

					// 2. 同期成功トースト（件数・ポイント・CO2削減を1つに統合）
					let detailText = `累計で +${result.pointsAwardedTotal} pts を獲得しました。`;
					if (result.co2ReductionDelta > 0) {
						const lifespan = calculateEarthLifespanExtension(
							result.co2ReductionDelta,
						);
						let lifespanText = "";
						if (lifespan < 0.001) {
							lifespanText = `${(lifespan * 1000000).toFixed(1)}μ秒`;
						} else if (lifespan < 1) {
							lifespanText = `${(lifespan * 1000).toFixed(1)}ミリ秒`;
						} else {
							lifespanText = `${lifespan.toFixed(2)}秒`;
						}
						detailText = `+${result.pointsAwardedTotal} pts (CO2 ${result.co2ReductionDelta.toFixed(2)}kg 削減 / 地球寿命 +${lifespanText})`;
					}

					toast.success(
						`${result.newActivitiesCount} 件のアクティビティを同期しました！`,
						{
							icon: <CheckCircle2 className="text-emerald-500" />,
							description: detailText,
							duration: 5000,
						},
					);

					// 3. バッジ獲得時の演出
					if (result.newBadges && result.newBadges.length > 0) {
						confetti({
							particleCount: 150,
							spread: 70,
							origin: { y: 0.6 },
							colors: ["#10b981", "#059669", "#34d399", "#fbbf24"],
						});

						result.newBadges.forEach((badge, index) => {
							setTimeout(
								() => {
									toast.success(`新バッジ獲得！: ${badge.name}`, {
										icon: <Award className="text-amber-500" />,
										description: badge.description,
										duration: 6000,
									});
								},
								(index + 1) * 1000,
							);
						});
					}
				} else {
					toast.info("新しいアクティビティはありませんでした。", {
						description:
							`${providerName}に最新の移動が記録されているか確認してください。`,
					});
				}

				router.refresh();
			} else {
				toast.dismiss(syncToastId);
				if (response.status === 401) {
					toast.error("認証の有効期限が切れました", {
						description: `${providerName}との再連携を行ってください。`,
					});
				} else if (response.status === 502 || response.status === 503) {
					toast.error("一時的な通信エラーが発生しました", {
						description: `${providerName}のサーバーと通信できませんでした。しばらく待ってから再試行してください。`,
					});
				} else {
					toast.error("同期に失敗しました", {
						description: `${providerName}との接続状態を確認するか、しばらく時間をおいて試してください。`,
					});
				}
			}
		} catch (error) {
			console.error("Sync error:", error);
			toast.dismiss(syncToastId);
			toast.error("予期せぬエラーが発生しました");
		} finally {
			setIsSyncing(false);
		}
	};

	return (
		<Button
			variant="outline"
			size="sm"
			onClick={handleSync}
			disabled={isSyncing}
			aria-label={isSyncing ? "データを同期中" : "データを更新"}
			title="データを更新"
			className="flex items-center gap-2 hover:bg-emerald-50 dark:hover:bg-emerald-950/20 transition-colors max-sm:size-9 max-sm:px-0"
		>
			<RefreshCw
				className={`h-4 w-4 ${isSyncing ? "animate-spin text-emerald-500" : ""}`}
			/>
			{/* スマホでは履歴見出しと横並びで窮屈になるためアイコンのみ表示し、
			    sm以上でラベルを出す。同期中はアイコンの回転で状態を示す */}
			<span className="hidden sm:inline">
				{isSyncing ? "同期中..." : "データを更新"}
			</span>
		</Button>
	);
}
