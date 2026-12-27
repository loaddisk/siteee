
interface GuestbookEntry {
    id: number;
    name: string;
    location: string | null;
    message: string;
    created_at: string;
}

function initGuestbook() {
    console.log("GUESTBOOK SCRIPT INITIALISED");

    const form = document.getElementById(
        "guestbook-form",
    ) as HTMLFormElement | null;

    const list = document.getElementById("guestbook-list");
    const status = document.getElementById("guestbook-status");
    const submitButton = document.getElementById(
        "guestbook-submit",
    ) as HTMLButtonElement | null;

    if (!form || !list || !status || !submitButton) {
        console.log("Guestbook elements not found");
        return;
    }

    console.log("Guestbook form found!");

    // Prevent duplicate event listeners.
    if (form.dataset.guestbookInitialized === "true") return;
    form.dataset.guestbookInitialized = "true";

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

    form.addEventListener("submit", async (event) => {
        event.preventDefault();

        console.log("Guestbook form submitted!");

        const formData = new FormData(form);

        const name = String(formData.get("name") || "").trim();
        const location = String(formData.get("location") || "").trim();
        const message = String(formData.get("message") || "").trim();

        if (!name || !message) {
            status.textContent = "Please enter your name and a message.";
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
                }),
            });

            const data = await response.json() as {
                success: boolean;
                message?: string;
                error?: string;
            };

            if (!response.ok || !data.success) {
                throw new Error(
                    data.error || "Your signature couldn't be saved.",
                );
            }

            form.reset();

            status.textContent =
                "Your signature has been saved. Thank you for passing through!";

            await loadEntries();
        } catch (error) {
            console.error("Guestbook submission error:", error);

            status.textContent = error instanceof Error
                ? error.message
                : "Something went wrong. Please try again.";
        } finally {
            submitButton.disabled = false;
            submitButton.textContent = "Sign the guestbook";
        }
    });

    loadEntries();
}

// Initial page load.
if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initGuestbook, {
        once: true,
    });
} else {
    initGuestbook();
}

// SPA navigation.
document.addEventListener("page:loaded", initGuestbook);
