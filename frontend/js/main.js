

document.addEventListener("DOMContentLoaded", () => {
    "use strict";

    /* =====================================
       1. CONFIGURATION DES IMAGES
    ===================================== */

    const imageCandidates = {
        hero: [
            "images/Alpes.jpg",
            "images/Maroc2.jpg",
            "images/Paris.jpg"
        ],

        destinations: [
            [
                "images/Maroc2.jpg",
                "images/Maroc.jpg",
                "images/maroc2.jpg",
                "images/Marrakech.jpg",
                "images/marrakech.jpg"
            ],
            [
                "images/Paris.jpg",
                "images/paris.jpg",
                "images/France.jpg",
                "images/france.jpg"
            ],
            [
                "images/istunbul.jpg",
                "images/Istanbul.jpg",
                "images/Turquie.jpg",
                "images/turquie.jpg"
            ]
        ],

        about: [
            "images/Alpes.jpg",
            "images/Paris.jpg",
            "images/Maroc2.jpg",
            "images/istunbul.jpg",
            "images/Istunbul.jpg",
            "images/Islande.jpg",
            "images/Afrique du Sud.jpg",
            "images/Japon.jpg",
            "images/Canada.jpg",
            "images/Kenya.jpg",
            "images/Madagascar.jpg",
            "images/Seychelles.jpg",
            "images/Zanzibar.jpg"
        ]
    };

    const prefersReducedMotion = window.matchMedia(
        "(prefers-reduced-motion: reduce)"
    ).matches;


    /* =====================================
       2. OUTILS DE CHARGEMENT DES IMAGES
    ===================================== */

    function preloadImage(path) {
        return new Promise(resolve => {
            const image = new Image();

            image.onload = () => resolve(path);
            image.onerror = () => resolve(null);

            image.src = path;
        });
    }

    function loadImageWithFallback(img, candidates) {
        if (!img || !candidates?.length) return;

        let index = 0;

        function tryNextImage() {
            if (index >= candidates.length) {
                console.warn(
                    "TerraVoyage : aucune image trouvée pour",
                    img.alt,
                    candidates
                );
                return;
            }

            img.src = candidates[index];
            index++;
        }

        img.addEventListener("error", tryNextImage);

        tryNextImage();
    }


    /* =====================================
       3. IMAGE DE FOND DU HERO
    ===================================== */

    async function initHeroImage() {
        const hero = document.querySelector(".hero");

        if (!hero) return;

        for (const path of imageCandidates.hero) {
            const validImage = await preloadImage(path);

            if (!validImage) continue;

            // Voile émeraude + halo doré, assorti au style luxe du site
            hero.style.backgroundImage = `
                radial-gradient(
                    ellipse at 70% 110%,
                    rgba(200, 169, 106, .28),
                    transparent 55%
                ),
                linear-gradient(
                    160deg,
                    rgba(6, 32, 26, .93),
                    rgba(10, 47, 39, .84) 55%,
                    rgba(15, 74, 60, .76)
                ),
                url("${validImage}")
            `;
            hero.style.backgroundSize = "cover";
            hero.style.backgroundPosition = "center";

            hero.classList.add("has-background");

            return;
        }

        console.warn(
            "TerraVoyage : aucune image disponible pour le Hero."
        );
    }


    /* =====================================
       4. IMAGES DES DESTINATIONS
    ===================================== */

    function initDestinationImages() {
        const destinationImages = document.querySelectorAll(
            ".destination-card .destination-image img"
        );

        destinationImages.forEach((img, index) => {
            const candidates = imageCandidates.destinations[index];

            if (candidates) {
                loadImageWithFallback(img, candidates);
            }
        });
    }


    /* =====================================
       5. CAROUSEL — SECTION À PROPOS
    ===================================== */

    async function initAboutCarousel() {
        const aboutContainer = document.querySelector(".about-image");

        if (!aboutContainer) return;

        const images = [
            ...aboutContainer.querySelectorAll("img")
        ];

        if (images.length === 0) return;

        // Vérification des images disponibles.
        const results = await Promise.all(
            imageCandidates.about.map(preloadImage)
        );

        const availableImages = [...new Set(results.filter(Boolean))];

        if (availableImages.length === 0) {
            console.warn(
                "TerraVoyage : aucune image disponible pour À propos."
            );
            return;
        }

        // Affichage initial des images.
        images.forEach((img, index) => {
            img.src = availableImages[index % availableImages.length];
            img.alt = "Découvrez le monde avec TerraVoyage";

            img.style.transition = "opacity .45s ease";
        });

        // Pas d'animation automatique si elle est désactivée
        // ou si une seule image est disponible.
        if (prefersReducedMotion || availableImages.length < 2) {
            return;
        }

        let currentIndex = images.length % availableImages.length;

        // Préchargement des images pour fluidifier le carousel.
        availableImages.forEach(path => {
            const image = new Image();
            image.src = path;
        });

        function changeImage(img, nextPath) {
            img.style.opacity = "0";

            window.setTimeout(() => {
                img.src = nextPath;

                img.onload = () => {
                    img.style.opacity = "1";
                };
            }, 250);
        }

        // Changement automatique toutes les 4 secondes.
        window.setInterval(() => {
            // Ne pas animer lorsque l'onglet est masqué.
            if (document.hidden) return;

            images.forEach(img => {
                const nextImage = availableImages[currentIndex];

                changeImage(img, nextImage);

                currentIndex =
                    (currentIndex + 1) % availableImages.length;
            });
        }, 4000);
    }


    /* =====================================
       6. INITIALISATION
    ===================================== */

    initHeroImage();
    initDestinationImages();
    initAboutCarousel();


    /* =====================================
       7. ANNÉE DU FOOTER
    ===================================== */

    const yearElement = document.querySelector("#year");

    if (yearElement) {
        yearElement.textContent = new Date().getFullYear();
    }

    const copyright = document.querySelector(".footer-bottom p");

    if (copyright) {
        copyright.textContent =
            `© ${new Date().getFullYear()} TerraVoyage. Tous droits réservés.`;
    }


    /* =====================================
       8. JOURNAL DE CONTRÔLE
    ===================================== */

    console.log(
        "TerraVoyage : JavaScript principal chargé avec succès."
    );
});