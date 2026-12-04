
const imageInput = document.getElementById("creature-image");
const preview = document.getElementById("creature-preview");
const fileName = document.getElementById("add-cre-filename");
const addButton = document.getElementById("add-cre-submit");
const statusText = document.getElementById("add-cre-status");

const modal = document.getElementById("remove-bg-modal");
const removeBgButton = document.getElementById("remove-bg-btn");
const continueButton = document.getElementById("continue-add-btn");

// Cloudinary configuration
const CLOUDINARY_CLOUD_NAME = "r95y5qmu";
const CLOUDINARY_UPLOAD_PRESET = "the_abyss_upload";

let selectedImage = null;
let previewURL = null;
let isSaving = false;


// Wait until Firebase confirms the current login state
function getCurrentUser() {
    return new Promise((resolve) => {
        if (auth.currentUser) {
            resolve(auth.currentUser);
            return;
        }

        const unsubscribe = auth.onAuthStateChanged((user) => {
            unsubscribe();
            resolve(user);
        });
    });
}


// Get the depth zone from the depth range
// Get the depth zone from minimum and maximum depth
function getDepthZone(minDepth, maxDepth) {
    if (
        !Number.isFinite(minDepth) ||
        !Number.isFinite(maxDepth) ||
        minDepth < 0 ||
        maxDepth > 11000 ||
        minDepth > maxDepth
    ) {
        return null;
    }

    const averageDepth = (minDepth + maxDepth) / 2;

    if (averageDepth <= 200) return "shallow";
    if (averageDepth <= 1000) return "medium";
    if (averageDepth <= 4000) return "deep";
    return "abyssal";
}


// Upload image to Cloudinary
async function uploadImageToCloudinary(file) {
    const uploadURL =
        `https://api.cloudinary.com/v1_1/${CLOUDINARY_CLOUD_NAME}/image/upload`;

    const formData = new FormData();

    formData.append("file", file);
    formData.append("upload_preset", CLOUDINARY_UPLOAD_PRESET);

    const response = await fetch(uploadURL, {
        method: "POST",
        body: formData
    });

    const result = await response.json();

    if (!response.ok) {
        throw new Error(
            result.error?.message || "Could not upload image to Cloudinary."
        );
    }

    return result;
}


// Save creature information to Firestore
async function saveCreature() {
    if (isSaving) return;

    const user = await getCurrentUser();

    if (!user) {
        statusText.textContent = "Please log in before adding a creature.";
        return;
    }

    if (!selectedImage) {
        statusText.textContent = "Please upload a creature image first.";
        return;
    }

    // Collect creature information
    const scientificName =
        document.getElementById("scientific-name").value.trim();

    const size = Number(
        document.getElementById("creature-size").value
    );

    const minDepth = Number(
        document.getElementById("depth-min").value
    );

    const maxDepth = Number(
        document.getElementById("depth-max").value
    );

    const waterType =
        document.getElementById("water-type").value;

    const habitat =
        document.getElementById("creature-habitat").value;

    // Validate required fields
    if (
        !scientificName ||
        document.getElementById("creature-size").value === "" ||
        document.getElementById("depth-min").value === "" ||
        document.getElementById("depth-max").value === "" ||
        !waterType ||
        !habitat
    ) {
        statusText.textContent =
            "Please complete all creature information fields.";
        return;
    }

    // Validate numeric values
    if (!Number.isFinite(size) || size <= 0) {
        statusText.textContent = "Please enter a valid creature size.";
        return;
    }

    if (
        !Number.isFinite(minDepth) ||
        !Number.isFinite(maxDepth) ||
        minDepth < 0 ||
        maxDepth > 11000 ||
        minDepth > maxDepth
    ) {
        statusText.textContent =
            "Please enter a valid depth range between 0 and 11000 m.";
        return;
    }

    const depthRange = `${minDepth}–${maxDepth} m`;
    const zone = getDepthZone(minDepth, maxDepth);

    if (!zone) {
        statusText.textContent = "Invalid depth range.";
        return;
    }

    isSaving = true;
    continueButton.disabled = true;
    addButton.disabled = true;

    try {
        statusText.textContent = "Uploading creature image...";

        // 1. Upload image to Cloudinary
        const uploadedImage =
            await uploadImageToCloudinary(selectedImage);

        // 2. Prepare creature data
        const creatureData = {
            scientificName,
            size: `${size} cm`,
            depthRange,
            minDepth,
            maxDepth,
            waterType,
            habitat,
            zone,

            imageURL: uploadedImage.secure_url,
            imagePublicId: uploadedImage.public_id,

            userId: user.uid,
            createdAt: firebase.firestore.FieldValue.serverTimestamp()
        };

        statusText.textContent = "Saving creature information...";

        // 3. Save under the current user's collection
        await db
            .collection("users")
            .doc(user.uid)
            .collection("creatures")
            .add(creatureData);

        statusText.textContent = "Creature added successfully!";

        // 4. Reset the form
        imageInput.value = "";
        document.getElementById("scientific-name").value = "";
        document.getElementById("creature-size").value = "";
        document.getElementById("depth-min").value = "";
        document.getElementById("depth-max").value = "";
        document.getElementById("water-type").value = "";
        document.getElementById("creature-habitat").value = "";

        selectedImage = null;

        if (previewURL) {
            URL.revokeObjectURL(previewURL);
            previewURL = null;
        }

        preview.src = "";
        preview.style.display = "none";
        fileName.textContent = "";

        addButton.disabled = true;
        modal.classList.remove("active");

    } catch (error) {
        console.error("Add creature error:", error);

        statusText.textContent =
            error.message || "Something went wrong. Please try again.";

    } finally {
        isSaving = false;
        continueButton.disabled = false;
        addButton.disabled = !selectedImage;
    }
}


