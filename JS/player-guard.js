
document.addEventListener("DOMContentLoaded", async () => {
    const auth = firebase.auth();
    const db = firebase.firestore();

    // Ẩn khu vực game trong lúc kiểm tra
    const game = document.querySelector(".room");
    if (game) game.style.visibility = "hidden";

    auth.onAuthStateChanged(async (user) => {
        if (!user) {
            window.location.replace("login.html");
            return;
        }

        try {
            const playerRef = db.collection("players").doc(user.uid);
            const playerDoc = await playerRef.get();

            if (playerDoc.exists &&
                playerDoc.data().displayName?.trim()) {
                if (game) game.style.visibility = "visible";
                return;
            }

            const playerName = prompt(
                "WELCOME TO THE ABYSS!\nEnter your Player Name (3–20 characters):"
            );

            if (playerName === null) {
                window.location.replace("home.html");
                return;
            }

            const name = playerName.trim();

            if (name.length < 3 || name.length > 20) {
                alert("Player Name must contain 3–20 characters.");
                window.location.replace("home.html");
                return;
            }

            await playerRef.set({
                displayName: name,
                createdAt: firebase.firestore.FieldValue.serverTimestamp()
            });

            if (game) game.style.visibility = "visible";

        } catch (error) {
            console.error("Player verification error:", error);
            alert("Unable to verify your Player Profile. Please try again.");
            window.location.replace("home.html");
        }
    });
});
