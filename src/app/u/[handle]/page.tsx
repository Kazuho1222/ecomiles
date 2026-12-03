import {
	ArrowRight,
	Award,
	Coins,
	Leaf,
	Route,
	Snowflake,
	Trees,
} from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Footer } from "@/components/Footer";
import { BADGE_DEFINITIONS } from "@/lib/badges";
import {
	normalizeSharePeriod,
	SHARE_PERIOD_LABELS,
	type SharePeriod,
} from "@/lib/eco-utils";
import { getPublicProfileByHandle } from "@/lib/stats";
import { formatDate } from "@/lib/utils";

export const dynamic = "force-dynamic";

interface PublicProfilePageProps {
	params: Promise<{ handle: string }>;
	searchParams: Promise<{ period?: string }>;
}

const PERIOD_OPTIONS: SharePeriod[] = ["total", "month", "week"];

export async function generateMetadata({
	params,
	searchParams,
}: PublicProfilePageProps): Promise<Metadata> {
	const { handle } = await params;
	const { period: rawPeriod } = await searchParams;
	const period = normalizeSharePeriod(rawPeriod);
	const data = await getPublicProfileByHandle(handle);

	if (!data) {
		return {
			title: "プロフィールが見つかりません | EcoMiles",
		};
	}

	const metrics = data.metricsByPeriod[period];
	const periodLabel = SHARE_PERIOD_LABELS[period];
	const title = `${data.profile.displayName} (@${data.profile.handle}) のエコ貢献レポート | EcoMiles`;
	const description = `${periodLabel}のCO2削減量 ${metrics.totalCO2Reduction.toFixed(2)}kg（杉の木 ${metrics.cedarTrees.toFixed(2)}本分）・移動距離 ${metrics.totalDistance.toFixed(1)}km・${metrics.totalPoints.toLocaleString()}pts。`;

	return {
		title,
		description,
		openGraph: {
			title,
			description,
			type: "profile",
			url: `/u/${data.profile.handle}`,
		},
		twitter: {
			card: "summary_large_image",
			title,
			description,
		},
	};
}

