const decode = (msg, rails) => {
    const fen = fence(msg.length, rails);
    const dec = Array(msg.length);

    msg.split("").forEach((c, i) => (dec[fen[i]] = c));

    return dec.join("");
};

function fence(length, rails) {
    const cycle_len = 2 * rails - 2;

    return Array.from({ length: rails }).flatMap((_, r) =>
        Array.from({ length }, (_, i) => i).filter(
            (i) =>
                i % cycle_len === r ||
                i % cycle_len === cycle_len - r,
        ),
    );
}

function initialiseRails() {
    document.querySelectorAll(".rails").forEach((row) => {
        // Avoid initialising the same element more than once.
        if (row.hasAttribute("data-rails-initialised")) return;

        row.setAttribute("data-rails-initialised", "true");

        const n = Number(row.getAttribute("n"));
        const t = row.textContent || "";

        // Prevent invalid rail counts.
        if (!Number.isInteger(n) || n < 2) return;

        let i = 2;

        const int = setInterval(() => {
            row.textContent = decode(t, i);

            if (n == i) {
                clearInterval(int);
            }

            i++;
        }, 100);

        row.setAttribute("href", "mailto:" + decode(t, n));
    });
}

// Initialise on the initial page load.
initialiseRails();

// Initialise again whenever SPA navigation inserts new content.
document.addEventListener("page:loaded", initialiseRails);