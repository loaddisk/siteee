
interface Env {
    GUESTBOOK_DB: D1Database;
    TURNSTILE_SECRET: string;
}

interface TurnstileResponse {
    success: boolean;
    hostname?: string;
    action?: string;
    "error-codes"?: string[];
}

const SITE_HOSTNAME = "richmondo.dev";
const RATE_LIMIT = 3;
const RATE_WINDOW_SECONDS = 60 * 60;

async function hashIp(ip: string, secret: string): Promise<string> {
    const encoder = new TextEncoder();

    const key = await crypto.subtle.importKey(
        "raw",
        encoder.encode(secret),
        { name: "HMAC", hash: "SHA-256" },
        false,
        ["sign"],
    );

    const signature = await crypto.subtle.sign(
        "HMAC",
        key,
        encoder.encode(ip),
    );

    return Array.from(new Uint8Array(signature))
        .map((byte) => byte.toString(16).padStart(2, "0"))
        .join("");
}

async function verifyTurnstile(
    token: string,
    secret: string,
    ip: string,
): Promise<boolean> {
    const body = new URLSearchParams();

    body.set("secret", secret);
    body.set("response", token);
    body.set("remoteip", ip);

    const response = await fetch(
        "https://challenges.cloudflare.com/turnstile/v0/siteverify",
        {
            method: "POST",
            headers: {
                "Content-Type": "application/x-www-form-urlencoded",
            },
            body,
        },
    );

    if (!response.ok) {
        throw new Error("Turnstile verification service unavailable.");
    }

    const result = await response.json() as TurnstileResponse;

    return (
        result.success === true &&
        result.hostname === SITE_HOSTNAME &&
        result.action === "guestbook"
    );
}

// PUBLIC: Only approved entries are returned.
export const onRequestGet: PagesFunction<Env> = async ({ env }) => {
    try {
        const result = await env.GUESTBOOK_DB
            .prepare(`
                SELECT id, name, location, message, created_at
                FROM guestbook_entries
                WHERE status = 'approved'
                ORDER BY created_at DESC, id DESC
                LIMIT 100
            `)
            .all();

        return Response.json(
            {
                success: true,
                entries: result.results,
            },
            {
                headers: {
                    "Cache-Control": "no-store",
                },
            },
        );
    } catch (error) {
        console.error("Guestbook fetch error:", error);

        return Response.json(
            {
                success: false,
                error: "Unable to load guestbook.",
            },
            { status: 500 },
        );
    }
};

// PUBLIC: New entries are saved as pending.
export const onRequestPost: PagesFunction<Env> = async ({
    request,
    env,
}) => {
    try {
        if (!env.TURNSTILE_SECRET) {
            console.error("TURNSTILE_SECRET is missing.");

            return Response.json(
                {
                    success: false,
                    error: "Guestbook security is not configured.",
                },
                { status: 500 },
            );
        }

        const ip = request.headers.get("CF-Connecting-IP");

        if (!ip) {
            return Response.json(
                {
                    success: false,
                    error: "Unable to verify your connection.",
                },
                { status: 400 },
            );
        }

        const data = await request.json() as {
            name?: string;
            location?: string;
            message?: string;
            turnstileToken?: string;
            website?: string;
        };

        // Honeypot: real visitors should leave this field empty.
        if (
            typeof data.website === "string" &&
            data.website.trim() !== ""
        ) {
            // Return a generic success response without saving anything.
            return Response.json(
                {
                    success: true,
                    message: "Your signature has been received.",
                },
                { status: 201 },
            );
        }

        const name = typeof data.name === "string"
            ? data.name.trim()
            : "";

        const location = typeof data.location === "string"
            ? data.location.trim()
            : "";

        const message = typeof data.message === "string"
            ? data.message.trim()
            : "";

        const token = typeof data.turnstileToken === "string"
            ? data.turnstileToken
            : "";

        if (!name || name.length > 40) {
            return Response.json(
                {
                    success: false,
                    error: "Name must be 1–40 characters.",
                },
                { status: 400 },
            );
        }

        if (location.length > 80) {
            return Response.json(
                {
                    success: false,
                    error: "Location must be 80 characters or fewer.",
                },
                { status: 400 },
            );
        }

        if (!message || message.length > 1000) {
            return Response.json(
                {
                    success: false,
                    error: "Message must be 1–1000 characters.",
                },
                { status: 400 },
            );
        }

        if (!token || token.length > 2048) {
            return Response.json(
                {
                    success: false,
                    error: "Please complete the security check.",
                },
                { status: 400 },
            );
        }

        // Verify the Turnstile token with Cloudflare.
        const verified = await verifyTurnstile(
            token,
            env.TURNSTILE_SECRET,
            ip,
        );

        if (!verified) {
            return Response.json(
                {
                    success: false,
                    error: "Security verification failed. Please try again.",
                },
                { status: 403 },
            );
        }

        // Create a privacy-preserving identifier for rate limiting.
        const ipHash = await hashIp(ip, env.TURNSTILE_SECRET);

        // Atomically start or update this IP's hourly rate-limit window.
        await env.GUESTBOOK_DB
            .prepare(`
                INSERT INTO guestbook_rate_limits
                    (ip_hash, window_start, submission_count)
                VALUES (?, unixepoch(), 1)
                ON CONFLICT(ip_hash) DO UPDATE SET
                    submission_count = CASE
                        WHEN window_start <= unixepoch() - ?
                        THEN 1
                        ELSE submission_count + 1
                    END,
                    window_start = CASE
                        WHEN window_start <= unixepoch() - ?
                        THEN unixepoch()
                        ELSE window_start
                    END
            `)
            .bind(
                ipHash,
                RATE_WINDOW_SECONDS,
                RATE_WINDOW_SECONDS,
            )
            .run();

        const rateLimit = await env.GUESTBOOK_DB
            .prepare(`
                SELECT submission_count
                FROM guestbook_rate_limits
                WHERE ip_hash = ?
            `)
            .bind(ipHash)
            .first<{ submission_count: number }>();

        if (
            !rateLimit ||
            rateLimit.submission_count > RATE_LIMIT
        ) {
            return Response.json(
                {
                    success: false,
                    error: "You've signed the guestbook a few times recently. Please try again later.",
                },
                {
                    status: 429,
                    headers: {
                        "Retry-After": String(RATE_WINDOW_SECONDS),
                    },
                },
            );
        }

        // Save the entry for moderation, not public display.
        await env.GUESTBOOK_DB
            .prepare(`
                INSERT INTO guestbook_entries
                    (name, location, message, status)
                VALUES (?, ?, ?, 'pending')
            `)
            .bind(
                name,
                location || null,
                message,
            )
            .run();

        return Response.json(
            {
                success: true,
                message: "Your signature has been submitted for review!",
            },
            { status: 201 },
        );

    } catch (error) {
        console.error("Guestbook submission error:", error);

        return Response.json(
            {
                success: false,
                error: "Unable to submit your signature right now.",
            },
            { status: 500 },
        );
    }
};
