export {};

interface GuestbookEntry {
    id: number;
    name: string;
    location: string | null;
    message: string;
    created_at: string;
}

interface TurnstileOptions {
    sitekey: string;
    action: string;
    callback: (token: string) => void;
    "expired-callback": () => void;
    "error-callback": () => void;
}

interface TurnstileAPI {
    render: (
        container: HTMLElement,
        options: TurnstileOptions,
    ) => string;
    reset: (widgetId?: string) => void;
    remove: (widgetId: string) => void;
}

declare global {
    interface Window {
        turnstile?: TurnstileAPI;
    }
}

const TURNSTILE_SITE_KEY = "0x4AAAAAAHEvytfh4pg03VY_";

let turnstileScriptPromise: Promise<void> | null = null;

function loadTurnstile(): Promise<void> {
    if (window.turnstile) {
        return Promise.resolve();
    }

    if (turnstileScriptPromise) {
        return turnstileScriptPromise;
    }

    turnstileScriptPromise = new Promise((resolve, reject) => {
        const existingScript = document.querySelector<HTMLScriptElement>(
            'script[src*="challenges.cloudflare.com/turnstile/"]',
        );

        if (existingScript) {
            existingScript.addEventListener("load", () => resolve(), {
                once: true,
            });

            existingScript.addEventListener("error", () => reject(
                new Error("Could not load the security check."),
            ), {
                once: true,
            });

            return;
        }

        const script = document.createElement("script");

        script.src =
            "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";

        script.async = true;
        script.defer = true;

        script.onload = () => resolve();

        script.onerror = () => {
            turnstileScriptPromise = null;
            reject(new Error("Could not load the security check."));
        };

        document.head.appendChild(script);
    });

    return turnstileScriptPromise;
}

