"use client";

import { toPng } from "html-to-image";
import {
	Check,
	Copy,
	Download,
	ExternalLink,
	Globe,
	ImageIcon,
	Loader2,
	Lock,
	Share,
	Share2,
	Sparkles,
	X,
} from "lucide-react";
import type React from "react";
import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { toast } from "sonner";
import {
	buildShareText,
	buildXShareIntentUrl,
	type EcoImpactMetrics,
	SHARE_PERIOD_LABELS,
	type SharePeriod,
} from "@/lib/eco-utils";
import type { PublicProfileSummary } from "@/lib/stats";
import { ShareCard } from "./ShareCard";
import { Button } from "./ui/button";

interface EarnedBadgeItem {
	name: string;
	icon: string;
}

interface ShareModalProps {
	metricsByPeriod: Record<SharePeriod, EcoImpactMetrics>;
	userName: string;
	avatarUrl?: string;
	earnedBadges?: EarnedBadgeItem[];
	isDemoMode?: boolean;
	initialPublicProfile?: PublicProfileSummary | null;
	suggestedHandle: string;
	variant?: "default" | "compact";
}

const PERIOD_OPTIONS: SharePeriod[] = ["total", "month", "week"];

export const ShareModal: React.FC<ShareModalProps> = ({
	metricsByPeriod,
	userName,
	avatarUrl,
	earnedBadges = [],
	isDemoMode = false,
	initialPublicProfile = null,
	suggestedHandle,
	variant = "default",
}) => {
	const [isOpen, setIsOpen] = useState(false);
	const [mounted, setMounted] = useState(false);
	const [activeTab, setActiveTab] = useState<"share" | "public">("share");
	const [period, setPeriod] = useState<SharePeriod>("total");
	const [selectedBadgeName, setSelectedBadgeName] = useState<string>("");
	const [isGenerating, setIsGenerating] = useState(false);
	const [previewUrl, setPreviewUrl] = useState<string | null>(null);
	const [canWebShare, setCanWebShare] = useState(false);
	const [copiedText, setCopiedText] = useState(false);
	const [copiedUrl, setCopiedUrl] = useState(false);

	// 公開プロフィール設定フォーム
	const [savedProfile, setSavedProfile] = useState<PublicProfileSummary | null>(
		initialPublicProfile,
	);
	const [handleInput, setHandleInput] = useState(
		initialPublicProfile?.handle || suggestedHandle,
	);
	const [displayNameInput, setDisplayNameInput] = useState(
		initialPublicProfile?.displayName || userName,
	);
	const [bioInput, setBioInput] = useState(initialPublicProfile?.bio || "");
	const [isPublicInput, setIsPublicInput] = useState(
		initialPublicProfile?.isPublic ?? false,
	);
	const [isSavingProfile, setIsSavingProfile] = useState(false);
	const [profileError, setProfileError] = useState<string | null>(null);

	const shareCardRef = useRef<HTMLDivElement>(null);
	const generationSeqRef = useRef(0);
	const handleInputId = useId();
	const displayNameInputId = useId();
	const bioInputId = useId();

	useEffect(() => {
		setMounted(true);
		setCanWebShare(
			typeof navigator !== "undefined" && typeof navigator.share === "function",
		);
	}, []);

	// ESCキーで閉じる & モーダル表示時にbodyのスクロールを固定
	useEffect(() => {
		if (!isOpen) return;

		const handleKeyDown = (e: KeyboardEvent) => {
			if (e.key === "Escape") {
				setIsOpen(false);
			}
		};

		const originalOverflow = document.body.style.overflow;
		document.body.style.overflow = "hidden";
		window.addEventListener("keydown", handleKeyDown);

		return () => {
			document.body.style.overflow = originalOverflow;
			window.removeEventListener("keydown", handleKeyDown);
		};
	}, [isOpen]);

	const activeMetrics = metricsByPeriod[period];
	const featuredBadge = useMemo(
		() => earnedBadges.find((b) => b.name === selectedBadgeName) || null,
		[earnedBadges, selectedBadgeName],
	);

	const publicPath =
		savedProfile?.isPublic && savedProfile.handle
			? period === "total"
				? `/u/${savedProfile.handle}`
				: `/u/${savedProfile.handle}?period=${period}`
			: null;

	const publicUrl =
		mounted && publicPath ? `${window.location.origin}${publicPath}` : null;

	const shareCardData = useMemo(
		() => ({
			totalPoints: activeMetrics.totalPoints,
			totalCO2Reduction: activeMetrics.totalCO2Reduction,
			iceSaved: activeMetrics.iceSaved,
			cedarTrees: activeMetrics.cedarTrees,
			userName: savedProfile?.displayName || userName,
			avatarUrl,
			period,
			featuredBadge,
			publicHandle: savedProfile?.isPublic ? savedProfile.handle : null,
			isDemoMode,
		}),
		[
			activeMetrics,
			avatarUrl,
			featuredBadge,
			isDemoMode,
			period,
			savedProfile,
			userName,
		],
	);

	const renderKey = useMemo(
		() =>
			[
				period,
				selectedBadgeName,
				savedProfile?.handle ?? "",
				savedProfile?.displayName ?? "",
				String(savedProfile?.isPublic ?? false),
			].join(":"),
		[period, selectedBadgeName, savedProfile],
	);

	const generateImage = useCallback(async (expectedKey: string) => {
		if (!shareCardRef.current) return;

		const seq = ++generationSeqRef.current;
		setIsGenerating(true);
		try {
			await document.fonts.ready;
			await new Promise((resolve) => setTimeout(resolve, 250));

			if (!shareCardRef.current || seq !== generationSeqRef.current) return;

			const dataUrl = await toPng(shareCardRef.current, {
				cacheBust: true,
				width: 1200,
				height: 630,
				pixelRatio: 1,
				skipAutoScale: true,
			});

			if (seq === generationSeqRef.current) {
				setPreviewUrl(dataUrl);
				shareCardRef.current.dataset.renderedKey = expectedKey;
			}
		} catch (err) {
			console.error("Failed to generate image:", err);
			if (seq === generationSeqRef.current) {
				toast.error("画像の生成に失敗しました。");
			}
		} finally {
			if (seq === generationSeqRef.current) {
				setIsGenerating(false);
			}
		}
	}, []);

	// モーダルを開いた状態での期間/バッジ/公開ハンドル変更時にプレビュー再生成
	useEffect(() => {
		if (!isOpen || activeTab !== "share") return;
		generateImage(renderKey);
	}, [isOpen, activeTab, renderKey, generateImage]);

	const shareText = useMemo(
		() =>
			buildShareText(activeMetrics, {
				period,
				badgeName: featuredBadge?.name,
				profileUrl: publicUrl || undefined,
			}),
		[activeMetrics, featuredBadge?.name, period, publicUrl],
	);

	const downloadImage = () => {
		if (!previewUrl) return;

		const now = new Date();
		const year = now.getFullYear();
		const month = String(now.getMonth() + 1).padStart(2, "0");
		const day = String(now.getDate()).padStart(2, "0");
		const hours = String(now.getHours()).padStart(2, "0");
		const minutes = String(now.getMinutes()).padStart(2, "0");
		const seconds = String(now.getSeconds()).padStart(2, "0");

		const timestamp = `${year}${month}${day}-${hours}${minutes}${seconds}`;

		const link = document.createElement("a");
		link.download = `ecomiles-impact-${period}-${timestamp}.png`;
		link.href = previewUrl;
		link.click();
	};

	const handleNativeShare = async () => {
		if (!canWebShare) return;

		try {
			if (previewUrl) {
				const res = await fetch(previewUrl);
				const blob = await res.blob();
				const file = new File([blob], `ecomiles-${period}.png`, {
					type: "image/png",
				});

				if (
					typeof navigator.canShare === "function" &&
					navigator.canShare({ files: [file] })
				) {
					await navigator.share({
						title: `EcoMiles 環境貢献レポート（${SHARE_PERIOD_LABELS[period]}）`,
						text: shareText,
						files: [file],
					});
					return;
				}
			}

			await navigator.share({
				title: `EcoMiles 環境貢献レポート（${SHARE_PERIOD_LABELS[period]}）`,
				text: shareText,
				url: publicUrl || window.location.origin,
			});
		} catch (err: unknown) {
			if (err instanceof Error && err.name === "AbortError") {
				return;
			}
			console.error("Web Share failed:", err);
			toast.error("共有メニューを開けませんでした。画像保存やX投稿をご利用ください。");
		}
	};

	const handleShareToX = () => {
		const intentText = buildShareText(activeMetrics, {
			period,
			badgeName: featuredBadge?.name,
		});
		const intentUrl = buildXShareIntentUrl(
			intentText,
			publicUrl || "https://ecomiles-omega.vercel.app",
		);
		window.open(intentUrl, "_blank", "noopener,noreferrer");
	};

	const handleCopyText = async () => {
		try {
			await navigator.clipboard.writeText(shareText);
			setCopiedText(true);
			toast.success("シェア用テキストをコピーしました");
			setTimeout(() => setCopiedText(false), 2000);
		} catch {
			toast.error("コピーに失敗しました");
		}
	};

	const handleCopyPublicUrl = async () => {
		if (!publicUrl) return;
		try {
			await navigator.clipboard.writeText(publicUrl);
			setCopiedUrl(true);
			toast.success("公開レポートURLをコピーしました");
			setTimeout(() => setCopiedUrl(false), 2000);
		} catch {
			toast.error("コピーに失敗しました");
		}
	};

	const handleSavePublicProfile = async (e: React.FormEvent) => {
		e.preventDefault();
		setIsSavingProfile(true);
		setProfileError(null);

		try {
			const res = await fetch("/api/profile/public", {
				method: "PUT",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({
					handle: handleInput,
					displayName: displayNameInput,
					bio: bioInput,
					isPublic: isPublicInput,
				}),
			});
			const json = await res.json();
			if (!res.ok) {
				setProfileError(json.error || "保存に失敗しました");
				return;
			}
			setSavedProfile(json.profile);
			setHandleInput(json.profile.handle);
			setDisplayNameInput(json.profile.displayName);
			setBioInput(json.profile.bio || "");
			setIsPublicInput(json.profile.isPublic);
			toast.success(
				json.profile.isPublic
					? "公開エコ貢献レポートを有効にしました！"
					: "公開プロフィール設定を保存しました（非公開）",
			);
		} catch {
			setProfileError("通信エラーが発生しました");
		} finally {
			setIsSavingProfile(false);
		}
	};

	return (
		<>
			{variant === "default" ? (
				<Button
					onClick={() => setIsOpen(true)}
					className="flex items-center gap-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-full px-6 py-6 shadow-lg transition-all hover:scale-105 active:scale-95"
				>
					<Share size={20} />
					SNSでシェアする
				</Button>
			) : (
				<button
					type="button"
					onClick={() => setIsOpen(true)}
					className="flex items-center gap-2 p-2 px-3 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-600 dark:text-emerald-400 font-black text-[10px] tracking-wider rounded-xl border border-emerald-100 dark:border-emerald-900 transition-all hover:bg-emerald-100 dark:hover:bg-emerald-900/50 cursor-pointer"
				>
					<Share size={14} />
					<span className="hidden sm:inline">貢献をシェア</span>
				</button>
			)}

			{/* 実際のレンダリング用（画面外に配置） */}
			<div className="fixed top-[-9999px] left-[-9999px] pointer-events-none">
				<div ref={shareCardRef}>
					<ShareCard data={shareCardData} />
				</div>
			</div>

			{/* モーダルオーバーレイ */}
			{isOpen &&
				mounted &&
				createPortal(
					<div
						role="dialog"
						aria-modal="true"
						aria-label="SNSシェアと公開レポート設定"
						className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-200"
					>
						<button
							type="button"
							aria-label="モーダルを閉じる"
							onClick={() => setIsOpen(false)}
							className="fixed inset-0 w-full h-full cursor-default"
						/>
						<div className="relative z-10 bg-white dark:bg-slate-900 rounded-3xl w-full max-w-4xl overflow-hidden shadow-2xl flex flex-col max-h-[92vh]">
							{/* ヘッダー */}
							<div className="p-5 sm:p-6 border-b border-slate-100 dark:border-slate-800 flex flex-wrap justify-between items-center gap-4">
								<div className="flex items-center gap-3">
									<h3 className="text-lg sm:text-xl font-black flex items-center gap-2 text-slate-900 dark:text-white">
										<ImageIcon className="text-emerald-500" />
										SNSシェア & 公開レポート
									</h3>
								</div>

								<div className="flex items-center gap-2">
									<div className="flex bg-slate-100 dark:bg-slate-800 p-1 rounded-xl">
										<button
											type="button"
											onClick={() => setActiveTab("share")}
											className={`px-3 py-1.5 rounded-lg text-xs font-black transition-all cursor-pointer ${
												activeTab === "share"
													? "bg-white dark:bg-slate-700 text-emerald-600 dark:text-emerald-400 shadow-xs"
													: "text-slate-500 hover:text-slate-900 dark:hover:text-slate-200"
											}`}
										>
											カード生成・投稿
										</button>
										<button
											type="button"
											onClick={() => setActiveTab("public")}
											className={`px-3 py-1.5 rounded-lg text-xs font-black transition-all flex items-center gap-1.5 cursor-pointer ${
												activeTab === "public"
													? "bg-white dark:bg-slate-700 text-emerald-600 dark:text-emerald-400 shadow-xs"
													: "text-slate-500 hover:text-slate-900 dark:hover:text-slate-200"
											}`}
										>
											{savedProfile?.isPublic ? (
												<Globe size={12} className="text-emerald-500" />
											) : (
												<Lock size={12} />
											)}
											公開URL設定
										</button>
									</div>

									<button
										type="button"
										onClick={() => setIsOpen(false)}
										className="p-2 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-full transition-colors cursor-pointer"
									>
										<X size={22} />
									</button>
								</div>
							</div>

							{activeTab === "share" ? (
								<>
									<div className="p-5 sm:p-6 flex-1 overflow-y-auto bg-slate-50 dark:bg-black/40 space-y-5">
										{/* オプションバー（期間 & バッジ強調） */}
										<div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
											<div className="flex items-center gap-1.5 bg-white dark:bg-slate-900 p-1 rounded-xl border border-slate-200 dark:border-slate-800 self-start">
												{PERIOD_OPTIONS.map((option) => (
													<button
														key={option}
														type="button"
														onClick={() => setPeriod(option)}
														className={`px-3.5 py-1.5 rounded-lg text-xs font-black transition-all cursor-pointer ${
															period === option
																? "bg-emerald-600 text-white shadow-xs"
																: "text-slate-500 hover:text-slate-900 dark:hover:text-slate-200"
														}`}
													>
														{SHARE_PERIOD_LABELS[option]}
													</button>
												))}
											</div>

											{earnedBadges.length > 0 && (
												<div className="flex items-center gap-2">
													<span className="text-xs font-bold text-slate-500 flex items-center gap-1 shrink-0">
														<Sparkles size={14} className="text-amber-500" />
														バッジ強調:
													</span>
													<select
														value={selectedBadgeName}
														onChange={(e) =>
															setSelectedBadgeName(e.target.value)
														}
														className="text-xs font-bold bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-slate-700 dark:text-slate-200"
													>
														<option value="">表示しない</option>
														{earnedBadges.map((b) => (
															<option key={b.name} value={b.name}>
																{b.icon} {b.name}
															</option>
														))}
													</select>
												</div>
											)}
										</div>

										{/* 公開URLステータスバナー */}
										{publicPath && (
											<div className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-2xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900">
												<div className="flex items-center gap-2 text-xs font-bold text-emerald-800 dark:text-emerald-300 min-w-0">
													<Globe size={15} className="shrink-0" />
													<span className="truncate">
														公開ページ（OGP対応）: {publicPath}
													</span>
												</div>
												<div className="flex items-center gap-2">
													<button
														type="button"
														onClick={handleCopyPublicUrl}
														className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white dark:bg-slate-900 border border-emerald-200 dark:border-emerald-800 text-[11px] font-black text-emerald-700 dark:text-emerald-300 cursor-pointer"
													>
														{copiedUrl ? <Check size={12} /> : <Copy size={12} />}
														URLコピー
													</button>
													<a
														href={publicPath}
														target="_blank"
														rel="noopener noreferrer"
														className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600 text-white text-[11px] font-black"
													>
														開く
														<ExternalLink size={12} />
													</a>
												</div>
											</div>
										)}

										{/* プレビュー領域 */}
										<div className="flex flex-col items-center justify-center">
											{isGenerating ? (
												<div className="flex flex-col items-center gap-4 py-20">
													<Loader2 className="w-12 h-12 text-emerald-500 animate-spin" />
													<p className="font-bold text-slate-500 animate-pulse">
														画像を生成中...
													</p>
												</div>
											) : previewUrl ? (
												<div className="space-y-3 w-full max-w-2xl">
													<div className="relative rounded-2xl overflow-hidden shadow-xl border border-slate-200 dark:border-slate-700">
														<img
															src={previewUrl}
															alt="EcoMiles Share Card"
															className="w-full h-auto"
														/>
													</div>
													<p className="text-xs text-center text-slate-500 dark:text-slate-400 font-medium">
														Xへの投稿・端末の共有メニュー・PNG保存から選んでシェアできます
													</p>
												</div>
											) : null}
										</div>
									</div>

									{/* フッターアクション */}
									<div className="p-5 sm:p-6 border-t border-slate-100 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-wrap gap-3">
										{canWebShare && (
											<Button
												onClick={handleNativeShare}
												disabled={isGenerating}
												className="flex-1 min-w-[160px] bg-emerald-600 hover:bg-emerald-700 text-white font-bold h-12 rounded-2xl gap-2 shadow-md cursor-pointer"
											>
												<Share2 size={18} />
												SNSで共有
											</Button>
										)}

										<Button
											onClick={handleShareToX}
											className="flex-1 min-w-[160px] bg-slate-900 hover:bg-slate-800 dark:bg-white dark:text-slate-900 dark:hover:bg-slate-200 text-white font-bold h-12 rounded-2xl gap-2 shadow-md cursor-pointer"
										>
											<ExternalLink size={18} />
											X (Twitter) に投稿
										</Button>

										<Button
											variant="outline"
											onClick={handleCopyText}
											className="h-12 px-4 rounded-2xl font-bold border-slate-200 dark:border-slate-700 gap-2 cursor-pointer"
										>
											{copiedText ? <Check size={18} /> : <Copy size={18} />}
											文面コピー
										</Button>

										<Button
											variant="outline"
											onClick={downloadImage}
											disabled={!previewUrl || isGenerating}
											className="h-12 px-4 rounded-2xl font-bold border-slate-200 dark:border-slate-700 gap-2 cursor-pointer"
										>
											<Download size={18} />
											画像保存
										</Button>
									</div>
								</>
							) : (
								<form
									onSubmit={handleSavePublicProfile}
									className="p-6 flex-1 overflow-y-auto space-y-5 bg-slate-50 dark:bg-black/40"
								>
									<div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2">
										<h4 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-2">
											<Globe size={16} className="text-emerald-500" />
											公開エコ貢献レポートとは？
										</h4>
										<p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
											専用の公開URL（<code className="font-mono">/u/あなたのハンドル</code>）を作成すると、SNSにURLを貼った際に最新の貢献カード（OGP画像）が自動展開されます。公開されるのは表示名・CO2削減量・ポイント・バッジのみで、位置情報や詳細な活動時刻は公開されません。
										</p>
										{isDemoMode && (
											<p className="text-xs font-bold text-amber-600 dark:text-amber-400 pt-1">
												※ 現在はデモモードのため、公開ページ上の数値は実アクティビティ同期後に反映されます。
											</p>
										)}
									</div>

									<div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4">
										<label className="flex items-center justify-between gap-4 cursor-pointer">
											<div>
												<p className="text-sm font-black text-slate-900 dark:text-white">
													公開プロフィールを有効にする
												</p>
												<p className="text-xs text-slate-500">
													オフにするとURLにアクセスしても非公開（404）になります
												</p>
											</div>
											<input
												type="checkbox"
												checked={isPublicInput}
												onChange={(e) => setIsPublicInput(e.target.checked)}
												className="w-5 h-5 accent-emerald-600 rounded cursor-pointer"
											/>
										</label>

										<div className="space-y-1.5">
											<label
												htmlFor={handleInputId}
												className="block text-xs font-black text-slate-600 dark:text-slate-300"
											>
												ハンドル（URLスラッグ）
											</label>
											<div className="flex items-center rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 overflow-hidden">
												<span className="px-3 text-xs font-mono text-slate-400 border-r border-slate-200 dark:border-slate-700 py-2.5">
													/u/
												</span>
												<input
													id={handleInputId}
													type="text"
													value={handleInput}
													onChange={(e) => setHandleInput(e.target.value)}
													placeholder="eco-athlete"
													className="flex-1 bg-transparent px-3 py-2 text-sm font-mono focus:outline-none"
													required
												/>
											</div>
											<p className="text-[11px] text-slate-400">
												3〜30文字の半角英小文字・数字・ハイフン（先頭は英数字）
											</p>
										</div>

										<div className="space-y-1.5">
											<label
												htmlFor={displayNameInputId}
												className="block text-xs font-black text-slate-600 dark:text-slate-300"
											>
												表示名
											</label>
											<input
												id={displayNameInputId}
												type="text"
												value={displayNameInput}
												onChange={(e) => setDisplayNameInput(e.target.value)}
												maxLength={40}
												className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm focus:outline-none"
												required
											/>
										</div>

										<div className="space-y-1.5">
											<label
												htmlFor={bioInputId}
												className="block text-xs font-black text-slate-600 dark:text-slate-300"
											>
												ひとことメッセージ（任意・120文字まで）
											</label>
											<textarea
												id={bioInputId}
												value={bioInput}
												onChange={(e) => setBioInput(e.target.value)}
												maxLength={120}
												rows={2}
												placeholder="自転車通勤と週末ランで地球に貢献中！"
												className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm focus:outline-none resize-none"
											/>
										</div>

										{profileError && (
											<p className="text-xs font-bold text-red-500">
												{profileError}
											</p>
										)}
									</div>

									<div className="flex justify-end gap-3">
										<Button
											type="button"
											variant="outline"
											onClick={() => setActiveTab("share")}
											className="h-11 px-5 rounded-2xl font-bold cursor-pointer"
										>
											プレビューへ戻る
										</Button>
										<Button
											type="submit"
											disabled={isSavingProfile}
											className="h-11 px-6 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold gap-2 cursor-pointer"
										>
											{isSavingProfile && (
												<Loader2 size={16} className="animate-spin" />
											)}
											設定を保存する
										</Button>
									</div>
								</form>
							)}
						</div>
					</div>,
					document.body,
				)}
		</>
	);
};
