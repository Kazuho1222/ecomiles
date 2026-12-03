import {
	buildEcoImpactMetrics,
	calculateCedarTreeEquivalent,
	calculateCO2Reduction,
	calculateEarthLifespanExtension,
	calculateIceMeltingPrevention,
	type EcoImpactMetrics,
	type SharePeriod,
} from "@/lib/eco-utils";
import { normalizeHandle } from "@/lib/public-profile";
import prisma from "./prisma";

export const getCollectiveImpact = async () => {
	const stats = await prisma.activity.aggregate({
		where: {
			NOT: {
				intervalsActivityId: {
					startsWith: "demo-",
				},
			},
		},
		_sum: {
			distance: true,
		},
		_count: {
			id: true,
		},
	});

	const hasProductionData = (stats._count.id || 0) > 0;

	// 本物のアクティビティが1件もない場合は、デモデータも含めて集計する（デモモード用のフォールバック）
	const finalStats = hasProductionData
		? stats
		: await prisma.activity.aggregate({
				_sum: {
					distance: true,
				},
				_count: {
					id: true,
				},
			});

	const totalDistance = finalStats._sum.distance || 0;
	const totalActivities = finalStats._count.id || 0;
	const totalCO2Reduction = calculateCO2Reduction(totalDistance);

	return {
		totalDistance,
		totalActivities,
		totalCO2Reduction,
		lifespanExtension: calculateEarthLifespanExtension(totalCO2Reduction),
		iceSaved: calculateIceMeltingPrevention(totalCO2Reduction),
		cedarTrees: calculateCedarTreeEquivalent(totalCO2Reduction),
	};
};

export const getLeaderboard = async (limit = 5) => {
	// 1. ポイントテーブルでユーザーごとに合計ポイントを集計し、降順でソートして制限件数分取得
	// デモ活動によるポイントを除外
	const pointAggregates = await prisma.point.groupBy({
		by: ["userId"],
		where: {
			NOT: {
				description: {
					contains: "Demo Activity",
				},
			},
		},
		_sum: {
			points: true,
		},
		orderBy: {
			_sum: {
				points: "desc",
			},
		},
		take: limit,
	});

	// 本物のポイントデータがない場合は、デモデータも含めて集計する（デモモード用のフォールバック）
	const finalAggregates =
		pointAggregates.length > 0
			? pointAggregates
			: await prisma.point.groupBy({
					by: ["userId"],
					_sum: {
						points: true,
					},
					orderBy: {
						_sum: {
							points: "desc",
						},
					},
					take: limit,
				});

	if (finalAggregates.length === 0) return [];

	// 2. ランクインしたユーザーの情報を取得
	const userIds = finalAggregates.map((item) => item.userId);
	const users = await prisma.user.findMany({
		where: {
			id: { in: userIds },
		},
		select: {
			id: true,
			name: true,
		},
	});

	// 3. 集計結果とユーザー情報をマッピングし、元の順序（ポイント順）を維持
	const leaderboard = pointAggregates
		.map((item) => {
			const user = users.find((u) => u.id === item.userId);
			return {
				id: item.userId,
				name: user?.name || "Anonymous Athlete",
				totalPoints: item._sum.points || 0,
			};
		})
		.filter((item) => item.totalPoints > 0);

	return leaderboard;
};

export const getActivityCalendarStats = async (userId: string) => {
	const sixMonthsAgo = new Date();
	sixMonthsAgo.setMonth(sixMonthsAgo.getMonth() - 6);
	sixMonthsAgo.setHours(0, 0, 0, 0);

	const activities = await prisma.activity.findMany({
		where: {
			userId,
			activityDate: {
				gte: sixMonthsAgo,
			},
		},
		select: {
			activityDate: true,
			distance: true,
			activityType: true,
		},
	});

	// 日付ごとの統計を集計
	const stats: Record<string, { total: number; types: Record<string, number> }> =
		{};

	for (const activity of activities) {
		// 日本時間基準でYYYY-MM-DD形式のキーを生成
		const dateKey = activity.activityDate.toLocaleDateString("sv-SE", {
			timeZone: "Asia/Tokyo",
		});

		if (!stats[dateKey]) {
			stats[dateKey] = { total: 0, types: {} };
		}

		stats[dateKey].total += activity.distance;
		stats[dateKey].types[activity.activityType] =
			(stats[dateKey].types[activity.activityType] || 0) + activity.distance;
	}

	return stats;
};

const JST_OFFSET_MS = 9 * 60 * 60 * 1000;

/**
 * 日本時間（Asia/Tokyo）を基準に期間（今月・今週）の開始UTC日時を返す
 */
