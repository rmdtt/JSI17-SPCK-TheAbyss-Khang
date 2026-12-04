(() => {
  const $ = (id) => document.getElementById(id);
  const aquarium = $("aquarium");

  let brightness = 100;

  const brightnessValue = $("brightness-value");
  const brightnessIndicator = $("brightness-indicator");

  const brightnessDown = $("brightness-down");
  const brightnessUp = $("brightness-up");

  function updateBrightness() {
    brightness = Math.max(0, Math.min(100, brightness));

    if (aquarium) {
      aquarium.style.setProperty(
        "--water-brightness",
        brightness / 100
      );
    }

    if (brightnessValue) {
      brightnessValue.textContent = `${brightness}%`;
    }

    if (brightnessIndicator) {
      brightnessIndicator.style.left = `${brightness}%`;
      brightnessIndicator.style.transform = "translateX(-50%)";
    }
  }

  if (brightnessDown) {
    brightnessDown.addEventListener("click", () => {
      brightness -= 10;
      updateBrightness();
    });
  }

  if (brightnessUp) {
    brightnessUp.addEventListener("click", () => {
      brightness += 10;
      updateBrightness();
    });
  }

  updateBrightness();
  const bubbleLayer = $("bubble-layer");
  const fish = $("fish");
  const foodLayer = $("food-layer");
  const algaeLayer = $("algae-layer");

  let lastFrame = performance.now();

  function animateFood(amount) {
    if (!foodLayer || !aquarium) return;

    // Số hạt tăng theo lượng thức ăn, tối đa 20 hạt
    const particleCount = Math.min(20, Math.max(1, Math.ceil(amount / 3)));

    for (let i = 0; i < particleCount; i++) {
      const particle = document.createElement("div");
      particle.className = "food-particle";

      particle.style.left = `${5 + Math.random() * 90}%`;
      particle.style.setProperty(
        "--fall-distance",
        `${aquarium.clientHeight - 30}px`
      );
      particle.style.animationDelay = `${Math.random() * 0.8}s`;

      foodLayer.appendChild(particle);

      particle.addEventListener("animationend", () => {
        particle.remove();
      });
    }
  }

  function createBubble() {
    const state = AbyssGame.getState();

    if (state.paused || !state.lightOn || !bubbleLayer) return;

    const bubble = document.createElement("span");
    bubble.className = "bubble";

    const size = 3 + Math.random() * 7;

    bubble.style.width = `${size}px`;
    bubble.style.height = `${size}px`;
    bubble.style.left = `${5 + Math.random() * 90}%`;
    bubble.style.animationDuration = `${4 + Math.random() * 5}s`;

    bubbleLayer.appendChild(bubble);

    window.setTimeout(() => bubble.remove(), 9500);
  }

  function getDepthLighting(depthRange) {
    if (!depthRange) return 1;

    // Lấy hai giá trị độ sâu, ví dụ "1000–3000 m"
    const depths = String(depthRange).match(/\d+(\.\d+)?/g);

    if (!depths || depths.length < 2) return 1;

    const minDepth = Number(depths[0]);
    const maxDepth = Number(depths[1]);
    const averageDepth = (minDepth + maxDepth) / 2;

    if (averageDepth <= 200) return 1;
    if (averageDepth <= 1000) return 0.65;
    if (averageDepth <= 4000) return 0.3;
    return 0.1;
  }

  // =====================================
  // HIỂN THỊ SINH VẬT TRONG AQUARIUM
  // =====================================

  function displayAquariumCreature(data) {
    if (!data || !fish) return;
    currentCreatureSize = getCreatureSizeCm(data.size);
    AbyssGame.setCreatureSize(currentCreatureSize);
    console.log("Creature size:", data.size);
    console.log("Current creature size:", currentCreatureSize);
    const lighting = getDepthLighting(data.depth);
    aquarium.style.setProperty("--depth-lighting", lighting);

    fish.replaceChildren();

    const img = document.createElement("img");

    img.src = data.imageURL;
    img.alt = data.scientificName || "Your creature";
    img.style.width = "180px";
    img.style.height = "180px";
    img.style.objectFit = "contain";

    fish.appendChild(img);

    const nameElement = $("creature-name");

    if (nameElement) {
      nameElement.textContent =
        data.displayName || data.scientificName || "Your Creature";
    }

    const speciesElement = document.querySelector(".creature-card .species");

    if (speciesElement) {
      speciesElement.textContent =
        data.scientificName || "Virtual marine creature";
    }

    console.log("Aquarium creature loaded:", data);
  }

  function getCreatureSizeCm(sizeData) {
    let value;

    if (typeof sizeData === "object" && sizeData !== null) {
      value = sizeData.valueCm;
    } else {
      value = sizeData;
    }

    const match = String(value).match(/[\d.]+/);

    return match ? Number(match[0]) : 0;
  }

  // =====================================
  // TẢI SINH VẬT TỪ FIRESTORE
  // =====================================

  async function loadAquariumCreature(user) {
    if (!user || typeof db === "undefined") return;

    try {
      const creatureDoc = await db
        .collection("users")
        .doc(user.uid)
        .collection("aquarium")
        .doc("current")
        .get();

      if (!creatureDoc.exists) {
        console.log("Tài khoản chưa chọn sinh vật Aquarium.");
        return;
      }

      const data = creatureDoc.data();

      if (!data.imageURL) {
        console.warn("Sinh vật Aquarium chưa có ảnh.");
        return;
      }

      displayAquariumCreature(data);

    } catch (error) {
      console.error("Không thể tải sinh vật Aquarium:", error);
    }
  }

  // =====================================
  // GAME RENDER
  // =====================================

  function render() {
    const s = AbyssGame.getState();
    const cleanButton = $("clean-button");

    if (cleanButton) {
      const alreadyCleaned = s.lastCleanDay === s.day;

      cleanButton.disabled = alreadyCleaned;

      const buttonText = cleanButton.querySelector("strong");
      if (buttonText) {
        buttonText.textContent = alreadyCleaned
          ? "CLEANED TODAY"
          : "CLEAN TANK";
      }
    }

    $("game-clock").textContent = `Day ${s.day} · ${s.clock}`;
    $("day-phase").textContent = s.phase;
    $("health-value").textContent = `${Math.round(s.health)}%`;
    $("hunger-value").textContent = `${Math.round(s.hunger)}%`;
    $("clean-value").textContent = `${Math.round(s.cleanliness)}%`;
    if (algaeLayer) {
      const dirtiness = 1 - Math.max(0, Math.min(100, s.cleanliness)) / 100;

      algaeLayer.style.opacity = dirtiness.toFixed(2);
    }
    $("mood-value").textContent = `${Math.round(s.mood)}%`;
    $("mood-text").textContent = s.moodLabel;
    $("mood-icon").textContent = s.moodIcon;
    $("notice").textContent = s.lastNotice;
    $("temperature-value").textContent = `${s.temperature.toFixed(1)}°C`;
    $("temp-hint").textContent =
      `Target ${s.targetTemperature.toFixed(1)}°C · ${s.phase.toLowerCase()} variation simulated`;

    $("health-meter").style.width = `${s.health}%`;
    $("hunger-meter").style.width = `${s.hunger}%`;
    $("clean-meter").style.width = `${s.cleanliness}%`;
    $("mood-meter").style.width = `${s.mood}%`;

    $("temp-indicator").style.left =
      `${((s.targetTemperature - 10) / 25) * 100}%`;

    aquarium.classList.toggle("light-off", !s.lightOn);

    $("light-label").textContent = `Light: ${s.lightOn ? "On" : "Off"}`;
    $("toy-label").textContent = `Toy: ${s.toyActive ? "On" : "Off"}`;

    $("toy-button").classList.toggle("active", s.toyActive);
    $("light-button").classList.toggle("active", s.lightOn);

    $("pause-button").textContent = s.paused ? "▶" : "Ⅱ";
    $("pause-button").title =
      s.paused ? "Resume simulation" : "Pause simulation";
  }

  function frame(now) {
    const delta = Math.min((now - lastFrame) / 1000, 0.25);

    lastFrame = now;

    AbyssGame.step(delta);
    render();

    requestAnimationFrame(frame);
  }

  // =====================================
  // CÁC NÚT ĐIỀU KHIỂN
  // =====================================

  const feedModal = $("feed-modal");
  const recommendedFood = $("recommended-food");
  const foodAmount = $("food-amount");
  const feedHint = $("feed-hint");

  let currentCreatureSize = 0;

  $("feed-button").addEventListener("click", () => {
    recommendedFood.textContent = "Enter your own amount";
    foodAmount.value = "";
    feedHint.textContent = "Enter the food amount in FU.";
    feedModal.hidden = false;
  });

  $("cancel-feed").addEventListener("click", () => {
    feedModal.hidden = true;
  });

  $("confirm-feed").addEventListener("click", () => {
    const amount = Number(foodAmount.value);
    const recommended = currentCreatureSize * 0.5;

    if (!Number.isFinite(amount) || amount <= 0) {
      feedHint.textContent = "Please enter a valid food amount greater than 0.";
      return;
    }

    AbyssGame.feed(amount, recommended);
    animateFood(amount);

    feedModal.hidden = true;
    render();
  });

  feedModal.addEventListener("click", (event) => {
    if (event.target === feedModal) {
      feedModal.hidden = true;
    }
  });

  $("clean-button").addEventListener("click", () => {
    AbyssGame.cleanTank();
    AbyssGame.save();
    render();
  });

  $("toy-button").addEventListener("click", () => {
    AbyssGame.toggleToy();
    render();
  });

  $("light-button").addEventListener("click", () => {
    AbyssGame.toggleLight();
    render();
  });

  $("temp-down").addEventListener("click", () => {
    AbyssGame.adjustTemperature(-0.5);
    render();
  });

  $("temp-up").addEventListener("click", () => {
    AbyssGame.adjustTemperature(0.5);
    render();
  });

  $("pause-button").addEventListener("click", () => {
    AbyssGame.togglePause();
    render();
  });

  $("speed-select").addEventListener("change", (event) => {
    AbyssGame.setSpeed(event.target.value);
  });

  $("save-button").addEventListener("click", () => {
    AbyssGame.save();
    render();
  });

  $("reset-button").addEventListener("click", () => {
    if (
      confirm(
        "Start a new aquarium simulation? Your current in-memory progress will be reset."
      )
    ) {
      AbyssGame.reset();
      localStorage.removeItem("theAbyssAquariumSave_v1");
      render();
    }
  });

  // =====================================
  // KHỞI ĐỘNG
  // =====================================

  AbyssGame.load();
  render();

  // Theo dõi đăng nhập Firebase
  if (typeof auth !== "undefined") {
    auth.onAuthStateChanged((user) => {
      if (user) {
        loadAquariumCreature(user);
      }
    });
  }

  window.setInterval(createBubble, 650);
  requestAnimationFrame(frame);
})();
