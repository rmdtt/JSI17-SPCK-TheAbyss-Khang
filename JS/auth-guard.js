document.addEventListener("DOMContentLoaded", () => {
    if (typeof firebase === "undefined" || !firebase.auth) {
        console.error("Firebase Authentication chưa được tải!");
        return;
    }

    const auth = firebase.auth();

    const navAuth = document.getElementById("nav-auth");
    const navUser = document.getElementById("nav-user");
    const navEmail = document.getElementById("nav-user-email");
    const logoutBtn = document.getElementById("logout-btn");

    // Cập nhật Navbar theo trạng thái đăng nhập
    auth.onAuthStateChanged((user) => {
        if (user) {
            if (navAuth) navAuth.style.display = "none";
            if (navUser) navUser.style.display = "flex";

            if (navEmail) {
                navEmail.textContent =
                    user.displayName || user.email || "Explorer";
            }
        } else {
            if (navAuth) navAuth.style.display = "flex";
            if (navUser) navUser.style.display = "none";
        }
    });

    // Đăng xuất
    if (logoutBtn) {
        logoutBtn.addEventListener("click", async () => {
            try {
                await auth.signOut();
                window.location.href = "home.html";
            } catch (error) {
                console.error("Logout error:", error);
            }
        });
    }
});

// Chặn khách truy cập Aquarium và Add Creature

async function checkAuthNavigation(event, destination) {
    event.preventDefault();

    if (typeof firebase === "undefined" || !firebase.auth) {
        console.error("Firebase chưa được khởi tạo!");
        return false;
    }

    const auth = firebase.auth();
    const user = auth.currentUser;

    if (!user) {
        alert("Please login or create an account first!");
        window.location.href = "login.html";
        return false;
    }

    // Chỉ kiểm tra Player Name khi vào Aquarium
    if (destination.includes("aquarium.html")) {
        try {
            const db = firebase.firestore();
            const playerRef = db.collection("players").doc(user.uid);
            const playerDoc = await playerRef.get();

            if (!playerDoc.exists || !playerDoc.data().displayName) {
                const playerName = prompt(
                    "Welcome to The Abyss!\nEnter your Player Name:"
                );

                if (playerName === null) return false;

                const name = playerName.trim();

                if (name.length < 3 || name.length > 20) {
                    alert("Player Name must contain 3–20 characters.");
                    return false;
                }

                await playerRef.set({
                    displayName: name,
                    createdAt: firebase.firestore.FieldValue.serverTimestamp()
                });
            }

            window.location.href = destination;

        } catch (error) {
            console.error("Player registration error:", error);
            alert("Unable to register Player Name. Please try again.");
        }

        return false;
    }

    window.location.href = destination;
    return false;
}
