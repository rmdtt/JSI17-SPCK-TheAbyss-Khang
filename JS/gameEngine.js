
/* =====================================================
   THE ABYSS - GAME ENGINE
   Creature Simulation, Growth, Temperature,
   Brightness, Health, Disease & Lifecycle
===================================================== */

window.AbyssGame = (() => {

  // ===================================================
  // CONFIGURATION
  // ===================================================

  const DAY_LENGTH_SECONDS = 180;
  const CYCLE_LENGTH_SECONDS = 90;
  let SAVE_KEY = null;

  function setSaveUser(uid) {
    if (!uid) {
      SAVE_KEY = null;
      return;
    }

    SAVE_KEY = `theAbyssAquariumSave_v1_${uid}`;
  }

  const MAX_HEALTH = 100;
  const MAX_MOOD = 100;

  // ===================================================
  // DISEASE CONFIGURATION
  // ===================================================

  const INITIAL_TREATMENT_CHARGES = 1;
  const TREATMENT_INTERVAL_DAYS = 10;

  const DISEASE_DAMAGE_RATES = {
    MILD: 0.0045,
    MODERATE: 0.009,
    SEVERE: 0.018,
    CRITICAL: 0.036
  };

  const DISEASE_RECOVERY_DAYS = {
    MILD: 2,
    MODERATE: 4,
    SEVERE: 7,
    CRITICAL: 12
  };

  // ===================================================
  // HEALTH CONFIGURATION
  // ===================================================

  const TEMPERATURE_DAMAGE_PER_DEGREE = 0.003;
  const BRIGHTNESS_DAMAGE_PER_PERCENT = 0.0003;

  const HEALTH_RECOVERY_RATE = 0.05;

  const HUNGER_DAMAGE_RATE = 0.012;
  const CLEANLINESS_DAMAGE_RATE = 0.008;
  const MOOD_DAMAGE_RATE = 0.006;

  // ===================================================
  // INITIAL STATE
  // ===================================================

  const initialState = () => ({
    day: 1,
    daySeconds: 0,
    ageDays: 0,

    // Temperature
    temperature: 24,
    targetTemperature: 24,
    idealTemperature: 24,
    temperatureCompatibility: 100,
    temperatureStatus: "OPTIMAL",

    // Brightness
    brightness: 100,
    targetBrightness: 100,
    idealBrightness: 100,
    brightnessCompatibility: 100,
    brightnessStatus: "OPTIMAL",

    // Environment
    waterType: "Warm",
    depth: "0–200 m",

    // Health
    health: MAX_HEALTH,
    healthStatus: "STABLE",

    // Health Statistics
    healthLost: {
      temperature: 0,
      brightness: 0,
      hunger: 0,
      cleanliness: 0,
      mood: 0,
      disease: 0,
      overfeeding: 0
    },

    healthRecovered: 0,
    lowestHealth: MAX_HEALTH,

    // Creature condition
    mood: 72,
    hunger: 20,
    cleanliness: 100,

    // Growth
    creatureSizeCm: 0,
    initialCreatureSizeCm: 0,
    growthRate: 0,

    // Daily actions
    feedsToday: 0,
    lastCleanDay: 0,

    // Activity Statistics
    activityStats: {
      feedCount: 0,
      cleanCount: 0,
      temperatureAdjustCount: 0,
      brightnessAdjustCount: 0,
      toyInteractionCount: 0,
      medicalTreatmentCount: 0
    },

    // Disease Statistics
    totalDiseaseCases: 0,
    totalMedicalTreatments: 0,

    // Toy
    toyActive: false,

    // Simulation
    paused: true,
    speed: 1,

    // Disease
    diseaseRisk: 0,
    diseaseChance: 0,
    hasDisease: false,
    diseaseName: "Aquarium Disease",
    diseaseSeverity: "NONE",
    diseaseRecoveryProgress: 0,

    // Medical treatment
    treatmentCharges: INITIAL_TREATMENT_CHARGES,
    lastTreatmentRewardDay: 0,

    // Lifecycle
    isDead: false,
    deathDay: null,
    deathReason: "",
    deathCause: "Unknown",
    survivalTime: 0,

    lastNotice: "Everything looks calm.",
    creatureThought: "I feel comfortable here!"
  });

  let state = initialState();

  // ===================================================
  // GENERAL HELPERS
  // ===================================================

  function clamp(value, min = 0, max = 100) {
    return Math.min(max, Math.max(min, value));
  }

  function setCreatureSize(sizeCm) {
    const size = Number(sizeCm);

    if (!Number.isFinite(size) || size <= 0) return;

    state.creatureSizeCm = size;
    state.initialCreatureSizeCm = size;
  }

  function setEnvironment(depth, waterType) {
    state.depth = String(depth || "0–200 m");

    const type = String(waterType || "Warm").toLowerCase();

    state.waterType = type === "cold" ? "Cold" : "Warm";

    updateIdealTemperature();
    updateIdealBrightness();
  }

  // ===================================================
  // DEPTH SYSTEM
  // ===================================================

  function getDepthMeters(depth) {
    const numbers = String(depth || "")
      .replace(/,/g, "")
      .match(/\d+(\.\d+)?/g);

    if (!numbers || numbers.length === 0) return 0;

    if (numbers.length >= 2) {
      return (Number(numbers[0]) + Number(numbers[1])) / 2;
    }

    return Number(numbers[0]);
  }

  // ===================================================
  // IDEAL TEMPERATURE
  // ===================================================

  function getIdealTemperature() {
    const meters = getDepthMeters(state.depth);

    if (state.waterType === "Cold") {
      if (meters >= 9000) return 1.5;
      if (meters >= 6000) return 1.5;
      if (meters >= 4000) return 1.5;
      if (meters >= 1000) return 2;

      return 2;
    }

    if (meters >= 9000) return 1.5;
    if (meters >= 6000) return 3;
    if (meters >= 4000) return 7;
    if (meters >= 1000) return 17;

    return 27;
  }

  function updateIdealTemperature() {
    state.idealTemperature = getIdealTemperature();
    updateTemperatureCompatibility();
  }

  // ===================================================
  // TEMPERATURE COMPATIBILITY
  // ===================================================

  function updateTemperatureCompatibility() {
    const difference = Math.abs(
      state.targetTemperature - state.idealTemperature
    );

    const compatibility = clamp(100 - difference * 8);

    state.temperatureCompatibility = compatibility;

    if (compatibility >= 90) {
      state.temperatureStatus = "OPTIMAL";
    } else if (compatibility >= 70) {
      state.temperatureStatus = "GOOD";
    } else if (compatibility >= 40) {
      state.temperatureStatus = "FAIR";
    } else if (compatibility >= 20) {
      state.temperatureStatus = "POOR";
    } else {
      state.temperatureStatus = "DANGEROUS";
    }

    return compatibility;
  }

  function getTemperatureColor() {
    const difference =
      state.temperature - state.idealTemperature;

    if (difference < -1) {
      return "cold";
    }

    if (difference > 1) {
      return "hot";
    }

    return "normal";
  }

  function getTemperatureIndicator() {
    const value = state.temperatureCompatibility;

    if (value >= 90) {
      return {
        color: "#22c55e",
        label: "OPTIMAL - Ideal temperature"
      };
    }

    if (value >= 70) {
      return {
        color: "#84cc16",
        label: "GOOD - Suitable temperature"
      };
    }

    if (value >= 40) {
      return {
        color: "#eab308",
        label: "FAIR - Temperature needs adjustment"
      };
    }

    if (value >= 20) {
      return {
        color: "#f97316",
        label: "POOR - Temperature is unsuitable"
      };
    }

    return {
      color: "#ef4444",
      label: "DANGEROUS - Critical temperature mismatch"
    };
  }

  // ===================================================
  // IDEAL BRIGHTNESS
  // ===================================================

  function getIdealBrightness() {
    const meters = getDepthMeters(state.depth);

    if (meters >= 9000) return 0;
    if (meters >= 6000) return 2;
    if (meters >= 4000) return 5;
    if (meters >= 1000) return 15;
    if (meters >= 200) return 40;

    return 100;
  }

  function updateIdealBrightness() {
    state.idealBrightness = getIdealBrightness();
    updateBrightnessCompatibility();
  }

  // ===================================================
  // BRIGHTNESS COMPATIBILITY
  // ===================================================

  function updateBrightnessCompatibility() {
    const difference = Math.abs(
      state.targetBrightness - state.idealBrightness
    );

    const compatibility = clamp(100 - difference);

    state.brightnessCompatibility = compatibility;

    if (compatibility >= 90) {
      state.brightnessStatus = "OPTIMAL";
    } else if (compatibility >= 70) {
      state.brightnessStatus = "GOOD";
    } else if (compatibility >= 40) {
      state.brightnessStatus = "FAIR";
    } else if (compatibility >= 20) {
      state.brightnessStatus = "POOR";
    } else {
      state.brightnessStatus = "DANGEROUS";
    }

    return compatibility;
  }

  function getBrightnessIndicator() {
    const value = state.brightnessCompatibility;

    if (value >= 90) {
      return {
        color: "#22c55e",
        label: "OPTIMAL - Ideal brightness"
      };
    }

    if (value >= 70) {
      return {
        color: "#84cc16",
        label: "GOOD - Suitable brightness"
      };
    }

    if (value >= 40) {
      return {
        color: "#eab308",
        label: "FAIR - Brightness needs adjustment"
      };
    }

    if (value >= 20) {
      return {
        color: "#f97316",
        label: "POOR - Brightness is unsuitable"
      };
    }

    return {
      color: "#ef4444",
      label: "DANGEROUS - Critical brightness mismatch"
    };
  }

  // ===================================================
  // HUNGER SYSTEM
  // ===================================================

  function getHungerRate() {
    const size = state.creatureSizeCm;

    if (size >= 1000) return 0.075 * (size / 1000);
    if (size >= 50) return 0.05;
    if (size >= 10) return 0.035;

    return 0.025;
  }

  // ===================================================
  // HEALTH SYSTEM
  // ===================================================

  function canRecoverHealth() {
    return (
      state.temperatureCompatibility >= 90 &&
      state.brightnessCompatibility >= 90 &&
      state.hunger < 50 &&
      state.cleanliness > 70 &&
      state.mood > 50 &&
      !state.hasDisease
    );
  }

  function getTemperatureHealthDamage(simSeconds) {
    const difference = Math.abs(
      state.temperature - state.idealTemperature
    );

    return (
      difference *
      TEMPERATURE_DAMAGE_PER_DEGREE *
      simSeconds
    );
  }

  function getBrightnessHealthDamage(simSeconds) {
    const difference = Math.abs(
      state.brightness - state.idealBrightness
    );

    return (
      difference *
      BRIGHTNESS_DAMAGE_PER_PERCENT *
      simSeconds
    );
  }

  function getHealthStatus() {
    if (state.health <= 20) return "CRITICAL";
    if (state.health <= 40) return "POOR";
    if (state.health <= 60) return "FAIR";

    if (state.health < 100 && canRecoverHealth()) {
      return "RECOVERING";
    }

    return "STABLE";
  }

  function updateHealthStatus() {
    state.healthStatus = getHealthStatus();
  }

  function updateHealthWarning(previousHealth) {
    if (previousHealth > 20 && state.health <= 20) {
      state.lastNotice =
        "CRITICAL WARNING: Your creature's health is dangerously low!";
    } else if (previousHealth > 40 && state.health <= 40) {
      state.lastNotice =
        "WARNING: Your creature's health is poor.";
    } else if (previousHealth > 60 && state.health <= 60) {
      state.lastNotice =
        "Your creature's health is decreasing.";
    } else if (previousHealth < 40 && state.health >= 40) {
      state.lastNotice =
        "Your creature's health is improving.";
    } else if (previousHealth < 80 && state.health >= 80) {
      state.lastNotice =
        "Your creature has recovered well!";
    }
  }

  // ===================================================
  // DISEASE SYSTEM
  // ===================================================

  function getDiseaseSeverity() {
    if (!state.hasDisease) return "NONE";

    if (state.health > 70) return "MILD";
    if (state.health > 40) return "MODERATE";
    if (state.health > 20) return "SEVERE";

    return "CRITICAL";
  }

  function updateDiseaseSeverity() {
    state.diseaseSeverity = getDiseaseSeverity();
    return state.diseaseSeverity;
  }

  function getDiseaseDamageRate() {
    const severity = updateDiseaseSeverity();

    return DISEASE_DAMAGE_RATES[severity] || 0;
  }

  function hasPoorConditions() {
    return (
      state.temperatureCompatibility < 40 ||
      state.brightnessCompatibility < 40 ||
      state.hunger > 90 ||
      state.cleanliness < 35
    );
  }

  function hasHealthyConditions() {
    return (
      state.temperatureCompatibility >= 90 &&
      state.brightnessCompatibility >= 90 &&
      state.hunger < 50 &&
      state.cleanliness > 70 &&
      state.mood > 50
    );
  }

  function calculateDiseaseChance() {
    const healthRisk = (100 - state.health) * 0.45;
    const environmentRisk = state.diseaseRisk * 0.20;

    const poorConditionBonus = hasPoorConditions()
      ? 10
      : 0;

    return clamp(
      1 + healthRisk + environmentRisk + poorConditionBonus,
      0,
      75
    );
  }

  function updateDiseaseRisk(simSeconds) {
    if (hasPoorConditions()) {
      state.diseaseRisk = clamp(
        state.diseaseRisk + simSeconds * 0.025
      );
    } else if (hasHealthyConditions()) {
      state.diseaseRisk = clamp(
        state.diseaseRisk - simSeconds * 0.015
      );
    } else {
      state.diseaseRisk = clamp(
        state.diseaseRisk - simSeconds * 0.003
      );
    }
  }

  function checkDailyDisease() {
    if (state.isDead || state.hasDisease) return;

    state.diseaseChance = calculateDiseaseChance();

    if (Math.random() * 100 < state.diseaseChance) {
      state.hasDisease = true;

      state.diseaseName = "Aquarium Disease";
      state.totalDiseaseCases++;
      state.diseaseRecoveryProgress = 0;

      updateDiseaseSeverity();

      state.paused = true;

      state.lastNotice =
        `Disease detected: ${state.diseaseName}. Your creature needs care!`;
    } else {
      state.lastNotice =
        `A new day begins. Disease risk: ${state.diseaseChance.toFixed(1)}%.`;
    }
  }

  // ===================================================
  // MEDICAL TREATMENT REWARDS
  // ===================================================

  function updateTreatmentRewards() {
    const earnedMilestone = Math.floor(
      state.day / TREATMENT_INTERVAL_DAYS
    );

    const claimedMilestone = Math.floor(
      state.lastTreatmentRewardDay / TREATMENT_INTERVAL_DAYS
    );

    const newRewards = earnedMilestone - claimedMilestone;

    if (newRewards > 0) {
      state.treatmentCharges += newRewards;

      state.lastTreatmentRewardDay =
        earnedMilestone * TREATMENT_INTERVAL_DAYS;

      state.lastNotice =
        `You received ${newRewards} medical treatment charge(s)!`;
    }
  }

  // ===================================================
  // DISEASE RECOVERY
  // ===================================================

  function updateDisease(simSeconds) {
    if (!state.hasDisease) return;

    const severity = updateDiseaseSeverity();

    if (hasHealthyConditions()) {
      state.diseaseRecoveryProgress += simSeconds;

      const recoveryDays = DISEASE_RECOVERY_DAYS[severity];
      const requiredSeconds = recoveryDays * DAY_LENGTH_SECONDS;

      if (state.diseaseRecoveryProgress >= requiredSeconds) {
        state.hasDisease = false;
        state.diseaseName = "";
        state.diseaseSeverity = "NONE";
        state.diseaseRecoveryProgress = 0;

        state.diseaseRisk = clamp(
          state.diseaseRisk - 25
        );

        state.lastNotice =
          "Your creature has recovered from Aquarium Disease!";
      }
    } else {
      state.diseaseRecoveryProgress = Math.max(
        0,
        state.diseaseRecoveryProgress - simSeconds * 0.5
      );
    }
  }

  // ===================================================
  // MEDICAL TREATMENT
  // ===================================================

  function useMedicalTreatment() {
    if (state.isDead) return false;

    if (!state.hasDisease) {
      state.lastNotice =
        "Your creature does not have a disease.";

      return false;
    }

    if (state.treatmentCharges <= 0) {
      state.lastNotice =
        "Not enough medical treatment charges!";

      return false;
    }

    state.treatmentCharges--;
    state.activityStats.medicalTreatmentCount++;
    state.totalMedicalTreatments++;

    if (Math.random() < 0.5) {
      state.hasDisease = false;
      state.diseaseName = "";
      state.diseaseSeverity = "NONE";
      state.diseaseRecoveryProgress = 0;

      const healthBeforeTreatment = state.health;

      state.health = clamp(
        state.health + 50,
        0,
        MAX_HEALTH
      );

      state.healthRecovered += (
        state.health - healthBeforeTreatment
      );

      state.lowestHealth = Math.min(
        state.lowestHealth,
        state.health
      );

      state.diseaseRisk = clamp(
        state.diseaseRisk - 25
      );

      state.lastNotice =
        "Medical treatment successful! Your creature recovered 50 Health.";
    } else {
      endLifecycle("Medical treatment failed.");
      return false;
    }

    updateHealthStatus();
    updateCreatureThought();

    return true;
  }

  // ===================================================
  // CLOCK & DAY/NIGHT
  // ===================================================

  function getPhase() {
    return (
      state.daySeconds % CYCLE_LENGTH_SECONDS
    ) < (CYCLE_LENGTH_SECONDS / 2)
      ? "DAYLIGHT"
      : "NIGHT";
  }

  function getClock() {
    const fraction =
      (state.daySeconds % DAY_LENGTH_SECONDS) /
      DAY_LENGTH_SECONDS;

    const minutes = Math.floor(fraction * 24 * 60);

    const h = String(
      Math.floor(minutes / 60)
    ).padStart(2, "0");

    const m = String(
      minutes % 60
    ).padStart(2, "0");

    return `${h}:${m}`;
  }

  // ===================================================
  // CREATURE THOUGHTS
  // ===================================================

  function updateCreatureThought() {
    if (state.isDead) {
      state.creatureThought = "My journey has ended.";
      return;
    }

    if (state.hasDisease) {
      state.creatureThought =
        "I don't feel well. I need care...";
    } else if (state.health < 30) {
      state.creatureThought =
        "I don't feel very well...";
    } else if (state.temperatureCompatibility < 20) {
      state.creatureThought =
        "The temperature feels uncomfortable...";
    } else if (state.brightnessCompatibility < 20) {
      state.creatureThought =
        "The brightness feels uncomfortable...";
    } else if (state.hunger > 80) {
      state.creatureThought =
        "I'm getting very hungry...";
    } else if (state.cleanliness < 30) {
      state.creatureThought =
        "The water doesn't feel clean...";
    } else if (state.mood < 20) {
      state.creatureThought =
        "I'm feeling stressed...";
    } else if (state.toyActive) {
      state.creatureThought =
        "This is fun! I like exploring!";
    } else if (state.mood >= 85) {
      state.creatureThought =
        "I'm feeling wonderful today!";
    } else {
      state.creatureThought =
        "I feel comfortable here!";
    }
  }

  // ===================================================
  // LIFECYCLE SYSTEM
  // ===================================================


  function endLifecycle(reason = "Health reached zero.") {
    if (state.isDead) return;

    state.health = 0;
    state.healthStatus = "CRITICAL";

    state.isDead = true;
    state.deathDay = state.day;
    state.deathReason = reason;

    // Determine the main cause of death
    const causes = {
      Temperature: state.healthLost.temperature,
      Brightness: state.healthLost.brightness,
      Hunger: state.healthLost.hunger,
      Cleanliness: state.healthLost.cleanliness,
      Mood: state.healthLost.mood,
      Disease: state.healthLost.disease,
      Overfeeding: state.healthLost.overfeeding
    };

    state.deathCause = Object.entries(causes)
      .sort((a, b) => b[1] - a[1])[0][0];

    // Preserve explicit medical treatment failure
    if (reason === "Medical treatment failed.") {
      state.deathCause = "Medical treatment failure";
    }

    state.paused = true;

    state.lastNotice =
      "Your creature's life cycle has ended.";

    updateCreatureThought();
  }


  // ===================================================
  // GROWTH SYSTEM
  // ===================================================

  function updateGrowth(simSeconds) {
    if (state.isDead || state.creatureSizeCm <= 0) return;

    const careScore = (
      state.temperatureCompatibility +
      state.brightnessCompatibility +
      (100 - state.hunger) +
      state.cleanliness +
      state.mood
    ) / 5;

    let growthMultiplier = 0;

    if (careScore >= 85) {
      growthMultiplier = 1;
    } else if (careScore >= 70) {
      growthMultiplier = 0.65;
    } else if (careScore >= 50) {
      growthMultiplier = 0.3;
    }

    const growthPerSecond =
      (state.initialCreatureSizeCm * 0.001) /
      DAY_LENGTH_SECONDS;

    state.creatureSizeCm +=
      growthPerSecond * simSeconds * growthMultiplier;

    state.growthRate = growthMultiplier;
  }

  // ===================================================
  // DAILY UPDATE
  // ===================================================

  function processNewDay() {
    state.feedsToday = 0;
    checkDailyDisease();
  }

  // ===================================================
  // MAIN SIMULATION
  // ===================================================

  function step(realSeconds) {
    if (state.paused || state.isDead) return;

    if (!Number.isFinite(realSeconds) || realSeconds <= 0) {
      return;
    }

    const simSeconds = realSeconds * state.speed;

    const previousDay = state.day;
    const previousHealth = state.health;

    // CLOCK
    state.daySeconds += simSeconds;

    state.day = Math.floor(
      state.daySeconds / DAY_LENGTH_SECONDS
    ) + 1;

    state.ageDays = state.day - 1;

    // TEMPERATURE
    updateIdealTemperature();

    state.temperature +=
      (state.targetTemperature - state.temperature) *
      Math.min(1, simSeconds * 0.025);

    updateTemperatureCompatibility();

    // BRIGHTNESS
    updateIdealBrightness();

    state.brightness +=
      (state.targetBrightness - state.brightness) *
      Math.min(1, simSeconds * 0.025);

    state.brightness = clamp(state.brightness);

    updateBrightnessCompatibility();

    // HUNGER & CLEANLINESS
    state.hunger = clamp(
      state.hunger + simSeconds * getHungerRate()
    );

    state.cleanliness = clamp(
      state.cleanliness - simSeconds * 0.012
    );

    // MOOD
    let moodChange = -simSeconds * 0.004;

    if (state.toyActive) {
      moodChange += simSeconds * 0.012;
    }

    if (state.temperatureCompatibility >= 90) {
      moodChange += simSeconds * 0.006;
    } else if (state.temperatureCompatibility < 40) {
      moodChange -= simSeconds * 0.012;
    }

    if (state.brightnessCompatibility >= 90) {
      moodChange += simSeconds * 0.004;
    } else if (state.brightnessCompatibility < 40) {
      moodChange -= simSeconds * 0.008;
    }

    if (state.hunger > 75) {
      moodChange -= simSeconds * 0.015;
    } else if (state.hunger < 40) {
      moodChange += simSeconds * 0.002;
    }

    if (state.cleanliness < 45) {
      moodChange -= simSeconds * 0.012;
    } else if (state.cleanliness > 80) {
      moodChange += simSeconds * 0.003;
    }
    if (!state.isDead) {
      state.survivalTime += simSeconds;
    }

    state.mood = clamp(
      state.mood + moodChange,
      0,
      MAX_MOOD
    );


    // HEALTH
    let healthChange = 0;

    const healthDamage = {
      temperature: getTemperatureHealthDamage(simSeconds),
      brightness: getBrightnessHealthDamage(simSeconds),
      hunger: 0,
      cleanliness: 0,
      mood: 0,
      disease: 0
    };

    // Temperature damage
    healthChange -= healthDamage.temperature;

    // Brightness damage
    healthChange -= healthDamage.brightness;

    // Hunger damage
    if (state.hunger > 80) {
      healthDamage.hunger =
        simSeconds * HUNGER_DAMAGE_RATE;

      healthChange -= healthDamage.hunger;
    }

    // Cleanliness damage
    if (state.cleanliness < 45) {
      healthDamage.cleanliness =
        simSeconds * CLEANLINESS_DAMAGE_RATE;

      healthChange -= healthDamage.cleanliness;
    }

    // Mood damage
    if (state.mood < 20) {
      healthDamage.mood =
        simSeconds * MOOD_DAMAGE_RATE;

      healthChange -= healthDamage.mood;
    }

    // Disease damage
    if (state.hasDisease) {
      healthDamage.disease =
        simSeconds * getDiseaseDamageRate();

      healthChange -= healthDamage.disease;
    }

    // Record health lost by cause
    for (const cause in healthDamage) {
      state.healthLost[cause] += healthDamage[cause];
    }

    // Health recovery
    let recovered = 0;

    if (canRecoverHealth()) {
      recovered = simSeconds * HEALTH_RECOVERY_RATE;

      healthChange += recovered;
    }

    // Apply health change
    const oldHealth = state.health;

    state.health = clamp(
      state.health + healthChange,
      0,
      MAX_HEALTH
    );

    // Record actual health recovered
    state.healthRecovered += Math.max(
      0,
      Math.min(
        recovered,
        MAX_HEALTH - oldHealth
      )
    );
    state.lowestHealth = Math.min(
      state.lowestHealth,
      state.health
    );

    // DISEASE RISK & RECOVERY
    updateDiseaseRisk(simSeconds);
    updateDisease(simSeconds);

    // HEALTH STATUS & WARNINGS
    updateHealthStatus();
    updateHealthWarning(previousHealth);

    // GROWTH
    updateGrowth(simSeconds);

    // PROCESS EVERY NEW DAY
    if (state.day > previousDay) {
      for (
        let day = previousDay + 1;
        day <= state.day;
        day++
      ) {
        state.day = day;

        state.feedsToday = 0;

        updateTreatmentRewards();
        checkDailyDisease();
      }
    }

    // LIFECYCLE
    if (state.health <= 0) {
      endLifecycle(
        state.hasDisease
          ? "Health reached zero due to illness."
          : "Health reached zero."
      );

      return;
    }

    updateCreatureThought();
  }

  // ===================================================
  // FEED
  // ===================================================

  function feed(amount) {
    if (state.isDead) return false;

    if (!Number.isFinite(amount) || amount <= 0) {
      state.lastNotice = "Invalid food amount.";
      return false;
    }

    if (state.feedsToday >= 3) {
      state.lastNotice =
        "You have used all 3 feeds for today!";

      return false;
    }

    const requiredFood = state.hunger * 75;

    if (amount <= requiredFood) {
      state.hunger = clamp(
        state.hunger - amount / 75
      );

      state.mood = clamp(
        state.mood + 8
      );

      state.lastNotice =
        "Your creature has been fed successfully.";

    } else {
      const excessFood = amount - requiredFood;

      state.hunger = 0;

      const cleanlinessLoss = Math.min(
        excessFood / 75,
        60
      );

      state.cleanliness = clamp(
        state.cleanliness - cleanlinessLoss
      );

      if (excessFood > 750) {
        const overfeedingDamage = Math.min(3, state.health);

        state.health = clamp(
          state.health - overfeedingDamage
        );

        state.healthLost.overfeeding += overfeedingDamage;

        state.lowestHealth = Math.min(
          state.lowestHealth,
          state.health
        );

        state.lastNotice =
          "Too much food! Health and cleanliness decreased.";
      } else {
        state.lastNotice =
          "Extra food left in the tank. Cleanliness decreased.";
      }
    }

    state.activityStats.feedCount++;

    state.feedsToday++;

    updateHealthStatus();

    if (state.health <= 0) {
      endLifecycle("Health reached zero.");
    }

    updateCreatureThought();

    return true;
  }

  // ===================================================
  // CLEAN TANK
  // ===================================================

  function cleanTank() {
    if (state.isDead) return false;

    if (state.lastCleanDay === state.day) {
      state.lastNotice =
        "You have already cleaned the tank today.";

      return false;
    }

    state.cleanliness = clamp(
      state.cleanliness + 10
    );

    state.mood = clamp(
      state.mood + 3
    );

    state.lastCleanDay = state.day;

    state.lastNotice =
      "The tank was cleaned. Water clarity improved.";
    state.activityStats.cleanCount++;
    updateHealthStatus();
    updateCreatureThought();

    return true;
  }

  // ===================================================
  // TOY
  // ===================================================

  function toggleToy() {
    if (state.isDead) return;

    state.toyActive = !state.toyActive;
    state.activityStats.toyInteractionCount++;

    state.lastNotice = state.toyActive
      ? "Enrichment toy added."
      : "The enrichment toy was put away.";

    updateCreatureThought();
  }

  // ===================================================
  // TEMPERATURE CONTROL
  // ===================================================

  function adjustTemperature(delta) {
    if (state.isDead) return;

    if (!Number.isFinite(Number(delta))) return;

    state.targetTemperature = clamp(
      state.targetTemperature + Number(delta),
      -2,
      35
    );
    state.activityStats.temperatureAdjustCount++;

    state.lastNotice =
      `Target temperature set to ${state.targetTemperature.toFixed(1)}°C.`;

    updateTemperatureCompatibility();
    updateCreatureThought();
  }

  // ===================================================
  // BRIGHTNESS CONTROL
  // ===================================================

  function adjustBrightness(delta) {
    if (state.isDead) return;

    if (!Number.isFinite(Number(delta))) return;

    state.targetBrightness = clamp(
      state.targetBrightness + Number(delta)
    );

    state.activityStats.brightnessAdjustCount++;

    state.lastNotice =
      `Target brightness set to ${state.targetBrightness.toFixed(0)}%.`;

    updateBrightnessCompatibility();
    updateCreatureThought();
  }

  // ===================================================
  // PAUSE & SPEED
  // ===================================================

  function togglePause() {
    if (state.isDead) return;

    state.paused = !state.paused;
  }

  function setSpeed(speed) {
    state.speed = [1, 2, 4].includes(Number(speed))
      ? Number(speed)
      : 1;
  }

  // ===================================================
  // RESET
  // ===================================================

  function reset() {
    const previousDepth = state.depth;
    const previousWaterType = state.waterType;
    const previousSize = state.creatureSizeCm;

    state = initialState();

    state.depth = previousDepth;
    state.waterType = previousWaterType;

    state.creatureSizeCm = previousSize;
    state.initialCreatureSizeCm = previousSize;

    updateIdealTemperature();
    updateIdealBrightness();

    updateHealthStatus();
    updateCreatureThought();
  }

  // ===================================================
  // SAVE & LOAD
  // ===================================================

  function save() {
    if (!SAVE_KEY) return false;

    state.lastSavedAt = Date.now();

    localStorage.setItem(
      SAVE_KEY,
      JSON.stringify(state)
    );

    state.lastNotice =
      "Game saved in this browser.";

    return true;
  }

  function load() {
    try {
      state = initialState();

      if (!SAVE_KEY) return false;

      const raw = localStorage.getItem(SAVE_KEY);

      if (!raw) return false;

      const loaded = JSON.parse(raw);
      const now = Date.now();

      const lastSavedAt =
        Number(loaded.lastSavedAt) || now;

      const offlineSeconds = Math.max(
        0,
        (now - lastSavedAt) / 1000
      );

      state = {
        ...initialState(),
        ...loaded
      };

      // Migrate old saves

      // Migrate Death Report statistics
      state.healthLost = {
        ...initialState().healthLost,
        ...(loaded.healthLost || {})
      };

      state.healthRecovered =
        Number(loaded.healthRecovered) || 0;

      state.lowestHealth =
        Number.isFinite(loaded.lowestHealth)
          ? loaded.lowestHealth
          : state.health;

      state.activityStats = {
        ...initialState().activityStats,
        ...(loaded.activityStats || {})
      };

      state.totalDiseaseCases =
        Number(loaded.totalDiseaseCases) || 0;

      state.totalMedicalTreatments =
        Number(loaded.totalMedicalTreatments) || 0;

      state.deathCause =
        loaded.deathCause || "Unknown";

      state.survivalTime =
        Number(loaded.survivalTime) || 0;

      if (!Number.isFinite(loaded.brightness)) {
        state.brightness = 100;
      }

      if (!Number.isFinite(loaded.targetBrightness)) {
        state.targetBrightness = state.brightness;
      }

      if (!Number.isFinite(loaded.idealBrightness)) {
        state.idealBrightness = 100;
      }

      if (!Number.isFinite(loaded.brightnessCompatibility)) {
        state.brightnessCompatibility = 100;
      }

      if (!Number.isFinite(loaded.treatmentCharges)) {
        state.treatmentCharges =
          INITIAL_TREATMENT_CHARGES +
          Math.floor(state.day / TREATMENT_INTERVAL_DAYS);
      }

      if (!Number.isFinite(loaded.lastTreatmentRewardDay)) {
        state.lastTreatmentRewardDay =
          Math.floor(state.day / TREATMENT_INTERVAL_DAYS) *
          TREATMENT_INTERVAL_DAYS;
      }

      updateIdealTemperature();
      updateIdealBrightness();

      updateHealthStatus();
      updateDiseaseSeverity();

      state.lastNotice = state.isDead
        ? "Creature lifecycle has ended."
        : "Saved game loaded.";

      return true;

    } catch (error) {
      console.warn("Could not load save:", error);
      return false;
    }
  }

  // ===================================================
  // MOOD LABEL & ICON
  // ===================================================

  function getMoodLabel() {
    if (state.mood >= 85) return "Happy";
    if (state.mood >= 65) return "Content";
    if (state.mood >= 40) return "Neutral";
    if (state.mood >= 20) return "Bored";

    return "Stressed";
  }

  function getMoodIcon() {
    const label = getMoodLabel();

    return ({
      Happy: "☺",
      Content: "☺",
      Neutral: "◡",
      Bored: "◌",
      Stressed: "☹"
    })[label];
  }

  // ===================================================
  // PUBLIC STATE
  // ===================================================

  function getState() {
    return {
      ...state,

      phase: getPhase(),
      clock: getClock(),

      temperatureColor: getTemperatureColor(),

      moodLabel: getMoodLabel(),
      moodIcon: getMoodIcon(),

      healthStatus: getHealthStatus(),

      temperatureIndicator:
        getTemperatureIndicator(),

      brightnessIndicator:
        getBrightnessIndicator()
    };
  }

  // ===================================================
  // PUBLIC API
  // ===================================================

  return {
    step,

    feed,
    cleanTank,

    useMedicalTreatment,
    setSaveUser,

    toggleToy,

    adjustTemperature,
    adjustBrightness,

    togglePause,
    setSpeed,

    setCreatureSize,
    setEnvironment,

    reset,
    save,
    load,

    getState
  };

})();
