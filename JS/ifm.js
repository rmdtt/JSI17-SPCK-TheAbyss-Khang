
const params = new URLSearchParams(window.location.search);

const scientificName = params.get("species");
const customId = params.get("customId");

const imageElement = document.getElementById("creature-image");
const imageLoading = document.getElementById("image-loading");

// Sinh vật hiện đang được xem trên trang
let currentCreature = null;
let currentUser = null;

function getSizeCategory(sizeCm) {
    if (!Number.isFinite(Number(sizeCm))) return "UNKNOWN";

    const size = Number(sizeCm);

    if (size < 10) return "SMALL";
    if (size < 50) return "MEDIUM";
    if (size <= 400) return "LARGE";

    return "HUGE";
}


// =====================================
// QUẢN LÝ NÚT XÓA SINH VẬT
// =====================================

const deleteContainer = document.getElementById(
    "delete-creature-container"
);

const deleteButton = document.getElementById(
    "delete-creature-btn"
);

const deleteStatus = document.getElementById(
    "delete-creature-status"
);

function showDeleteButton(show) {
    if (deleteContainer) {
        deleteContainer.style.display = show ? "block" : "none";
    }
}

showDeleteButton(false);


// =====================================
// XÓA SINH VẬT FIRESTORE
// =====================================

if (deleteButton) {
    deleteButton.addEventListener("click", async () => {
        if (!currentUser || !customId) {
            alert("You do not have permission to delete this creature.");
            return;
        }

        const confirmed = confirm(
            "Are you sure you want to delete this creature? This action cannot be undone."
        );

        if (!confirmed) return;

        try {
            deleteButton.disabled = true;

            if (deleteStatus) {
                deleteStatus.textContent = "Deleting creature...";
            }

            const creatureRef = db
                .collection("users")
                .doc(currentUser.uid)
                .collection("creatures")
                .doc(customId);

            // Kiểm tra tài liệu trước khi xóa
            const creatureDoc = await creatureRef.get();

            if (!creatureDoc.exists) {
                throw new Error("Creature no longer exists.");
            }

            await creatureRef.delete();

            if (deleteStatus) {
                deleteStatus.textContent = "Creature deleted successfully!";
            }

            showDeleteButton(false);

            alert("Creature deleted successfully!");

            window.location.href = "home.html";

        } catch (error) {
            console.error("Delete creature error:", error);

            if (deleteStatus) {
                deleteStatus.textContent =
                    error.message || "Unable to delete creature.";
            }

            deleteButton.disabled = false;
        }
    });
}



// =====================================
// HÀM HIỂN THỊ TEXT
// =====================================

function setText(id, value) {
    const element = document.getElementById(id);

    if (!element) {
        console.warn(`Không tìm thấy phần tử: ${id}`);
        return;
    }

    element.textContent = value ?? "Unknown";
}


// =====================================
// HIỂN THỊ ẢNH
// =====================================

function displayCreatureImage(url, altText) {
    if (!imageElement || !imageLoading) return;

    if (!url) {
        imageElement.style.display = "none";
        imageLoading.style.display = "block";
        imageLoading.textContent = "No image found";
        return;
    }

    imageElement.style.display = "none";
    imageLoading.style.display = "block";
    imageLoading.textContent = "Loading image...";

    imageElement.onload = () => {
        imageElement.style.display = "block";
        imageLoading.style.display = "none";
    };

    imageElement.onerror = () => {
        imageElement.style.display = "none";
        imageLoading.style.display = "block";
        imageLoading.textContent = "Image could not be displayed";
    };

    imageElement.src = url;
    imageElement.alt = altText || "Marine creature";
}


// =====================================
// WIKIMEDIA IMAGE
// =====================================

