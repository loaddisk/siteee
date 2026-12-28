
interface GuestbookEntry {
    id: number;
    name: string;
    location: string | null;
    message: string;
    status: string;
    created_at: string;
}

interface GuestbookResponse {
    success: boolean;
    entries?: GuestbookEntry[];
    error?: string;
    message?: string;
}

const API_URL = "/moderation/api";

function initModeration() {
    const list = document.getElementById("moderation-list");
    const status = document.getElementById("moderation-status");
    const count = document.getElementById("moderation-count");
    const refresh = document.getElementById("moderation-refresh");

    // This script is imported globally, so do nothing on other pages.
    if (!list || !status || !count || !refresh) return;

    // Avoid attaching duplicate listeners after SPA navigation.
    if (list.dataset.initialized === "true") return;
    list.dataset.initialized = "true";

    let busy = false;

    function setStatus(message: string) {
        status!.textContent = message;
    }

    async function request(
        method: string,
        body?: { id: number; status?: string },
    ) {
        const response = await fetch(API_URL, {
            method,
            headers: {
                "Content-Type": "application/json",
            },
            credentials: "same-origin",
            cache: "no-store",
            ...(body ? { body: JSON.stringify(body) } : {}),
        });

        let data: GuestbookResponse;

        try {
            data = await response.json();
        } catch {
            throw new Error(
                "The server returned an unexpected response. You may need to sign in again.",
            );
        }

        if (!response.ok || !data.success) {
            throw new Error(
                data.error || data.message || `Request failed (${response.status}).`,
            );
        }

        return data;
    }

    function makeButton(
        label: string,
        action: () => Promise<void>,
        extraClass = "",
    ) {
        const button = document.createElement("button");

        button.type = "button";
        button.className = `moderation-button ${extraClass}`.trim();
        button.textContent = label;

        button.addEventListener("click", action);

        return button;
    }

    function renderEntry(entry: GuestbookEntry) {
        const article = document.createElement("article");
        article.className = "moderation-entry";

        const header = document.createElement("div");
        header.className = "moderation-entry-header";

        const name = document.createElement("span");
        name.className = "moderation-entry-name";
        name.textContent = entry.name;

        const meta = document.createElement("span");
        meta.className = "moderation-entry-meta";

        const details = [
            entry.location,
            entry.created_at,
            `#${entry.id}`,
        ].filter(Boolean);

        meta.textContent = details.join(" · ");

        header.append(name, meta);

        const message = document.createElement("p");
        message.className = "moderation-entry-message";
        message.textContent = entry.message;

        const actions = document.createElement("div");
        actions.className = "moderation-actions";

        const approve = makeButton("Approve", async () => {
            await performAction(
                approve,
                () => request("PATCH", {
                    id: entry.id,
                    status: "approved",
                }),
                "Entry approved.",
            );
        });

        const reject = makeButton("Reject", async () => {
            await performAction(
                reject,
                () => request("PATCH", {
                    id: entry.id,
                    status: "rejected",
                }),
                "Entry rejected.",
            );
        });

        const remove = makeButton("Delete", async () => {
            if (
                !window.confirm(
                    `Permanently delete the entry from ${entry.name}? This cannot be undone.`,
                )
            ) {
                return;
            }

            await performAction(
                remove,
                () => request("DELETE", { id: entry.id }),
                "Entry deleted.",
            );
        }, "moderation-delete");

        actions.append(approve, reject, remove);
        article.append(header, message, actions);

        return article;
    }

    async function performAction(
        button: HTMLButtonElement,
        action: () => Promise<GuestbookResponse>,
        successMessage: string,
    ) {
        if (busy) return;

        busy = true;
        button.disabled = true;
        setStatus("Saving...");

        try {
            await action();
            setStatus(successMessage);
            await loadEntries();
        } catch (error) {
            setStatus(
                error instanceof Error
                    ? error.message
                    : "Something went wrong.",
            );
            button.disabled = false;
        } finally {
            busy = false;
            refresh!.disabled = false;
        }
    }

    async function loadEntries() {
        if (busy) return;

        refresh!.disabled = true;
        count!.textContent = "Loading entries...";
        list!.replaceChildren();

        const loading = document.createElement("p");
        loading.className = "moderation-loading";
        loading.textContent = "Fetching pending entries...";
        list!.appendChild(loading);

        try {
            const data = await request("GET");

            const entries = data.entries || [];

            count!.textContent =
                `${entries.length} pending ${entries.length === 1 ? "entry" : "entries"}`;

            list!.replaceChildren();

            if (entries.length === 0) {
                const empty = document.createElement("p");
                empty.className = "moderation-empty";
                empty.textContent = "Nothing waiting for review. All caught up!";
                list!.appendChild(empty);
            } else {
                entries.forEach((entry) => {
                    list!.appendChild(renderEntry(entry));
                });
            }
        } catch (error) {
            count!.textContent = "Unable to load entries";
            list!.replaceChildren();

            const message = document.createElement("p");
            message.className = "moderation-empty";
            message.textContent =
                error instanceof Error
                    ? error.message
                    : "Something went wrong.";

            list!.appendChild(message);
        } finally {
            refresh!.disabled = false;
        }
    }

    refresh.addEventListener("click", () => {
        setStatus("");
        loadEntries();
    });

    loadEntries();
}

// Run on the initial page and whenever SPA navigation loads a page.
if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initModeration);
} else {
    initModeration();
}

document.addEventListener("page:loaded", initModeration);
