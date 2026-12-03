import { auth, currentUser } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import {
	publicProfileInputSchema,
	suggestHandleFromUser,
} from "@/lib/public-profile";
import { getUserPublicProfileSafe } from "@/lib/stats";

export async function GET() {
	const { userId } = await auth();
	if (!userId) {
		return new NextResponse("Unauthorized", { status: 401 });
	}

	const [clerkUser, existingProfile, realActivityCount] = await Promise.all([
		currentUser(),
		getUserPublicProfileSafe(userId),
		prisma.activity.count({
			where: {
				userId,
				OR: [
					{ intervalsActivityId: null },
					{ NOT: { intervalsActivityId: { startsWith: "demo-" } } },
				],
			},
		}),
	]);

	const defaultDisplayName =
		clerkUser?.firstName || clerkUser?.username || "Athlete";

	return NextResponse.json({
		profile: existingProfile,
		suggestedHandle: suggestHandleFromUser(defaultDisplayName, userId),
		defaultDisplayName,
		hasRealActivities: realActivityCount > 0,
	});
}

export async function PUT(request: Request) {
	const { userId } = await auth();
	if (!userId) {
		return new NextResponse("Unauthorized", { status: 401 });
	}

	let body: unknown;
	try {
		body = await request.json();
	} catch {
		return NextResponse.json(
			{ error: "リクエスト形式が不正です" },
			{ status: 400 },
		);
	}

	const parsed = publicProfileInputSchema.safeParse(body);
	if (!parsed.success) {
		const message =
			parsed.error.issues[0]?.message || "入力内容を確認してください";
		return NextResponse.json({ error: message }, { status: 400 });
	}

	const { handle, displayName, bio, isPublic } = parsed.data;
	const clerkUser = await currentUser();
	const avatarUrl = clerkUser?.imageUrl || null;

	try {
		await prisma.user.upsert({
			where: { id: userId },
			update: {},
			create: {
				id: userId,
				name: displayName,
			},
		});

		const saved = await prisma.publicProfile.upsert({
			where: { userId },
			update: {
				handle,
				displayName,
				avatarUrl,
				bio: bio || null,
				isPublic,
			},
			create: {
				userId,
				handle,
				displayName,
				avatarUrl,
				bio: bio || null,
				isPublic,
			},
			select: {
				handle: true,
				displayName: true,
				avatarUrl: true,
				bio: true,
				isPublic: true,
			},
		});

		return NextResponse.json({
			profile: {
				handle: saved.handle,
				displayName: saved.displayName || displayName,
				avatarUrl: saved.avatarUrl,
				bio: saved.bio,
				isPublic: saved.isPublic,
			},
		});
	} catch (error: unknown) {
		const prismaCode =
			typeof error === "object" && error !== null && "code" in error
				? (error as { code?: string }).code
				: undefined;
		if (prismaCode === "P2002") {
			return NextResponse.json(
				{ error: "このハンドル名はすでに使用されています" },
				{ status: 409 },
			);
		}
		console.error("Failed to save public profile:", error);
		return NextResponse.json(
			{
				error:
					"公開プロフィールの保存に失敗しました（DBマイグレーション未適用の可能性があります）",
			},
			{ status: 500 },
		);
	}
}