export default async function PublicProfilePage({
	params,
	searchParams,
}: PublicProfilePageProps) {
	const { handle } = await params;
	const { period: rawPeriod } = await searchParams;
	const period = normalizeSharePeriod(rawPeriod);
	const data = await getPublicProfileByHandle(handle);

	if (!data) {
		notFound();
	}

	const metrics = data.metricsByPeriod[period];
	const initial = (data.profile.displayName || "A").slice(0, 1).toUpperCase();
	const badgeIconByName = new Map(
		BADGE_DEFINITIONS.map((b) => [b.name, b.icon]),
	);

	return (
		<div className="flex min-h-screen flex-col items-center justify-between p-6 lg:p-16 bg-slate-50 dark:bg-black text-slate-900 dark:text-slate-100">
			<main className="w-full max-w-4xl flex-1 space-y-10">
				{/* トップナビ */}
				<header className="flex items-center justify-between">
					<Link
						href="/"
						className="text-3xl font-black tracking-tighter text-emerald-600 dark:text-emerald-500"
					>
						EcoMiles
					</Link>
					<Link
						href="/"
						className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black shadow-md transition-all"
					>
						EcoMilesを始める
						<ArrowRight size={14} />
					</Link>
				</header>

				{/* プロフィールヘッダー */}
				<section className="p-8 lg:p-10 rounded-[2.5rem] bg-linear-to-br from-emerald-600 via-teal-600 to-cyan-700 text-white shadow-xl relative overflow-hidden">
					<div className="relative z-10 flex flex-col sm:flex-row sm:items-center justify-between gap-6">
						<div className="flex items-center gap-5">
							{data.profile.avatarUrl ? (
								<img
									src={data.profile.avatarUrl}
									alt={data.profile.displayName}
									className="w-20 h-20 rounded-full border-4 border-white/30 object-cover shadow-lg shrink-0"
								/>
							) : (
								<div className="w-20 h-20 rounded-full bg-white/20 border-4 border-white/30 flex items-center justify-center text-3xl font-black shrink-0">
									{initial}
								</div>
							)}
							<div>
								<p className="text-xs font-black uppercase tracking-[0.2em] text-emerald-100/80 mb-1">
									EcoMiles Athlete Report
								</p>
								<h1 className="text-3xl font-black tracking-tight">
									{data.profile.displayName}
								</h1>
								<p className="text-sm font-bold text-emerald-100/90">
									@{data.profile.handle}
								</p>
								{data.profile.bio && (
									<p className="mt-2 text-sm text-white/90 max-w-xl leading-relaxed">
										{data.profile.bio}
									</p>
								)}
							</div>
						</div>

						{/* 期間切り替え */}
						<div className="flex items-center gap-1.5 bg-black/20 p-1.5 rounded-2xl self-start sm:self-center">
							{PERIOD_OPTIONS.map((option) => {
								const isActive = option === period;
								return (
									<Link
										key={option}
										href={
											option === "total"
												? `/u/${data.profile.handle}`
												: `/u/${data.profile.handle}?period=${option}`
										}
										className={`px-4 py-2 rounded-xl text-xs font-black transition-all ${
											isActive
												? "bg-white text-emerald-700 shadow-sm"
												: "text-white/80 hover:text-white hover:bg-white/10"
										}`}
									>
										{SHARE_PERIOD_LABELS[option]}
									</Link>
								);
							})}
						</div>
					</div>
				</section>

				{/* 環境貢献メトリクス */}
				<section className="grid grid-cols-1 md:grid-cols-2 gap-6">
					<div className="p-8 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm flex flex-col justify-between">
						<div className="flex items-center gap-3 mb-4">
							<div className="p-2.5 rounded-xl bg-emerald-100 dark:bg-emerald-900/40 text-emerald-600 dark:text-emerald-400">
								<Leaf size={24} />
							</div>
							<div>
								<p className="text-xs font-bold text-slate-400 uppercase tracking-wider">
									{SHARE_PERIOD_LABELS[period]}の貢献
								</p>
								<h2 className="text-lg font-black">CO2削減量</h2>
							</div>
						</div>
						<div className="flex items-baseline gap-2">
							<span className="text-5xl font-black tracking-tight tabular-nums text-emerald-600 dark:text-emerald-400">
								{metrics.totalCO2Reduction.toFixed(2)}
							</span>
							<span className="text-xl font-black text-slate-400">kg</span>
						</div>
					</div>

					<div className="grid grid-cols-2 gap-4">
						<div className="p-6 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm">
							<div className="flex items-center gap-2 text-cyan-600 dark:text-cyan-400 mb-2">
								<Snowflake size={18} />
								<span className="text-xs font-black">守った氷</span>
							</div>
							<p className="text-2xl font-black tabular-nums">
								{metrics.iceSaved.toFixed(1)}
								<span className="text-xs ml-1 text-slate-400">kg</span>
							</p>
						</div>

						<div className="p-6 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm">
							<div className="flex items-center gap-2 text-green-600 dark:text-green-400 mb-2">
								<Trees size={18} />
								<span className="text-xs font-black">杉の木換算</span>
							</div>
							<p className="text-2xl font-black tabular-nums">
								{metrics.cedarTrees.toFixed(2)}
								<span className="text-xs ml-1 text-slate-400">本</span>
							</p>
						</div>

						<div className="p-6 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm">
							<div className="flex items-center gap-2 text-amber-500 mb-2">
								<Coins size={18} />
								<span className="text-xs font-black">エコポイント</span>
							</div>
							<p className="text-2xl font-black tabular-nums">
								{metrics.totalPoints.toLocaleString()}
								<span className="text-xs ml-1 text-slate-400">pts</span>
							</p>
						</div>

						<div className="p-6 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm">
							<div className="flex items-center gap-2 text-indigo-500 mb-2">
								<Route size={18} />
								<span className="text-xs font-black">エコ移動距離</span>
							</div>
							<p className="text-2xl font-black tabular-nums">
								{metrics.totalDistance.toFixed(1)}
								<span className="text-xs ml-1 text-slate-400">km</span>
							</p>
						</div>
					</div>
				</section>

				{/* 獲得バッジ */}
				<section className="p-8 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm">
					<div className="flex items-center justify-between mb-6">
						<h2 className="text-xl font-black flex items-center gap-2">
							<Award className="text-amber-500" />
							獲得バッジ
						</h2>
						<span className="text-xs font-bold text-slate-400">
							{data.badges.length} / {BADGE_DEFINITIONS.length}
						</span>
					</div>

					{data.badges.length > 0 ? (
						<div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
							{data.badges.map((badge) => (
								<div
									key={badge.name}
									className="flex items-center gap-3 p-4 rounded-2xl bg-amber-50/70 dark:bg-amber-900/10 border border-amber-200/70 dark:border-amber-900/30"
								>
									<span className="text-2xl leading-none shrink-0">
										{badgeIconByName.get(badge.name) || "🏅"}
									</span>
									<div className="min-w-0">
										<p className="text-sm font-black text-amber-950 dark:text-amber-200 truncate">
											{badge.name}
										</p>
										<p className="text-[11px] font-bold text-amber-700/70 dark:text-amber-400/70">
											{formatDate(badge.awardedAt)}
										</p>
									</div>
								</div>
							))}
						</div>
					) : (
						<p className="text-sm text-slate-500">
							まだ獲得したバッジはありません。
						</p>
					)}
				</section>

				{/* CTA */}
				<section className="p-8 rounded-3xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900 flex flex-col sm:flex-row items-center justify-between gap-6">
					<div>
						<h2 className="text-lg font-black text-emerald-950 dark:text-emerald-100">
							あなたの日々の移動も、地球への貢献に。
						</h2>
						<p className="text-sm text-emerald-800/80 dark:text-emerald-300/80 mt-1">
							Intervals.icu と連携するだけで、サイクリングやランニングの CO2 削減量を自動可視化します。
						</p>
					</div>
					<Link
						href="/"
						className="shrink-0 inline-flex items-center gap-2 px-6 py-3 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-black shadow-md transition-all"
					>
						無料で始める
						<ArrowRight size={16} />
					</Link>
				</section>
			</main>

			<Footer className="mt-16" />
		</div>
	);
}
