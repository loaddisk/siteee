
console.log("GALLERY SCRIPT LOADED");

const images = [
    { src: "/assets/IMG_2247.jpeg", alt: "IMG 2247", caption: "April 2025 - lost a bit of oxygen here haha" },
    { src: "/assets/fqs 2024-07-16 205819.831.jpeg", alt: "I", caption: "2024 - Greece" },
    { src: "/assets/fqs 2025-04-22 210841.639.jpeg", alt: "I", caption: "*insert aot reference*" },
    { src: "/assets/fqs 2025-04-19 152355.611.jpeg", alt: "I", caption: "rails" },
    { src: "/assets/IMG_9894.jpeg", alt: "omni", caption: "peaceful morning" },
    { src: "/assets/dblack 2025-10-11 223239.376.jpeg", alt: "pacman", caption: "omomom" },
    { src: "/assets/CE2BD262-A5EB-422A-99B8-0DA690520763.jpeg", alt: "mr.death", caption: "No touch" },
    { src: "/assets/IMG_6277.jpeg", alt: "mama", caption: "from mama :D" },
    { src: "/assets/fqs 2024-07-20 095751.184_Original.jpeg", alt: "greece", caption: "ruins" },
    { src: "/assets/IMG_7678.jpeg", alt: "Ollie2", caption: "01/08/2026 - Saturday Morning" },
    { src: "/assets/IMG_6343.jpeg", alt: "mama", caption: "guitar hero!!" },
    { src: "/assets/IMG_6620.jpeg", alt: "mama", caption: "Porter robinson" },
    { src: "/assets/IMG_6273.jpeg", alt: "winning", caption: "the craziest hand" },
    { src: "/assets/IMG_8081.png", alt: "spookyblack", caption: "2025 - Corbin / Spooky Black" },
    { src: "/assets/IMG_7743.jpeg", alt: "Halloween 2024", caption: "Pumpkin!" },
    { src: "/assets/fqs 2024-07-20 085114.756_Original.jpeg", alt: "Summer", caption: "Summer Memories" },
    { src: "/assets/IMG_2707.jpeg", alt: "Summer2", caption: "Summer Haze" },
];

function initGallery() {
    const grid = document.getElementById("image-grid");
    const lightbox = document.getElementById("lightbox");

    // Create or reuse the diagnostic message.
    let debug = document.getElementById("gallery-debug");

    if (!debug) {
        debug = document.createElement("p");
        debug.id = "gallery-debug";
        debug.style.cssText =
            "padding:10px;background:#ffe8a3;color:#222;font-size:14px;";
        document.querySelector("main")?.prepend(debug);
    }

    debug.textContent =
        `Gallery script ran. Grid: ${!!grid}. Lightbox: ${!!lightbox}.`;

    if (!grid || !lightbox) {
        console.warn("Gallery: grid or lightbox not found.");
        return;
    }

    if (grid.dataset.galleryInitialized === "true") {
        debug.textContent =
            `Gallery already initialized. Thumbnails: ${grid.children.length}.`;
        return;
    }

    const viewerImage = document.getElementById(
        "lightbox-image",
    ) as HTMLImageElement | null;

    const viewerCaption = document.getElementById("lightbox-caption");
    const counter = document.getElementById("lightbox-counter");

    const closeButton = lightbox.querySelector(
        ".lightbox-close",
    ) as HTMLButtonElement | null;

    const prevButton = lightbox.querySelector(
        ".lightbox-prev",
    ) as HTMLButtonElement | null;

    const nextButton = lightbox.querySelector(
        ".lightbox-next",
    ) as HTMLButtonElement | null;

    if (
        !viewerImage ||
        !viewerCaption ||
        !counter ||
        !closeButton ||
        !prevButton ||
        !nextButton
    ) {
        debug.textContent = "Gallery found, but one or more lightbox elements are missing.";
        console.warn("Gallery: required lightbox elements are missing.");
        return;
    }

    debug.textContent = "Gallery elements found. Initializing thumbnails...";

    grid.dataset.galleryInitialized = "true";

    let current = 0;
    let previousFocus: HTMLElement | null = null;

    // CREATE THUMBNAILS

    images.forEach((item, index) => {
        const button = document.createElement("button");

        button.type = "button";
        button.className = "gallery-item";
        button.setAttribute("aria-label", `View ${item.alt}`);

        const img = document.createElement("img");

        img.src = item.src;
        img.alt = item.alt;
        img.loading = "lazy";
        img.decoding = "async";

        button.appendChild(img);

        button.addEventListener("click", () => {
            openImage(index);
        });

        grid.appendChild(button);
    });

    debug.textContent =
        `Success! ${grid.children.length} thumbnails created.`;

    console.log(`Gallery initialized: ${grid.children.length} images.`);

    // DISPLAY IMAGE

    function showImage(index: number) {
        current = (index + images.length) % images.length;

        const item = images[current];

        viewerImage.src = item.src;
        viewerImage.alt = item.alt;

        viewerCaption.textContent = item.caption;
        counter.textContent = `${current + 1} / ${images.length}`;

        prevButton.hidden = images.length < 2;
        nextButton.hidden = images.length < 2;
    }

    // OPEN VIEWER

    function openImage(index: number) {
        if (!images.length) return;

        previousFocus = document.activeElement as HTMLElement | null;

        showImage(index);

        lightbox.classList.add("active");
        lightbox.setAttribute("aria-hidden", "false");

        document.body.style.overflow = "hidden";

        closeButton.focus();
    }

    // CLOSE VIEWER

    function closeImage() {
        lightbox.classList.remove("active");
        lightbox.setAttribute("aria-hidden", "true");

        document.body.style.overflow = "";

        viewerImage.removeAttribute("src");

        previousFocus?.focus();
    }

    // BUTTON CONTROLS

    closeButton.addEventListener("click", closeImage);

    prevButton.addEventListener("click", () => {
        if (images.length > 1) {
            showImage(current - 1);
        }
    });

    nextButton.addEventListener("click", () => {
        if (images.length > 1) {
            showImage(current + 1);
        }
    });

    // CLICK OUTSIDE TO CLOSE

    lightbox.addEventListener("click", (event) => {
        if (event.target === lightbox) {
            closeImage();
        }
    });

    // KEYBOARD CONTROLS

    lightbox.addEventListener("keydown", (event) => {
        if (!lightbox.classList.contains("active")) return;

        if (event.key === "Escape") {
            closeImage();
        }

        if (event.key === "ArrowRight" && images.length > 1) {
            showImage(current + 1);
        }

        if (event.key === "ArrowLeft" && images.length > 1) {
            showImage(current - 1);
        }
    });
}

// INITIAL PAGE LOAD

if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initGallery, {
        once: true,
    });
} else {
    initGallery();
}

// SPA NAVIGATION

document.addEventListener("page:loaded", () => {
    document.body.style.overflow = "";
    initGallery();
});
