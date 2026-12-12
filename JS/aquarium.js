(() => {
  const $ = (id) => document.getElementById(id);
  const aquarium = $("aquarium");

  // LEADERBOARD DATA
  let currentUser = null;
  let currentCreatureData = null;
  let currentPlayerName = "";
  let lastLeaderboardAgeDays = null;
  let diseaseModalDismissed = false;
  let deathReportDismissed = false;

  const brightnessValue = $("brightness-value");
  const brightnessIndicator = $("brightness-indicator");

  const brightnessDown = $("brightness-down");
  const brightnessUp = $("brightness-up");

  function updateBrightness(s = AbyssGame.getState()) {
    const brightness = Math.max(
      0,
      Math.min(100, Number(s.targetBrightness) || 0)
    );

    if (aquarium) {
      aquarium.style.setProperty(
        "--water-brightness",
        brightness / 100
      );
    }

    if (brightnessValue) {
      brightnessValue.textContent = `${Math.round(brightness)}%`;
    }

    // Giữ nguyên cách căn dấu chấm đã sửa
    if (brightnessIndicator) {
      const track = brightnessIndicator.parentElement;

      if (track) {
        const dotWidth = brightnessIndicator.offsetWidth || 13;
        const trackWidth = track.clientWidth;
        const percent = Math.max(
          0,
          Math.min(100, Number(s.targetBrightness) || 0)
        );

        const x = dotWidth / 2 +
          (trackWidth - dotWidth) * percent / 100;

        brightnessIndicator.style.left = `${x}px`;
        brightnessIndicator.style.transform =
          "translate(-50%, -50%)";
      }
    }
  }

  if (brightnessDown) {
    brightnessDown.addEventListener("click", () => {
      AbyssGame.adjustBrightness(-10);
      render();
    });
  }

  if (brightnessUp) {
    brightnessUp.addEventListener("click", () => {
      AbyssGame.adjustBrightness(10);
      render();
    });
  }

  updateBrightness();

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

    if (state.paused || state.isDead || !bubbleLayer) return;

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
    AbyssGame.setEnvironment(data.depth, data.waterType);
    console.log("Creature depth:", data.depth);
    console.log("Creature water type:", data.waterType);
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


  async function loadPlayerName(user) {
    if (!user) return;

    try {
      const playerDoc = await db
        .collection("players")
        .doc(user.uid)
        .get();

      if (playerDoc.exists) {
        currentPlayerName = playerDoc.data().displayName || "Explorer";
      } else {
        currentPlayerName = "Explorer";
      }

      console.log("Player name:", currentPlayerName);

    } catch (error) {
      console.error("Cannot load player name:", error);
    }
  }


  async function syncLeaderboard() {
    console.log("SYNC CHECK:", {
      currentUser,
      currentCreatureData,
      currentPlayerName
    });
    if (!currentUser || !currentCreatureData || !currentPlayerName) {
      return;
    }

    try {
      const gameState = AbyssGame.getState();

      const creatureName =
        currentCreatureData.displayName ||
        currentCreatureData.scientificName ||
        "Your Creature";

      const creatureSize =
        `${Number(gameState.creatureSizeCm) || 0} cm`;

      await db.collection("leaderboard")
        .doc(currentUser.uid)
        .set({
          displayName: currentPlayerName,
          creatureName: creatureName,
          size: creatureSize,
          ageDays: Number(gameState.ageDays) || 0,
          updatedAt: firebase.firestore.FieldValue.serverTimestamp()
        });

      console.log("Leaderboard synced!");
      console.log("LEADERBOARD WRITE SUCCESS");

    } catch (error) {
      console.error("Leaderboard sync failed:", error);
    }
  }


  async function loadLeaderboard() {
    const tbody = document.getElementById("leaderboard-body");
    if (!tbody) return;

    tbody.textContent = "";

    try {
      const snapshot = await db.collection("leaderboard").get();

      const entries = snapshot.docs
        .map(doc => doc.data())
        .filter(data =>
          typeof data.displayName === "string" &&
          typeof data.creatureName === "string" &&
          typeof data.size === "string" &&
          typeof data.ageDays === "number"
        )
        .sort((a, b) => {
          const sizeA = parseFloat(a.size.replace(",", ".")) || 0;
          const sizeB = parseFloat(b.size.replace(",", ".")) || 0;
          return sizeB - sizeA;
        });

      if (entries.length === 0) {
        const row = document.createElement("tr");
        const cell = document.createElement("td");
        cell.colSpan = 4;
        cell.textContent = "No entries yet.";
        row.appendChild(cell);
        tbody.appendChild(row);
        return;
      }

      entries.forEach(entry => {
        const row = document.createElement("tr");

        [
          entry.displayName,
          entry.creatureName,
          entry.size,
          `${entry.ageDays} DAYS`
        ].forEach(value => {
          const cell = document.createElement("td");
          cell.textContent = value;
          row.appendChild(cell);
        });

        tbody.appendChild(row);
      });

    } catch (error) {
      console.error("Cannot load leaderboard:", error);
      tbody.textContent = "Could not load leaderboard.";
    }
  }

  window.loadAbyssLeaderboard = loadLeaderboard;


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

      // Lưu thông tin sinh vật để dùng cho Leaderboard
      currentUser = user;
      currentCreatureData = data;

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

  function getGameTimestamp() {
    const s = AbyssGame.getState();
    return `Day ${s.day} · ${s.clock}`;
  }

  let lastRenderedNotice = null;
  let lastRenderedThought = null;


  function renderDeathReport(s) {
    if (!s.isDead || deathReportDismissed) return;

    const overlay = $("death-report-overlay");
    if (!overlay) return;

    overlay.style.display = "block";

    $("death-cause").textContent =
      s.deathCause || "Unknown";

    $("death-reason").textContent =
      s.deathReason || "Health reached zero.";

    $("death-day").textContent =
      s.deathDay ?? s.day;

    $("death-lowest-health").textContent =
      `${Number(s.lowestHealth).toFixed(1)} / 100`;

    $("death-health-recovered").textContent =
      Number(s.healthRecovered).toFixed(1);

    $("death-disease-count").textContent =
      s.totalDiseaseCases ?? 0;

    $("death-treatment-count").textContent =
      s.totalMedicalTreatments ?? 0;

    const survivalSeconds = Number(s.survivalTime) || 0;
    const survivalDays = survivalSeconds / 180;

    $("death-survival-time").textContent =
      `${survivalDays.toFixed(1)} simulated days`;

    const healthLabels = {
      temperature: "Temperature",
      brightness: "Brightness",
      hunger: "Hunger",
      cleanliness: "Cleanliness",
      mood: "Mood",
      disease: "Disease",
      overfeeding: "Overfeeding"
    };

    const healthBreakdown = $("death-health-breakdown");

    healthBreakdown.innerHTML = "";

    for (const [key, label] of Object.entries(healthLabels)) {
      const value = Number(s.healthLost?.[key]) || 0;

      const row = document.createElement("p");
      row.textContent = `${label}: -${value.toFixed(2)} Health`;

      healthBreakdown.appendChild(row);
    }

    const activityLabels = {
      feedCount: "Feedings",
      cleanCount: "Tank cleanings",
      temperatureAdjustCount: "Temperature adjustments",
      brightnessAdjustCount: "Brightness adjustments",
      toyInteractionCount: "Toy interactions",
      medicalTreatmentCount: "Medical treatments"
    };

    const activityBreakdown = $("death-activity-breakdown");

    activityBreakdown.innerHTML = "";

    for (const [key, label] of Object.entries(activityLabels)) {
      const value = Number(s.activityStats?.[key]) || 0;

      const row = document.createElement("p");
      row.textContent = `${label}: ${value}`;

      activityBreakdown.appendChild(row);
    }
  }
  const closeDeathReportButton = $("close-death-report");

  closeDeathReportButton?.addEventListener("click", () => {
    deathReportDismissed = true;

    const overlay = $("death-report-overlay");

    if (overlay) {
      overlay.style.display = "none";
    }
  });


  function render() {
    const s = AbyssGame.getState();

    if (fish) {
      const creatureImage = fish.querySelector("img");

      if (creatureImage) {
        creatureImage.classList.remove(
          "creature-too-cold",
          "creature-too-hot",
          "creature-normal"
        );

        if (s.temperatureColor === "cold") {
          creatureImage.classList.add("creature-too-cold");
        } else if (s.temperatureColor === "hot") {
          creatureImage.classList.add("creature-too-hot");
        } else {
          creatureImage.classList.add("creature-normal");
        }
      }
    }
    if (fish) {
      const creatureImage = fish.querySelector("img");

      if (creatureImage) {
        creatureImage.classList.toggle(
          "creature-dead",
          s.isDead
        );
      }
    }
    renderDeathReport(s);
    // DISEASE PANEL
    const diseasePanel = $("disease-panel");
    const diseaseOpenButton = $("disease-open-button");

    if (diseaseOpenButton) {
      diseaseOpenButton.hidden = !s.hasDisease;
    }
    const diseaseName = $("disease-name");
    const diseaseSeverity = $("disease-severity");
    const diseaseRecovery = $("disease-recovery");
    const recoveryFill = $("recovery-fill");
    const treatmentCharges = $("treatment-charges");
    const diseaseHint = $("disease-hint");
    const treatmentButton = $("treatment-button");

    const diseaseOverlay = $("disease-overlay");

    if (s.hasDisease && !diseaseModalDismissed) {
      if (diseasePanel) {
        diseasePanel.style.display = "block";
      }

      if (diseaseOverlay) {
        diseaseOverlay.style.display = "block";
      }
    }

    if (!s.hasDisease) {
      diseaseModalDismissed = false;

      if (diseasePanel) {
        diseasePanel.style.display = "none";
      }

      if (diseaseOverlay) {
        diseaseOverlay.style.display = "none";
      }
    }

    if (diseaseName) {
      diseaseName.textContent = s.hasDisease
        ? (s.diseaseName || "Aquarium Disease")
        : "No disease";
    }

    if (diseaseSeverity) {
      diseaseSeverity.textContent = s.hasDisease
        ? s.diseaseSeverity
        : "NONE";
    }

    if (diseaseRecovery || recoveryFill) {
      const recoveryDays = {
        MILD: 2,
        MODERATE: 4,
        SEVERE: 7,
        CRITICAL: 12
      };

      const severity = s.diseaseSeverity;
      const requiredSeconds = recoveryDays[severity] * 180;

      const progress = s.hasDisease && requiredSeconds > 0
        ? Math.min(
          100,
          (s.diseaseRecoveryProgress / requiredSeconds) * 100
        )
        : 0;

      if (diseaseRecovery) {
        diseaseRecovery.textContent = s.hasDisease
          ? `${progress.toFixed(1)}%`
          : "0%";
      }

      if (recoveryFill) {
        recoveryFill.style.width = `${progress}%`;
      }
    }

    if (treatmentCharges) {
      treatmentCharges.textContent = s.treatmentCharges;
    }

    if (diseaseHint) {
      diseaseHint.textContent = s.hasDisease
        ? "Your creature needs medical attention."
        : "Your creature is healthy.";
    }

    if (treatmentButton) {
      treatmentButton.disabled =
        !s.hasDisease || s.treatmentCharges <= 0;
    }

    if (
      currentUser &&
      currentCreatureData &&
      currentPlayerName &&
      s.ageDays !== lastLeaderboardAgeDays
    ) {
      lastLeaderboardAgeDays = s.ageDays;
      syncLeaderboard();
    }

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
    const noticeElement = $("notice");
    const noticeTimeElement = $("notice-time");

    if (noticeElement && s.lastNotice !== lastRenderedNotice) {
      noticeElement.textContent = s.lastNotice;

      if (noticeTimeElement) {
        noticeTimeElement.textContent = getGameTimestamp();
      }

      lastRenderedNotice = s.lastNotice;
    }
    const thoughtElement = $("creature-comment");
    const thoughtTimeElement = $("creature-comment-time");

    if (
      thoughtElement &&
      s.creatureThought !== undefined &&
      s.creatureThought !== lastRenderedThought
    ) {
      thoughtElement.textContent = s.creatureThought;

      if (thoughtTimeElement) {
        thoughtTimeElement.textContent = getGameTimestamp();
      }

      lastRenderedThought = s.creatureThought;
    }
    $("temperature-value").textContent = `${s.temperature.toFixed(1)}°C`;
    const compatibilityDot = $("compatibility-dot");
    const compatibilityText = $("compatibility-text");

    if (compatibilityDot && compatibilityText) {
      const indicator = s.temperatureIndicator;

      if (compatibilityDot && compatibilityText && indicator) {
        compatibilityDot.style.backgroundColor = indicator.color;

        compatibilityDot.style.boxShadow =
          `0 0 8px ${indicator.color}`;

        compatibilityText.textContent = indicator.label;
      }
    }

    updateBrightness(s);

    // BRIGHTNESS COMPATIBILITY
    const brightnessCompatibilityDot =
      $("brightness-compatibility-dot");

    const brightnessCompatibilityText =
      $("brightness-compatibility-text");

    if (
      brightnessCompatibilityDot &&
      brightnessCompatibilityText &&
      s.brightnessIndicator
    ) {
      const indicator = s.brightnessIndicator;

      brightnessCompatibilityDot.style.backgroundColor =
        indicator.color;

      brightnessCompatibilityDot.style.boxShadow =
        `0 0 8px ${indicator.color}`;

      brightnessCompatibilityText.textContent =
        indicator.label;
    }
    const temperatureInput = $("temperature-input");

    if (
      temperatureInput &&
      document.activeElement !== temperatureInput &&
      temperatureDraft === null
    ) {
      temperatureInput.value =
        s.targetTemperature.toFixed(1);
    }
    $("temp-hint").textContent =
      `Target ${s.targetTemperature.toFixed(1)}°C · ${s.phase.toLowerCase()} variation simulated`;

    $("health-meter").style.width = `${s.health}%`;
    $("hunger-meter").style.width = `${s.hunger}%`;
    $("clean-meter").style.width = `${s.cleanliness}%`;
    $("mood-meter").style.width = `${s.mood}%`;

    const tempIndicator = $("temp-indicator");

    if (tempIndicator) {
      tempIndicator.style.left =
        `${((s.temperature + 2) / 37) * 100}%`;
    }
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

  const treatmentButton = $("treatment-button");

  const diseaseOpenButton = $("disease-open-button");
  const diseasePanel = $("disease-panel");

  const diseaseOverlay = $("disease-overlay");

  if (diseaseOpenButton && diseasePanel && diseaseOverlay) {
    diseaseOpenButton.addEventListener("click", () => {
      diseaseModalDismissed = false;
      diseasePanel.style.display = "block";
      diseaseOverlay.style.display = "block";
    });
  }

  const diseaseCloseButton = $("disease-close-button");

  if (diseaseCloseButton && diseasePanel && diseaseOverlay) {
    diseaseCloseButton.addEventListener("click", () => {
      diseaseModalDismissed = true;

      diseasePanel.style.display = "none";
      diseaseOverlay.style.display = "none";
    });

    diseaseOverlay.addEventListener("click", () => {
      diseaseModalDismissed = true;

      diseasePanel.style.display = "none";
      diseaseOverlay.style.display = "none";
    });
  }

  if (treatmentButton) {
    treatmentButton.addEventListener("click", () => {
      const s = AbyssGame.getState();

      if (!s.hasDisease) return;

      if (s.treatmentCharges <= 0) {
        alert("You don't have any medical treatment charges!");
        return;
      }

      const confirmed = confirm(
        "Use 1 medical treatment charge? There is a 50% chance of recovery and a 50% chance of death."
      );

      if (!confirmed) return;

      AbyssGame.useMedicalTreatment();
      AbyssGame.save();

      const updatedState = AbyssGame.getState();

      if (!updatedState.hasDisease) {
        diseasePanel.style.display = "none";
        diseaseOverlay.style.display = "none";
      }

      render();
    });
  }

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

  const temperatureInput = $("temperature-input");
  let temperatureDraft = null;
  temperatureInput.addEventListener("focus", () => {
    console.log("INPUT FOCUSED");
  });

  temperatureInput.addEventListener("blur", () => {
    console.log("INPUT LOST FOCUS");
  });
  const temperatureApply = $("temperature-apply");

  temperatureApply.addEventListener("click", () => {
    const rawValue = (temperatureDraft ?? temperatureInput.value).trim();

    console.log("RAW VALUE:", rawValue);

    const value = Number(rawValue);

    if (
      temperatureInput.value.trim() === "" ||
      !Number.isFinite(value) ||
      value < -2 ||
      value > 35
    ) {
      $("temp-hint").textContent =
        "Please enter a temperature between -2°C and 35°C.";
      return;
    }

    AbyssGame.adjustTemperature(
      value - AbyssGame.getState().targetTemperature
    );

    temperatureInput.value = value.toFixed(1);
    temperatureDraft = null;

    $("temp-hint").textContent =
      `Target temperature set to ${value.toFixed(1)}°C.`;

    render();
  });

  temperatureInput.addEventListener("input", () => {
    temperatureDraft = temperatureInput.value;
  });

  temperatureInput.addEventListener("keydown", (event) => {
    if (event.key === "Enter") {
      temperatureApply.click();
    }
  });

  $("pause-button").addEventListener("click", () => {
    AbyssGame.togglePause();
    render();
  });

  $("speed-select").addEventListener("change", (event) => {
    AbyssGame.setSpeed(event.target.value);
  });


  $("save-button").addEventListener("click", async () => {
    AbyssGame.save();

    if (currentUser && currentCreatureData && currentPlayerName) {
      await syncLeaderboard();
    }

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

  // Theo dõi đăng nhập Firebase

  // Theo dõi đăng nhập Firebase
  if (typeof auth !== "undefined") {
    auth.onAuthStateChanged(async (user) => {
      if (user) {
        currentUser = user;

        AbyssGame.setSaveUser(user.uid);
        AbyssGame.load();
        render();

        await loadPlayerName(user);
        await loadAquariumCreature(user);
        await syncLeaderboard();

      } else {
        currentUser = null;
        currentPlayerName = "";
        currentCreatureData = null;

        AbyssGame.setSaveUser(null);
        AbyssGame.reset();
        render();
      }
    });
  }


  window.setInterval(createBubble, 650);
  requestAnimationFrame(frame);
})();
