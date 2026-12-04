/* The Abyss - small simulation engine prototype.
   Game values are illustrative mechanics, not real animal-care advice. */

window.AbyssGame = (() => {
  const DAY_LENGTH_SECONDS = 180; // 3 real minutes = 1 simulated day
  const CYCLE_LENGTH_SECONDS = 90; // half day / half night
  const SAVE_KEY = "theAbyssAquariumSave_v1";

  const initialState = () => ({
    day: 1,
    daySeconds: 0, // elapsed simulation seconds; clock display begins at 08:00
    temperature: 24,
    targetTemperature: 24,
    health: 100,
    mood: 72,
    hunger: 20,
    creatureSizeCm: 0,
    feedsToday: 0,
    cleanliness: 100,
    lastCleanDay: 0,
    toyActive: false,
    lightOn: true,
    paused: false,
    speed: 1,
    ageDays: 0,
    lastNotice: "Everything looks calm.",
    diseaseRisk: 0
  });

  let state = initialState();

  function clamp(value, min = 0, max = 100) {
    return Math.min(max, Math.max(min, value));
  }

  function setCreatureSize(sizeCm) {
    const size = Number(sizeCm);

    state.creatureSizeCm =
      Number.isFinite(size) && size > 0 ? size : 0;
  }

  function getHungerRate() {
    const size = state.creatureSizeCm;

    if (size >= 1000) {
      return 0.075 * (size / 1000);
    }

    if (size >= 50) return 0.05;
    if (size >= 10) return 0.035;

    return 0.025;
  }

  function getPhase() {
    return (state.daySeconds % CYCLE_LENGTH_SECONDS) < (CYCLE_LENGTH_SECONDS / 2)
      ? "DAYLIGHT" : "NIGHT";
  }

  function getClock() {
    const fraction = (state.daySeconds % DAY_LENGTH_SECONDS) / DAY_LENGTH_SECONDS;
    const minutes = Math.floor(fraction * 24 * 60);
    const h = String(Math.floor(minutes / 60)).padStart(2, "0");
    const m = String(minutes % 60).padStart(2, "0");
    return `${h}:${m}`;
  }

  function step(realSeconds) {
    if (state.paused) return;

    const simSeconds = realSeconds * state.speed;
    const previousDay = state.day;

    state.daySeconds += simSeconds;
    state.day = Math.floor(state.daySeconds / DAY_LENGTH_SECONDS) + 1;
    state.ageDays = state.day - 1;

    const phase = getPhase();
    const ambientDelta = phase === "DAYLIGHT" ? 0.15 : -0.15;
    const target = state.targetTemperature + ambientDelta;

    // Temperature approaches its target gradually.
    state.temperature += (target - state.temperature) * Math.min(1, simSeconds * 0.025);

    // Slow simulated needs progression.
    state.hunger = clamp(
      state.hunger + simSeconds * getHungerRate()
    );
    state.cleanliness = clamp(state.cleanliness - simSeconds * 0.012);

    // Mood responds to toy, food and cleanliness; gently drifts.
    let moodChange = -simSeconds * 0.006;
    if (state.toyActive) moodChange += simSeconds * 0.012;
    if (state.cleanliness < 45) moodChange -= simSeconds * 0.012;
    if (state.hunger > 75) moodChange -= simSeconds * 0.015;
    state.mood = clamp(state.mood + moodChange);

    // Health is a simplified game mechanic.
    let healthChange = 0;

    // Starving: lose 2% health every 2 real seconds at 1x speed.
    if (state.hunger > 80) {
      healthChange -= realSeconds * (2 / 3);
    }

    // Dirtier water causes faster health loss.
    const dirtiness = (100 - state.cleanliness) / 100;
    healthChange -= simSeconds * dirtiness * 0.04;
    if (state.mood < 20) healthChange -= simSeconds * 0.006;
    if (Math.abs(state.temperature - 24) > 4) healthChange -= simSeconds * 0.012;

    if (state.hunger < 65 && state.cleanliness > 65 && state.mood > 45) {
      healthChange += simSeconds * 0.002;
    }

    state.health = clamp(state.health + healthChange);

    // Risk accumulates under poor conditions; illness system comes in a later phase.
    if (state.cleanliness < 35 || state.hunger > 90 || Math.abs(state.temperature - 24) > 5) {
      state.diseaseRisk = clamp(state.diseaseRisk + simSeconds * 0.008);
    } else {
      state.diseaseRisk = clamp(state.diseaseRisk - simSeconds * 0.003);
    }

    if (state.day > previousDay) {
      state.feedsToday = 0;
      state.lastNotice = `A new simulated day begins. Day ${state.day}.`;
    }
  }


  function feed(amount) {
    if (!Number.isFinite(amount) || amount <= 0) {
      state.lastNotice = "Invalid food amount.";
      return false;
    }

    // Maximum 3 feeds per simulated day
    if (state.feedsToday >= 3) {
      state.lastNotice = "You have used all 3 feeds for today!";
      return false;
    }

    // 100% Hunger = 7500 FU
    const requiredFood = state.hunger * 75;

    if (amount <= requiredFood) {
      const hungerReduction = amount / 75;

      state.hunger = clamp(state.hunger - hungerReduction);
      state.mood = clamp(state.mood + 8);
      state.lastNotice = "Your creature has been fed successfully!";

    } else {
      // Excess food dirties the tank
      const excessFood = amount - requiredFood;

      state.hunger = 0;

      const cleanlinessLoss = Math.min(excessFood / 75, 60);
      state.cleanliness = clamp(state.cleanliness - cleanlinessLoss);

      if (excessFood > 750) {
        state.health = clamp(state.health - 3);
        state.lastNotice = "Too much food! Water cleanliness and health decreased.";
      } else {
        state.lastNotice = "Extra food left in the tank. Water cleanliness decreased.";
      }
    }

    // Every valid feeding action consumes one feed
    state.feedsToday++;

    return true;
  }


  function cleanTank() {
    if (state.lastCleanDay === state.day) {
      state.lastNotice = "You have already cleaned the tank today. Come back tomorrow!";
      return false;
    }

    state.cleanliness = clamp(state.cleanliness + 10);
    state.lastCleanDay = state.day;
    state.lastNotice = "The tank was cleaned. Water clarity improved.";

    return true;
  }

  function toggleToy() {
    state.toyActive = !state.toyActive;
    state.lastNotice = state.toyActive
      ? "Enrichment toy added. Your creature can explore it."
      : "The enrichment toy was put away.";
  }

  function toggleLight() {
    state.lightOn = !state.lightOn;
    state.lastNotice = state.lightOn ? "Aquarium light switched on." : "Aquarium light switched off.";
  }

  function adjustTemperature(delta) {
    state.targetTemperature = clamp(state.targetTemperature + delta, 10, 35);
    state.lastNotice = `Target temperature set to ${state.targetTemperature.toFixed(1)}°C.`;
  }

  function togglePause() {
    state.paused = !state.paused;
  }

  function setSpeed(speed) {
    state.speed = [1, 2, 4].includes(Number(speed)) ? Number(speed) : 1;
  }

  function reset() {
    state = initialState();
  }

  function save() {
    localStorage.setItem(SAVE_KEY, JSON.stringify(state));
    state.lastNotice = "Game saved in this browser.";
  }

  function load() {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return false;
      const loaded = JSON.parse(raw);
      state = { ...initialState(), ...loaded };
      state.lastNotice = "Saved game loaded.";
      return true;
    } catch (error) {
      console.warn("Could not load save:", error);
      return false;
    }
  }

  function getMoodLabel() {
    if (state.mood >= 85) return "Happy";
    if (state.mood >= 65) return "Content";
    if (state.mood >= 40) return "Neutral";
    if (state.mood >= 20) return "Bored";
    return "Stressed";
  }

  function getMoodIcon() {
    const label = getMoodLabel();
    return ({ Happy: "☺", Content: "☺", Neutral: "◡", Bored: "◌", Stressed: "☹" })[label];
  }

  function getState() {
    return { ...state, phase: getPhase(), clock: getClock(), moodLabel: getMoodLabel(), moodIcon: getMoodIcon() };
  }

  return {
    step, feed, cleanTank, toggleToy, toggleLight, adjustTemperature,
    togglePause, setSpeed, setCreatureSize, reset, save, load, getState
  };
})();