export const getPeriodStartDateJst = (
	period: SharePeriod,
	now: Date = new Date(),
): Date | null => {
	if (period === "total") return null;

	const jstShifted = new Date(now.getTime() + JST_OFFSET_MS);
	const year = jstShifted.getUTCFullYear();
	const month = jstShifted.getUTCMonth();
	const date = jstShifted.getUTCDate();

	if (period === "month") {
		return new Date(Date.UTC(year, month, 1, 0, 0, 0) - JST_OFFSET_MS);
	}

	// week: 月曜 00:00 JST 開始
	const dayOfWeek = jstShifted.getUTCDay(); // 0=Sun..6=Sat
	const daysSinceMonday = (dayOfWeek + 6) % 7;
	return new Date(
		Date.UTC(year, month, date - daysSinceMonday, 0, 0, 0) - JST_OFFSET_MS,
	);
};

export const getUserEcoImpactSummary = async (
	userId: string,
	options: { includeDemo?: boolean; period?: SharePeriod } = {},
): Promise<EcoImpactMetrics> => {
	const { includeDemo = false, period = "total" } = options;
	const startDate = getPeriodStartDateJst(period);

	const activityWhere = {
		userId,
		...(startDate ? { activityDate: { gte: startDate } } : {}),
		...(!includeDemo
			? {
					OR: [
						{ intervalsActivityId: null },
						{ NOT: { intervalsActivityId: { startsWith: "demo-" } } },
					],
				}
			: {}),
	};

	const activityAgg = await prisma.activity.aggregate({
		where: activityWhere,
		_sum: {
			distance: true,
			pointsAwarded: true,
		},
		_count: {
			id: true,
		},
	});

	let totalPoints = activityAgg._sum.pointsAwarded || 0;

	// 全期間（total）は Point テーブルの集計を優先してダッシュボード総計と一致させる
	if (period === "total") {
		const pointAgg = await prisma.point.aggregate({
			where: includeDemo
				? { userId }
				: {
						userId,
						NOT: {
							description: {
								contains: "Demo Activity",
							},
						},
					},
			_sum: {
				points: true,
			},
		});
		if (typeof pointAgg._sum.points === "number") {
			totalPoints = pointAgg._sum.points;
		}
	}

	return buildEcoImpactMetrics(
		activityAgg._sum.distance || 0,
		totalPoints,
		activityAgg._count.id || 0,
	);
};

export const getUserSharePeriodMetrics = async (
	userId: string,
	includeDemo: boolean,
): Promise<Record<SharePeriod, EcoImpactMetrics>> => {
	const [total, month, week] = await Promise.all([
		getUserEcoImpactSummary(userId, { includeDemo, period: "total" }),
		getUserEcoImpactSummary(userId, { includeDemo, period: "month" }),
		getUserEcoImpactSummary(userId, { includeDemo, period: "week" }),
	]);

	return { total, month, week };
};

export interface PublicProfileSummary {
	handle: string;
	displayName: string;
	avatarUrl: string | null;
	bio: string | null;
	isPublic: boolean;
}

export const getUserPublicProfileSafe = async (
	userId: string,
): Promise<PublicProfileSummary | null> => {
	try {
		const profile = await prisma.publicProfile.findUnique({
			where: { userId },
			select: {
				handle: true,
				displayName: true,
				avatarUrl: true,
				bio: true,
				isPublic: true,
			},
		});
		if (!profile) return null;
		return {
			handle: profile.handle,
			displayName: profile.displayName || "Athlete",
			avatarUrl: profile.avatarUrl,
			bio: profile.bio,
			isPublic: profile.isPublic,
		};
	} catch (error) {
		// マイグレーション適用前の環境でもダッシュボード全体を落とさない
		console.warn("Failed to load public profile (migration may be pending):", error);
		return null;
	}
};

export interface PublicProfilePageData {
	profile: {
		userId: string;
		handle: string;
		displayName: string;
		avatarUrl: string | null;
		bio: string | null;
	};
	metricsByPeriod: Record<SharePeriod, EcoImpactMetrics>;
	badges: {
		name: string;
		description: string;
		awardedAt: Date;
	}[];
}

export const getPublicProfileByHandle = async (
	rawHandle: string,
): Promise<PublicProfilePageData | null> => {
	const handle = normalizeHandle(rawHandle);
	try {
		const profile = await prisma.publicProfile.findUnique({
			where: { handle },
			include: {
				user: {
					select: {
						name: true,
						badges: {
							include: {
								badge: true,
							},
							orderBy: { awardedAt: "desc" },
						},
					},
				},
			},
		});

		if (!profile?.isPublic) {
			return null;
		}

		const metricsByPeriod = await getUserSharePeriodMetrics(
			profile.userId,
			false, // 公開ページは実アクティビティのみ集計
		);

		return {
			profile: {
				userId: profile.userId,
				handle: profile.handle,
				displayName: profile.displayName || profile.user.name || "Athlete",
				avatarUrl: profile.avatarUrl,
				bio: profile.bio,
			},
			metricsByPeriod,
			badges: profile.user.badges.map((ub) => ({
				name: ub.badge.name,
				description: ub.badge.description,
				awardedAt: ub.awardedAt,
			})),
		};
	} catch (error) {
		console.warn("Failed to fetch public profile by handle:", error);
		return null;
	}
};
