import { UserButton } from "@clerk/nextjs";
import { auth, currentUser } from "@clerk/nextjs/server";
import { redirect } from "next/navigation";
import { ActivityCalendar } from "@/components/ActivityCalendar";
import { BadgeList } from "@/components/BadgeList";
import { CollectiveImpactCard } from "@/components/CollectiveImpact";
import { DashboardDrilldown } from "@/components/DashboardDrilldown";
import { Footer } from "@/components/Footer";
import { Leaderboard } from "@/components/Leaderboard";
import { RecentAchievementsTracker } from "@/components/RecentAchievementsTracker";
import { ShareModal } from "@/components/ShareModal";
import { SmartAutoSync } from "@/components/SmartAutoSync";
import { checkAndAwardBadges } from "@/lib/badge-service";
import { BADGE_DEFINITIONS } from "@/lib/badges";
import {
	calculateCedarTreeEquivalent,
	calculateCO2Reduction,
	calculateEarthLifespanExtension,
	calculateIceMeltingPrevention,
	calculateLEDBulbHours,
	calculateSmartphoneCharges,
} from "@/lib/eco-utils";
import prisma from "@/lib/prisma";
import { suggestHandleFromUser } from "@/lib/public-profile";
import {
	getActivityCalendarStats,
	getCollectiveImpact,
	getLeaderboard,
	getUserPublicProfileSafe,
	getUserSharePeriodMetrics,
} from "@/lib/stats";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
	const { userId } = await auth();
	const clerkUser = await currentUser();

	if (!userId) {
		redirect("/");
	}

	// ページ表示時にバッジ獲得をチェック
	try {
		await checkAndAwardBadges(userId);
	} catch (error) {
		console.error("Failed to check badges:", error);
	}

	const user = await prisma.user.findUnique({
		where: { id: userId },
		include: {
			activities: {
				orderBy: { activityDate: "desc" },
				take: 20,
			},
			badges: {
				include: {
					badge: true,
				},
				orderBy: { awardedAt: "desc" },
			},
		},
	});

	const isDemoMode = user?.activities.some((a) =>
		a.intervalsActivityId?.startsWith("demo-"),
	);

	// デモモードかどうかに応じて、集計対象からデモデータを除外するか決定する
	const activityFilter = isDemoMode
		? { userId }
		: {
				userId,
				NOT: {
					intervalsActivityId: {
						startsWith: "demo-",
					},
				},
			};

	const pointFilter = isDemoMode
		? { userId }
		: {
				userId,
				NOT: {
					description: {
						contains: "Demo Activity",
					},
				},
			};

	// 全期間の統計を個別に取得（不整合を防ぐため）
	const [userStats, pointsStats] = await Promise.all([
		prisma.activity.aggregate({
			where: activityFilter,
			_sum: {
				distance: true,
			},
		}),
		prisma.point.aggregate({
			where: pointFilter,
			_sum: {
				points: true,
			},
		}),
	]);

	const [
		leaderboardEntries,
		collectiveImpact,
		calendarStats,
		sharePeriodMetrics,
		publicProfile,
	] = await Promise.all([
		getLeaderboard(5),
		getCollectiveImpact(),
		getActivityCalendarStats(userId),
		getUserSharePeriodMetrics(userId, Boolean(isDemoMode)),
		getUserPublicProfileSafe(userId),
	]);

	const totalPoints = pointsStats._sum.points || 0;
	const totalDistance = userStats._sum.distance || 0;

	const totalCO2Reduction = calculateCO2Reduction(totalDistance);
	const lifespanExtension = calculateEarthLifespanExtension(totalCO2Reduction);
	const iceSaved = calculateIceMeltingPrevention(totalCO2Reduction);
	const cedarTrees = calculateCedarTreeEquivalent(totalCO2Reduction);
	const smartphoneCharges = calculateSmartphoneCharges(totalCO2Reduction);
	const ledBulbHours = calculateLEDBulbHours(totalCO2Reduction);

	const dashboardData = {
		totalPoints,
		totalCO2Reduction,
		lifespanExtension,
		iceSaved,
		cedarTrees,
		smartphoneCharges,
		ledBulbHours,
	};

	const shareUserName =
		user?.name || clerkUser?.firstName || clerkUser?.username || "Athlete";
	const badgeIconByName = new Map(
		BADGE_DEFINITIONS.map((b) => [b.name, b.icon]),
	);
	const earnedBadges = (user?.badges || []).map((ub) => ({
		name: ub.badge.name,
		icon: badgeIconByName.get(ub.badge.name) || "🏅",
	}));
	const suggestedHandle = suggestHandleFromUser(shareUserName, userId);

	return (
		<main className="flex min-h-screen flex-col items-center p-6 lg:p-12 bg-slate-50 dark:bg-black">
			{isDemoMode && (
				<div className="w-full max-w-5xl mb-8 bg-amber-50 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-900 rounded-2xl p-4 flex items-center justify-between gap-4 flex-wrap">
					<div className="flex items-center gap-3">
						<div className="p-2 bg-amber-100 dark:bg-amber-900/40 rounded-xl text-amber-600 dark:text-amber-400">
							<span className="text-lg">💡</span>
						</div>
						<div>
							<p className="text-sm font-black text-amber-900 dark:text-amber-200 tracking-tight">
								現在はデモモードで表示しています
							</p>
							<p className="text-[10px] font-bold text-amber-700 dark:text-amber-400">
								実際のアクティビティを同期するには Intervals.icu
								と連携してください。
							</p>
						</div>
					</div>
					<div className="flex gap-2">
						<a
							href="/api/intervals/auth"
							className="px-4 py-2 bg-purple-600 hover:bg-purple-700 text-white text-[10px] font-black rounded-xl transition-all shadow-sm"
						>
							Intervals.icuと連携
						</a>
					</div>
				</div>
			)}

			<div className="z-10 max-w-5xl w-full flex flex-col md:flex-row items-center justify-between mb-12 gap-6">
				<div className="flex flex-col items-center md:items-start">
					<h1 className="text-4xl font-black text-emerald-600 dark:text-emerald-500 tracking-tighter">
						EcoMiles
					</h1>
					<p className="text-slate-400 font-bold text-xs tracking-[0.3em] mt-1">
						アスリート・ダッシュボード
					</p>
				</div>

				<div className="flex items-center gap-6 bg-white dark:bg-slate-900 p-2 pl-6 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm">
					<div className="flex flex-col items-end">
						<p className="text-[10px] font-black text-slate-400 tracking-widest">
							おかえりなさい
						</p>
						<p className="text-sm font-black text-slate-900 dark:text-slate-100">
							{user?.name ||
								clerkUser?.firstName ||
								clerkUser?.username ||
								"アスリート"}
						</p>
					</div>
					<div className="h-8 w-px bg-slate-100 dark:bg-slate-800" />
					<div className="flex items-center gap-3">
						<ShareModal
							metricsByPeriod={sharePeriodMetrics}
							userName={shareUserName}
							avatarUrl={clerkUser?.imageUrl}
							earnedBadges={earnedBadges}
							isDemoMode={Boolean(isDemoMode)}
							initialPublicProfile={publicProfile}
							suggestedHandle={suggestedHandle}
							variant="compact"
						/>

						{user?.intervalsConnected ? (
							<div className="flex items-center gap-2 px-3 py-1 bg-purple-50 dark:bg-purple-950/30 rounded-full border border-purple-100 dark:border-purple-900">
								<span className="h-2 w-2 rounded-full bg-purple-500" />
								<span className="text-[10px] font-black text-purple-600 dark:text-purple-400 tracking-wider">
									Intervals連携済み
								</span>
							</div>
						) : (
							<a
								href="/api/intervals/auth"
								className="flex items-center gap-1.5 px-3 py-1 bg-slate-100 dark:bg-slate-800 hover:bg-purple-50 dark:hover:bg-purple-950/20 text-slate-500 hover:text-purple-600 rounded-full border border-slate-200 dark:border-slate-700 hover:border-purple-200 transition-colors text-[10px] font-bold"
							>
								<span className="h-1.5 w-1.5 rounded-full bg-slate-400" />
								Intervals連携
							</a>
						)}
						<UserButton
							appearance={{
								elements: {
									userButtonAvatarBox: "w-10 h-10 border-2 border-emerald-500",
								},
							}}
						/>
					</div>
				</div>
			</div>

			{/* メインコンテンツ: 履歴・統計 & サイドバー */}
			<DashboardDrilldown
				dashboardData={dashboardData}
				activities={user?.activities || []}
				intervalsConnected={!!user?.intervalsConnected}
				key={user?.id}
				sidebarTop={<BadgeList key="badges" userBadges={user?.badges || []} />}
				wideContent={
					<div className="space-y-12">
						<ActivityCalendar key="calendar" stats={calendarStats} />
						<CollectiveImpactCard
							key="impact"
							data={collectiveImpact}
							userCO2Reduction={totalCO2Reduction}
						/>
					</div>
				}
				sidebarBottom={
					<Leaderboard key="leaderboard" entries={leaderboardEntries} />
				}
			/>

			<Footer className="mt-auto" />

			{/* ログイン時・復帰時のスマート自動同期 */}
			<SmartAutoSync
				userId={userId}
				intervalsConnected={!!user?.intervalsConnected}
				isDemoMode={isDemoMode}
			/>

			{/* 裏側での同期（WebHookやスマート自動同期等）を検知して通知する */}
			<RecentAchievementsTracker
				userId={userId}
				activities={user?.activities || []}
				badges={user?.badges || []}
			/>
		</main>
	);
}
