
interface Env {
    GUESTBOOK_DB: D1Database;
}

interface ModerationEntry {
    id: number;
    name: string;
    location: string | null;
    message: string;
    status: "pending" | "approved" | "rejected";
    created_at: string;
}

function jsonResponse(
    data: Record<string, unknown>,
    status = 200,
): Response {
    return Response.json(data, {
        status,
        headers: {
            "Cache-Control": "no-store",
        },
    });
}

export const onRequest: PagesFunction<Env> = async ({
    request,
    env,
}) => {
    try {
        if (!env.GUESTBOOK_DB) {
            console.error("GUESTBOOK_DB binding is missing.");

            return jsonResponse({
                success: false,
                error: "Database unavailable.",
            }, 500);
        }

        // GET: Retrieve pending entries.
        if (request.method === "GET") {
            const result = await env.GUESTBOOK_DB
                .prepare(`
                    SELECT
                        id,
                        name,
                        location,
                        message,
                        status,
                        created_at
                    FROM guestbook_entries
                    WHERE status = 'pending'
                    ORDER BY created_at ASC, id ASC
                    LIMIT 100
                `)
                .all<ModerationEntry>();

            return jsonResponse({
                success: true,
                entries: result.results,
            });
        }

        // PATCH: Approve or reject a pending entry.
        if (request.method === "PATCH") {
            const data = await request.json() as {
                id?: number;
                status?: string;
            };

            const id = data.id;
            const status = data.status;

            if (
                !Number.isSafeInteger(id) ||
                (id as number) < 1
            ) {
                return jsonResponse({
                    success: false,
                    error: "Invalid entry ID.",
                }, 400);
            }

            if (
                status !== "approved" &&
                status !== "rejected"
            ) {
                return jsonResponse({
                    success: false,
                    error: "Invalid moderation status.",
                }, 400);
            }

            const result = await env.GUESTBOOK_DB
                .prepare(`
                    UPDATE guestbook_entries
                    SET
                        status = ?,
                        moderated_at = CURRENT_TIMESTAMP
                    WHERE id = ?
                    AND status = 'pending'
                `)
                .bind(status, id)
                .run();

            if (!result.meta.changes) {
                return jsonResponse({
                    success: false,
                    error: "Entry not found or already moderated.",
                }, 404);
            }

            return jsonResponse({
                success: true,
                message: status === "approved"
                    ? "Entry approved."
                    : "Entry rejected.",
            });
        }

        // DELETE: Permanently delete a pending entry.
        if (request.method === "DELETE") {
            const data = await request.json() as {
                id?: number;
            };

            const id = data.id;

            if (
                !Number.isSafeInteger(id) ||
                (id as number) < 1
            ) {
                return jsonResponse({
                    success: false,
                    error: "Invalid entry ID.",
                }, 400);
            }

            const result = await env.GUESTBOOK_DB
                .prepare(`
                    DELETE FROM guestbook_entries
                    WHERE id = ?
                    AND status = 'pending'
                `)
                .bind(id)
                .run();

            if (!result.meta.changes) {
                return jsonResponse({
                    success: false,
                    error: "Entry not found or already moderated.",
                }, 404);
            }

            return jsonResponse({
                success: true,
                message: "Entry deleted.",
            });
        }

        return jsonResponse({
            success: false,
            error: "Method not allowed.",
        }, 405);

    } catch (error) {
        console.error("Moderation API error:", error);

        return jsonResponse({
            success: false,
            error: "Unable to process moderation request.",
        }, 500);
    }
};