async function getCreatureImage(scientificName) {
    const url = new URL("https://commons.wikimedia.org/w/api.php");

    url.searchParams.set("action", "query");
    url.searchParams.set("generator", "search");
    url.searchParams.set(
        "gsrsearch",
        `filetype:bitmap "${scientificName}"`
    );
    url.searchParams.set("gsrnamespace", "6");
    url.searchParams.set("gsrlimit", "10");
    url.searchParams.set("prop", "imageinfo");
    url.searchParams.set("iiprop", "url");
    url.searchParams.set("iiurlwidth", "800");
    url.searchParams.set("format", "json");
    url.searchParams.set("origin", "*");

    const response = await fetch(url);

    if (!response.ok) {
        throw new Error("Cannot load Wikimedia images");
    }

    const result = await response.json();

    const pages = Object.values(result.query?.pages || {});

    const foundImage = pages.find(page =>
        page.imageinfo?.[0]?.thumburl ||
        page.imageinfo?.[0]?.url
    );

    if (!foundImage) return null;

    return (
        foundImage.imageinfo[0].thumburl ||
        foundImage.imageinfo[0].url
    );
}


// =====================================
// SINH VẬT TỪ API
// =====================================

async function loadAPIcreature() {
    if (!scientificName) {
        setText("creature-name", "No creature selected");
        setText(
            "creature-description",
            "Please select a creature first."
        );
        return;
    }

    try {
        const data = await getCreatureInfo(scientificName);

        const imageURL = await getCreatureImage(data.scientificName);
        displayCreatureImage(imageURL, data.scientificName);
        currentCreature = {
            scientificName: data.scientificName,
            displayName: data.acceptedName || data.scientificName,
            imageURL: imageURL,
            size: data.size,
            depth: data.depth,
            waterType: data.waterType || "Unknown"
        };

        setText("creature-name", data.acceptedName);
        setText("scientific-name", data.scientificName);
        setText("creature-scientific", data.scientificName);

        const sizeCm = Number(data.size?.valueCm);

        const sizeCategory = getSizeCategory(sizeCm);

        setText(
            "creature-size",
            sizeCategory === "UNKNOWN"
                ? "Unknown"
                : `${sizeCategory} (${sizeCm} cm)`
        );

        setText(
            "creature-depth",
            data.depth
                ? `${data.depth.min} – ${data.depth.max} m`
                : "Unknown"
        );

        setText("creature-water-type", data.waterType || "Unknown");
        setText("creature-aphia", data.aphiaID || "Unknown");
        setText("creature-habitat", "Marine");

        setText(
            "creature-description",
            "Explore the biological characteristics and habitat of this marine species."
        );

    } catch (error) {
        console.error("API creature error:", error);

        setText("creature-name", scientificName);
        setText(
            "creature-description",
            "Unable to retrieve biological information."
        );

        setText("creature-size", "Unknown");
        setText("creature-depth", "Unknown");
        setText("creature-water-type", "Unknown");
        setText("creature-habitat", "Unknown");
        setText("creature-aphia", "Unknown");
    }
}


// =====================================
// SINH VẬT DO NGƯỜI DÙNG THÊM
// =====================================

async function loadCustomCreature(user) {
    try {
        if (!user) {
            currentUser = null;
            showDeleteButton(false);

            setText("creature-name", "Login required");

            setText(
                "creature-description",
                "Please log in with the account that added this creature."
            );

            displayCreatureImage(null);
            return;
        }

        currentUser = user;
        // Chỉ đọc collection của tài khoản hiện tại
        const creatureDoc = await db
            .collection("users")
            .doc(user.uid)
            .collection("creatures")
            .doc(customId)
            .get();

        if (!creatureDoc.exists) {
            throw new Error(
                "Creature not found or you do not have permission to view it."
            );
        }

        const data = creatureDoc.data();
        // Chỉ hiện nút xóa khi tải được sinh vật cá nhân
        showDeleteButton(true);
        currentCreature = {
            scientificName: data.scientificName,
            displayName: data.scientificName,
            imageURL: data.imageURL,
            size: data.size,
            depth: data.depthRange,
            waterType: data.waterType || "Unknown"
        };

        // Hiển thị ảnh Cloudinary
        displayCreatureImage(
            data.imageURL,
            data.scientificName
        );

        // Hiển thị tên sinh vật
        setText("creature-name", data.scientificName);
        setText("scientific-name", data.scientificName);
        setText("creature-scientific", data.scientificName);

        // Hiển thị 5 thông tin đã lưu
        const sizeCm = Number(data.size);
        const sizeCategory = getSizeCategory(sizeCm);

        setText(
            "creature-size",
            sizeCategory === "UNKNOWN"
                ? "Unknown"
                : `${sizeCategory} (${sizeCm} cm)`
        );
        setText("creature-depth", data.depthRange);
        setText("creature-water-type", data.waterType);
        setText("creature-habitat", data.habitat);

        // Sinh vật do người dùng thêm không có Aphia ID mặc định
        setText("creature-aphia", "User-added");

        setText(
            "creature-description",
            "This creature was added to The Abyss by a member of the community."
        );

        // Đổi nhãn phân loại
        const category = document.querySelector(".category");

        if (category) {
            category.textContent = "COMMUNITY CREATURE";
        }

    } catch (error) {
        console.error("Custom creature error:", error);

        setText("creature-name", "Unable to load creature");

        setText(
            "creature-description",
            error.message || "Something went wrong."
        );

        displayCreatureImage(null);

        setText("creature-size", "Unknown");
        setText("creature-depth", "Unknown");
        setText("creature-water-type", "Unknown");
        setText("creature-habitat", "Unknown");
        setText("creature-aphia", "Unknown");
        showDeleteButton(false);
    }
}


