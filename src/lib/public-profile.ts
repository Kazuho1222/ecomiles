import { z } from "zod";

export const HANDLE_REGEX = /^[a-z0-9][a-z0-9-]{2,29}$/;

export const RESERVED_HANDLES = new Set([
	"api",
	"dashboard",
	"sign-in",
	"sign-up",
	"privacy",
	"admin",
	"share",
	"u",
	"settings",
	"profile",
	"terms",
	"help",
]);

export const normalizeHandle = (raw: string): string =>
	raw.trim().toLowerCase();

export const publicProfileInputSchema = z.object({
	handle: z
		.string()
		.transform(normalizeHandle)
		.refine((val) => HANDLE_REGEX.test(val), {
			message:
				"ハンドルは3〜30文字の半角英小文字・数字・ハイフンのみ使用できます（先頭は英数字）",
		})
		.refine((val) => !RESERVED_HANDLES.has(val), {
			message: "このハンドル名は予約されているため使用できません",
		}),
	displayName: z
		.string()
		.trim()
		.min(1, "表示名を入力してください")
		.max(40, "表示名は40文字以内で入力してください"),
	bio: z
		.string()
		.trim()
		.max(120, "自己紹介は120文字以内で入力してください")
		.optional()
		.default(""),
	isPublic: z.boolean(),
});

export type PublicProfileInput = z.infer<typeof publicProfileInputSchema>;

/**
 * ユーザー名やIDから初期ハンドル候補を生成する
 */
export const suggestHandleFromUser = (
	name: string | null | undefined,
	userId: string,
): string => {
	const cleanedName = (name || "")
		.toLowerCase()
		.replace(/[^a-z0-9-]+/g, "-")
		.replace(/^-+|-+$/g, "");
	const suffix = userId
		.replace(/^user_/, "")
		.toLowerCase()
		.replace(/[^a-z0-9]/g, "")
		.slice(-6);

	const base =
		cleanedName.length >= 3
			? cleanedName.slice(0, 22)
			: `eco-${suffix || "athlete"}`;
	const candidate = `${base}${cleanedName.length >= 3 && suffix ? `-${suffix.slice(0, 4)}` : ""}`
		.replace(/-+/g, "-")
		.replace(/^-+|-+$/g, "")
		.slice(0, 30);

	if (HANDLE_REGEX.test(candidate) && !RESERVED_HANDLES.has(candidate)) {
		return candidate;
	}
	return `eco-${(suffix || "user").padEnd(3, "0")}`.slice(0, 30);
};

const ensureUrlScheme = (raw: string): string => {
	const trimmed = raw.trim().replace(/\/+$/, "");
	if (/^https?:\/\//i.test(trimmed)) {
		return trimmed;
	}
	const scheme = trimmed.startsWith("localhost") ? "http://" : "https://";
	return `${scheme}${trimmed}`;
};

export const getAppBaseUrl = (): string => {
	const raw =
		process.env.NEXT_PUBLIC_APP_URL ||
		process.env.VERCEL_PROJECT_PRODUCTION_URL ||
		process.env.VERCEL_URL ||
		"https://ecomiles-omega.vercel.app";

	const normalized = ensureUrlScheme(raw);
	try {
		new URL(normalized);
		return normalized;
	} catch {
		return "https://ecomiles-omega.vercel.app";
	}
};
