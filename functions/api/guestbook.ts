
interface Env {
    GUESTBOOK_DB: D1Database;
}

export const onRequestGet: PagesFunction<Env> = async ({ env }) => {
    try {
        const result = await env.GUESTBOOK_DB
            .prepare(`
                SELECT id, name, location, message, created_at
                FROM guestbook_entries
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
            }
        );
    } catch (error) {
        console.error("Guestbook fetch error:", error);

        return Response.json(
            { success: false, error: "Unable to load guestbook." },
            { status: 500 }
        );
    }
};

export const onRequestPost: PagesFunction<Env> = async ({
    request,
    env,
}) => {
    try {
        const data = await request.json() as {
            name?: string;
            location?: string;
            message?: string;
        };

        const name = typeof data.name === "string"
            ? data.name.trim()
            : "";

        const location = typeof data.location === "string"
            ? data.location.trim()
            : "";

        const message = typeof data.message === "string"
            ? data.message.trim()
            : "";

        if (!name || name.length > 40) {
            return Response.json(
                { success: false, error: "Name must be 1–40 characters." },
                { status: 400 }
            );
        }

        if (location.length > 80) {
            return Response.json(
                { success: false, error: "Location must be 80 characters or fewer." },
                { status: 400 }
            );
        }

        if (!message || message.length > 1000) {
            return Response.json(
                { success: false, error: "Message must be 1–1000 characters." },
                { status: 400 }
            );
        }

        await env.GUESTBOOK_DB
            .prepare(`
                INSERT INTO guestbook_entries
                    (name, location, message)
                VALUES (?, ?, ?)
            `)
            .bind(name, location || null, message)
            .run();

        return Response.json(
            { success: true, message: "Your signature has been saved!" },
            { status: 201 }
        );

    } catch (error) {
        console.error("Guestbook submission error:", error);

        return Response.json(
            { success: false, error: "Unable to save your signature." },
            { status: 500 }
        );
    }
};