// =====================================
// KHỞI CHẠY
// =====================================

async function loadCreaturePage() {
    if (typeof auth === "undefined") {
        setText("creature-name", "Firebase unavailable");
        return;
    }

    auth.onAuthStateChanged(async (user) => {
        currentUser = user;

        if (customId) {
            if (!user) {
                await loadCustomCreature(null);
                return;
            }

            await loadCustomCreature(user);
            return;
        }

        await loadAPIcreature();
    });
}

// =====================================
// THÊM SINH VẬT VÀO AQUARIUM
// =====================================

const addToAquariumButton = document.getElementById(
    "add-to-aquarium-btn"
);

const addAquariumStatus = document.getElementById(
    "add-aquarium-status"
);

if (addToAquariumButton) {
    addToAquariumButton.addEventListener("click", async () => {
        if (!currentUser) {
            if (addAquariumStatus) {
                addAquariumStatus.textContent =
                    "Please log in to use your Aquarium.";
            }
            return;
        }

        if (!currentCreature) {
            if (addAquariumStatus) {
                addAquariumStatus.textContent =
                    "Creature information is not ready yet.";
            }
            return;
        }

        if (!currentCreature.imageURL) {
            if (addAquariumStatus) {
                addAquariumStatus.textContent =
                    "This creature does not have a valid image.";
            }
            return;
        }

        try {
            addToAquariumButton.disabled = true;

            if (addAquariumStatus) {
                addAquariumStatus.textContent =
                    "Checking your Aquarium...";
            }

            const aquariumRef = db
                .collection("users")
                .doc(currentUser.uid)
                .collection("aquarium")
                .doc("current");

            const aquariumDoc = await aquariumRef.get();

            // Nếu đã có sinh vật trong bể
            if (aquariumDoc.exists) {
                const confirmed = window.confirm(
                    "WARNING!\n\n" +
                    "You already have a creature in your Aquarium.\n" +
                    "Changing creature may replace your current creature and its progress.\n\n" +
                    "Do you want to continue?"
                );

                // Người chơi chọn CANCEL
                if (!confirmed) {
                    if (addAquariumStatus) {
                        addAquariumStatus.textContent =
                            "Creature change cancelled. Your Aquarium is unchanged.";
                    }
                    return;
                }
            }

            // Chưa có sinh vật hoặc người chơi đã xác nhận
            await aquariumRef.set({
                ...currentCreature,
                userId: currentUser.uid,
                updatedAt:
                    firebase.firestore.FieldValue.serverTimestamp()
            });

            if (addAquariumStatus) {
                addAquariumStatus.textContent =
                    "Creature added successfully!";
            }

            window.location.href = "aquarium.html";

        } catch (error) {
            console.error("Add to Aquarium error:", error);

            if (addAquariumStatus) {
                addAquariumStatus.textContent =
                    "Unable to add creature. Please try again.";
            }
        } finally {
            addToAquariumButton.disabled = false;
        }
    });
}

// Khởi chạy trang thông tin sinh vật
loadCreaturePage();
