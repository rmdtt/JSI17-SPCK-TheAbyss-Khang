
/* ========================================
   THE ABYSS - GLOBAL CREATURE SEARCH
======================================== */

document.addEventListener("DOMContentLoaded", () => {
    const searchForms = document.querySelectorAll(".search-form");

    if (!searchForms.length) return;

    // Đợi Firebase xác định tài khoản hiện tại
    let currentUser = null;
    let authReady = Promise.resolve();

    if (typeof auth !== "undefined") {
        authReady = new Promise(resolve => {
            auth.onAuthStateChanged(user => {
                currentUser = user;
                resolve(user);
            });
        });
    }

    // Escape nội dung trước khi đưa vào HTML
    function escapeHTML(value) {
        return String(value ?? "").replace(/[&<>"']/g, char => ({
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#039;"
        })[char]);
    }

    // Nhận diện tìm kiếm theo độ sâu
    function parseDepthQuery(query) {
        const value = query
            .trim()
            .replace(/m$/i, "")
            .replace(/,/g, ".");

        const rangeMatch = value.match(
            /^(\d+(?:\.\d+)?)\s*(?:-|–|to)\s*(\d+(?:\.\d+)?)$/i
        );

        if (rangeMatch) {
            const min = Number(rangeMatch[1]);
            const max = Number(rangeMatch[2]);

            if (min >= 0 && max >= min && max <= 11000) {
                return { min, max };
            }

            return null;
        }

        if (/^\d+(?:\.\d+)?$/.test(value)) {
            const depth = Number(value);

            if (depth >= 0 && depth <= 11000) {
                return {
                    min: Math.max(0, depth - 50),
                    max: Math.min(11000, depth + 50)
                };
            }
        }

        return null;
    }

    // Tìm sinh vật người dùng đã thêm
    async function searchUserCreatures(query, depthRange) {
        if (!currentUser || typeof db === "undefined") {
            return [];
        }

        try {
            const snapshot = await db
                .collection("users")
                .doc(currentUser.uid)
                .collection("creatures")
                .get();

            const keyword = query.toLowerCase();

            return snapshot.docs
                .map(doc => ({
                    id: doc.id,
                    ...doc.data()
                }))
                .filter(creature => {
                    if (depthRange) {
                        const min = Number(creature.minDepth);
                        const max = Number(creature.maxDepth);

                        return (
                            Number.isFinite(min) &&
                            Number.isFinite(max) &&
                            min <= depthRange.max &&
                            max >= depthRange.min
                        );
                    }

                    return (
                        (creature.scientificName || "")
                            .toLowerCase()
                            .includes(keyword)
                    );
                })
                .map(creature => ({
                    type: "custom",
                    id: creature.id,
                    name: creature.scientificName,
                    imageURL: creature.imageURL || "",
                    detail: creature.depthRange || "Personal creature"
                }));
        } catch (error) {
            console.error("Could not search personal creatures:", error);
            return [];
        }
    }

    // Tìm sinh vật API theo tên
    async function searchAPIByName(query) {
        if (typeof searchMarineSpecies !== "function") {
            throw new Error("searchMarineSpecies() was not found in APi.js");
        }

        const records = await searchMarineSpecies(query, 15);

        return records.map(creature => ({
            type: "api",
            name: creature.scientificName,
            detail: creature.status || "Marine species"
        }));
    }

    // Tìm sinh vật API theo độ sâu qua OBIS
    async function searchAPIByDepth(depthRange) {
        const url =
            `${API.obis}/occurrence?` +
            `startdepth=${depthRange.min}&` +
            `enddepth=${depthRange.max}&` +
            `size=30`;

        const response = await fetch(url);

        if (!response.ok) {
            throw new Error("OBIS search request failed.");
        }

        const data = await response.json();
        const records = data.results || [];
        const seen = new Set();

        return records
            .filter(record => record.scientificName)
            .filter(record => {
                const name = record.scientificName.toLowerCase();

                if (seen.has(name)) return false;

                seen.add(name);
                return true;
            })
            .slice(0, 15)
            .map(record => ({
                type: "api",
                name: record.scientificName,
                detail: "OBIS depth record"
            }));
    }

    // Tải ảnh cho sinh vật từ API
    async function loadCreatureImages(results) {
        return Promise.all(
            results.map(async creature => {
                if (creature.type === "custom") {
                    return creature;
                }

                try {
                    const images = await getFishImages(creature.name);

                    return {
                        ...creature,
                        imageURL: images?.[0]?.imageUrl || ""
                    };
                } catch (error) {
                    console.warn("Could not load image:", creature.name);
                    return creature;
                }
            })
        );
    }

    // Tạo đường dẫn đến trang thông tin sinh vật
    function getCreatureURL(creature) {
        if (creature.type === "custom") {
            return `/HTML/ifm.html?customId=${encodeURIComponent(creature.id)}`;
        }

        return `/HTML/ifm.html?species=${encodeURIComponent(creature.name)}`;
    }

    // Hiển thị kết quả
    function renderResults(panel, results) {
        if (!results.length) {
            panel.innerHTML = `
            <p class="search-no-result">
                No creatures found.
            </p>
        `;
            return;
        }

        panel.innerHTML = `
        <p class="search-results-title">
            Search results (${results.length})
        </p>

        ${results.map(creature => `
            <a
                class="search-result-item"
                href="${escapeHTML(getCreatureURL(creature))}"
            >
                <img
                    class="search-result-image"
                    src="${escapeHTML(creature.imageURL || "")}"
                    alt="${escapeHTML(creature.name)}"
                    style="display:${creature.imageURL ? "block" : "none"}"
                    onerror="this.style.display='none'; this.nextElementSibling.style.display='flex';"
                >

                <span
                    class="search-result-placeholder"
                    style="display:${creature.imageURL ? "none" : "flex"}"
                >
                    🐠
                </span>

                <span class="search-result-info">
                    <span class="search-result-name">
                        ${escapeHTML(creature.name)}
                    </span>

                    <span class="search-result-detail">
                        ${creature.type === "custom"
                ? "Your creature"
                : "Marine species"}
                        · ${escapeHTML(creature.detail)}
                    </span>
                </span>
            </a>
        `).join("")}
    `;
    }

    // Gắn chức năng cho từng thanh tìm kiếm
    searchForms.forEach(form => {
        const input = form.querySelector('input[name="creature"]');

        if (!input) return;

        const panel = document.createElement("div");
        panel.className = "search-results-panel";
        panel.hidden = true;
        panel.setAttribute("aria-live", "polite");

        // Đặt bảng kết quả ngay sau navbar, trước main
        const mainElement = document.querySelector("main");

        if (mainElement && mainElement.parentNode) {
            mainElement.parentNode.insertBefore(panel, mainElement);
        } else {
            form.insertAdjacentElement("afterend", panel);
        }

        // Vị trí bảng kết quả
        panel.style.position = "fixed";
        panel.style.top = "110px";
        panel.style.right = "20px";
        panel.style.left = "auto";
        panel.style.width = "360px";
        panel.style.maxWidth = "calc(100vw - 40px)";
        panel.style.zIndex = "1002";

        form.addEventListener("submit", async event => {
            event.preventDefault();

            const query = input.value.trim();

            if (query.length < 2) {
                panel.hidden = false;
                panel.innerHTML = `
                    <p class="search-no-result">
                        Enter at least 2 characters or a depth.
                    </p>
                `;
                return;
            }

            panel.hidden = false;
            panel.innerHTML = `
                <p class="search-loading">
                    Searching the ocean...
                </p>
            `;

            try {
                await authReady;

                const depthRange = parseDepthQuery(query);

                const [apiResults, userResults] = await Promise.all([
                    depthRange
                        ? searchAPIByDepth(depthRange)
                        : searchAPIByName(query),

                    searchUserCreatures(query, depthRange)
                ]);

                const results = [
                    ...userResults,
                    ...apiResults
                ].slice(0, 8);

                const resultsWithImages = await loadCreatureImages(results);

                renderResults(panel, resultsWithImages);

            } catch (error) {
                console.error("Creature search error:", error);

                panel.innerHTML = `
                    <p class="search-error">
                        Search failed. Please try again.
                    </p>
                `;
            }
        });

        // Đóng bảng kết quả khi nhấn ra ngoài
        document.addEventListener("click", event => {
            if (!form.contains(event.target)) {
                panel.hidden = true;
            }
        });

        input.addEventListener("input", () => {
            if (!input.value.trim()) {
                panel.hidden = true;
            }
        });
    });
});