// Select and preview image
imageInput.addEventListener("change", function () {
    const file = this.files[0];

    if (!file) return;

    const allowedTypes = [
        "image/png",
        "image/jpeg",
        "image/webp"
    ];

    if (!allowedTypes.includes(file.type)) {
        alert("Please choose a PNG, JPG or WEBP image.");
        this.value = "";
        return;
    }

    // Maximum image size: 10 MB
    if (file.size > 10 * 1024 * 1024) {
        alert("Image must be smaller than 10 MB.");
        this.value = "";
        return;
    }

    selectedImage = file;

    if (previewURL) {
        URL.revokeObjectURL(previewURL);
    }

    previewURL = URL.createObjectURL(file);

    preview.src = previewURL;
    preview.style.display = "block";

    fileName.textContent = file.name;

    addButton.disabled = false;
    statusText.textContent = "";
});


// Show remove background modal
addButton.addEventListener("click", function () {
    if (!selectedImage) {
        alert("Please upload a creature image first.");
        return;
    }

    modal.classList.add("active");
});


// Open remove.bg in a new tab
removeBgButton.addEventListener("click", function () {
    window.open(
        "https://www.remove.bg/",
        "_blank",
        "noopener,noreferrer"
    );
});


// Continue and save creature
continueButton.addEventListener("click", function () {
    saveCreature();
});


// Close modal when clicking outside
modal.addEventListener("click", function (event) {
    if (event.target === modal && !isSaving) {
        modal.classList.remove("active");
    }
});

// Chỉ cho phép nhập số dương hoặc số thập phân
["creature-size", "depth-min", "depth-max"].forEach(id => {
    const input = document.getElementById(id);

    input.addEventListener("input", () => {
        if (Number(input.value) < 0) {
            input.value = "";
        }
    });
});

const depthMin = document.getElementById("depth-min");
const depthMax = document.getElementById("depth-max");

function validateDepthRange() {
    const min = Number(depthMin.value);
    const max = Number(depthMax.value);

    const invalid =
        depthMin.value !== "" &&
        depthMax.value !== "" &&
        max < min;

    depthMax.setCustomValidity(
        invalid
            ? "Maximum depth must be greater than or equal to minimum depth."
            : ""
    );
}

depthMin.addEventListener("input", validateDepthRange);
depthMax.addEventListener("input", validateDepthRange);

// Check required HTML elements
const requiredElements = [
    imageInput,
    preview,
    fileName,
    addButton,
    statusText,
    modal,
    removeBgButton,
    continueButton,
    document.getElementById("scientific-name"),
    document.getElementById("creature-size"),
    document.getElementById("depth-min"),
    document.getElementById("depth-max"),
    document.getElementById("water-type"),
    document.getElementById("creature-habitat")
];

if (requiredElements.some(element => !element)) {
    console.error("Some required HTML elements are missing.");
}