function initGuestbook() {
    const form = document.getElementById(
        "guestbook-form",
    ) as HTMLFormElement | null;

    const list = document.getElementById("guestbook-list");
    const status = document.getElementById("guestbook-status");
    const submitButton = document.getElementById(
        "guestbook-submit",
    ) as HTMLButtonElement | null;

    const turnstileContainer = document.getElementById(
        "guestbook-turnstile",
    );

    const honeypot = document.getElementById(
        "guestbook-website",
    ) as HTMLInputElement | null;

    if (
        !form ||
        !list ||
        !status ||
        !submitButton ||
        !turnstileContainer ||
        !honeypot
    ) {
        return;
    }

    if (form.dataset.guestbookInitialized === "true") {
        return;
    }

    form.dataset.guestbookInitialized = "true";

    let turnstileToken = "";
    let turnstileWidgetId: string | null = null;
    let widgetReady = false;

    async function loadEntries() {
        list.textContent = "";

        const loading = document.createElement("p");
        loading.className = "guestbook-loading";
        loading.textContent = "Opening the guestbook...";
        list.appendChild(loading);

        try {
            const response = await fetch("/api/guestbook", {
                cache: "no-store",
            });

            if (!response.ok) {
                throw new Error("Could not load guestbook.");
            }

            const data = await response.json() as {
                success: boolean;
                entries: GuestbookEntry[];
            };

            if (!data.success || !Array.isArray(data.entries)) {
                throw new Error("Invalid guestbook response.");
            }

            renderEntries(data.entries);
        } catch (error) {
            console.error("Guestbook loading error:", error);

            list.textContent = "";

            const errorMessage = document.createElement("p");
            errorMessage.className = "guestbook-empty";
            errorMessage.textContent =
                "The guestbook couldn't be opened just now. Please try again later.";

            list.appendChild(errorMessage);
        }
    }

    function renderEntries(entries: GuestbookEntry[]) {
        list.textContent = "";

        if (entries.length === 0) {
            const empty = document.createElement("p");
            empty.className = "guestbook-empty";
            empty.textContent =
                "It seems you're the first traveller here. Leave a little note!";

            list.appendChild(empty);
            return;
        }

        entries.forEach((entry) => {
            const article = document.createElement("article");
            article.className = "guestbook-entry";

            const header = document.createElement("div");
            header.className = "guestbook-entry-header";

            const name = document.createElement("span");
            name.className = "guestbook-entry-name";
            name.textContent = entry.name;

            header.appendChild(name);

            if (entry.location) {
                const location = document.createElement("span");
                location.className = "guestbook-entry-location";
                location.textContent = `from ${entry.location}`;

                header.appendChild(location);
            }

            const message = document.createElement("p");
            message.className = "guestbook-entry-message";
            message.textContent = entry.message;

            const date = document.createElement("div");
            date.className = "guestbook-entry-date";

            const parsedDate = new Date(
                entry.created_at.replace(" ", "T") + "Z",
            );

            date.textContent = Number.isNaN(parsedDate.getTime())
                ? ""
                : parsedDate.toLocaleString(undefined, {
                    dateStyle: "medium",
                    timeStyle: "short",
                });

            article.appendChild(header);
            article.appendChild(message);
            article.appendChild(date);

            list.appendChild(article);
        });
    }

    async function initialiseTurnstile() {
        try {
            await loadTurnstile();

            if (!form.isConnected || !window.turnstile) {
                return;
            }

            turnstileWidgetId = window.turnstile.render(
                turnstileContainer,
                {
                    sitekey: TURNSTILE_SITE_KEY,
                    action: "guestbook",

                    callback: (token) => {
                        turnstileToken = token;
                        status.textContent = "";
                    },

                    "expired-callback": () => {
                        turnstileToken = "";
                        status.textContent =
                            "Your security check expired. Please try again.";
                    },

                    "error-callback": () => {
                        turnstileToken = "";
                        status.textContent =
                            "The security check encountered an error. Please reload the page.";
                    },
                },
            );

            widgetReady = true;
        } catch (error) {
            console.error("Turnstile loading error:", error);

            status.textContent =
                "The security check couldn't be loaded. Please reload the page.";
        }
    }

    form.addEventListener("submit", async (event) => {
        event.preventDefault();

        if (!widgetReady || !turnstileToken) {
            status.textContent =
                "Please complete the security check before signing.";
            return;
        }

        const formData = new FormData(form);

        const name = String(formData.get("name") || "").trim();
        const location = String(formData.get("location") || "").trim();
        const message = String(formData.get("message") || "").trim();
        const website = String(formData.get("website") || "").trim();

        if (!name || !message) {
            status.textContent =
                "Please enter your name and a message.";
            return;
        }

        submitButton.disabled = true;
        submitButton.textContent = "Signing...";
        status.textContent = "";

        try {
            const response = await fetch("/api/guestbook", {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                },
                body: JSON.stringify({
                    name,
                    location,
                    message,
                    website,
                    turnstileToken,
                }),
            });

            const data = await response.json() as {
                success: boolean;
                message?: string;
                error?: string;
            };

            if (!response.ok || !data.success) {
                throw new Error(
                    data.error || "Your signature couldn't be submitted.",
                );
            }

            form.reset();
            turnstileToken = "";

            if (turnstileWidgetId && window.turnstile) {
                window.turnstile.reset(turnstileWidgetId);
            }

            status.textContent =
                "Your signature has been submitted for review. Thank you for passing through!";

            // Pending entries aren't public, so no new entry is displayed.
            await loadEntries();

        } catch (error) {
            console.error("Guestbook submission error:", error);

            status.textContent = error instanceof Error
                ? error.message
                : "Something went wrong. Please try again.";

            // Tokens can expire or become invalid after a failed attempt.
            turnstileToken = "";

            if (turnstileWidgetId && window.turnstile) {
                window.turnstile.reset(turnstileWidgetId);
            }
        } finally {
            submitButton.disabled = false;
            submitButton.textContent = "Sign the guestbook";
        }
    });

    loadEntries();
    initialiseTurnstile();
}

if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initGuestbook, {
        once: true,
    });
} else {
    initGuestbook();
}

document.addEventListener("page:loaded", initGuestbook);
