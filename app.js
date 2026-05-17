const days = ["MO", "TU", "WE", "TH", "FR", "SA", "SU"];
const stateCookieName = "one-week-hours-plan";
const stateCookieMaxAge = 60 * 60 * 24 * 365;

const colorPool = [
  "#f16f70",
  "#58b957",
  "#9f6eea",
  "#e5cf29",
  "#4aa8d8",
  "#f59f45",
  "#2fb9a2",
  "#f26a9a",
  "#88bd3f",
  "#4774d8",
  "#c26ce6",
  "#ef8f54"
];

let types = [
  { id: "comunity", name: "Comunity", color: "#f16f70" },
  { id: "work", name: "Work", color: "#58b957" },
  { id: "sleep", name: "Sleep", color: "#9f6eea" },
  { id: "personal", name: "Personal", color: "#e5cf29" }
];

let selectedTypeId = "comunity";
let startHour = 6;
let isPainting = false;
let isClearing = false;
let spacePressed = false;
let lastPaintKey = "";
let grid = makeDefaultGrid();

const weekBoard = document.querySelector("#weekBoard");
const typeList = document.querySelector("#typeList");
const addTypeButton = document.querySelector("#addTypeButton");
const cleanAllButton = document.querySelector("#cleanAllButton");
const saveButton = document.querySelector("#saveButton");
const loadButton = document.querySelector("#loadButton");
const loadFile = document.querySelector("#loadFile");
const startHourInput = document.querySelector("#startHour");
const startHourLabel = document.querySelector("#startHourLabel");

loadSavedPlan();
render();

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./service-worker.js");
  });
}

startHourInput.addEventListener("input", () => {
  startHour = Number(startHourInput.value) % 24;
  renderBoard();
  updateStartHourLabel();
  saveCurrentPlan();
});

addTypeButton.addEventListener("click", () => {
  const fallbackName = `Type ${types.length + 1}`;
  const name = window.prompt("Hour type name", fallbackName);

  if (name === null) {
    return;
  }

  const cleanName = name.trim() || fallbackName;
  const newType = {
    id: makeId(cleanName),
    name: cleanName,
    color: pickColor()
  };

  types = [...types, newType];
  selectedTypeId = newType.id;
  renderTypes();
  saveCurrentPlan();
});

cleanAllButton.addEventListener("click", cleanAllTiles);
saveButton.addEventListener("click", savePlan);
loadButton.addEventListener("click", () => loadFile.click());
loadFile.addEventListener("change", loadPlan);
weekBoard.addEventListener("pointermove", paintAtPointer);
weekBoard.addEventListener("mousemove", paintAtPointer);

window.addEventListener("pointerup", () => {
  isPainting = false;
  isClearing = false;
  lastPaintKey = "";
});

window.addEventListener("pointercancel", () => {
  isPainting = false;
  isClearing = false;
  lastPaintKey = "";
});

window.addEventListener("mouseup", () => {
  isPainting = false;
  isClearing = false;
  lastPaintKey = "";
});

window.addEventListener("keydown", (event) => {
  if (isSaveShortcut(event)) {
    event.preventDefault();
    savePlan();
    return;
  }

  if (isLoadShortcut(event)) {
    event.preventDefault();
    loadFile.click();
    return;
  }

  if (event.code === "Space" && !isTextInput(event.target)) {
    spacePressed = true;
    event.preventDefault();
    return;
  }

  if (isTypeShortcut(event)) {
    const typeIndex = Number(event.key) - 1;

    if (types[typeIndex]) {
      selectedTypeId = types[typeIndex].id;
      renderTypes();
      saveCurrentPlan();
      event.preventDefault();
    }
  }
});

window.addEventListener("keyup", (event) => {
  if (event.code === "Space") {
    spacePressed = false;
    event.preventDefault();
  }
});

window.addEventListener("blur", () => {
  isPainting = false;
  isClearing = false;
  spacePressed = false;
  lastPaintKey = "";
});

function render() {
  updateStartHourInput();
  updateStartHourLabel();
  renderBoard();
  renderTypes();
}

function renderBoard() {
  const fragment = document.createDocumentFragment();

  fragment.appendChild(makeSpacer());

  for (let col = 0; col < 24; col += 1) {
    const hour = displayHourForColumn(col);
    const label = document.createElement("div");
    label.className = "hour-label";
    label.textContent = formatHour(hour);
    fragment.appendChild(label);
  }

  days.forEach((day, dayIndex) => {
    const dayLabel = document.createElement("div");
    dayLabel.className = "day-label";
    dayLabel.textContent = day;
    fragment.appendChild(dayLabel);

    for (let col = 0; col < 24; col += 1) {
      const hour = displayHourForColumn(col);
      const type = getType(grid[dayIndex][hour]);
      const cell = document.createElement("button");
      cell.className = "hour-cell";
      cell.type = "button";
      cell.dataset.day = String(dayIndex);
      cell.dataset.hour = String(hour);
      cell.setAttribute("aria-label", `${day} ${formatHour(hour)}`);
      applyCellStyle(cell, type, dayIndex, hour);
      cell.addEventListener("pointerdown", startPaint);
      cell.addEventListener("pointerenter", continuePaint);
      cell.addEventListener("mousedown", startPaint);
      cell.addEventListener("mouseenter", continuePaint);
      fragment.appendChild(cell);
    }
  });

  weekBoard.replaceChildren(fragment);
}

function renderTypes() {
  const fragment = document.createDocumentFragment();

  types.forEach((type) => {
    const tile = document.createElement("div");
    tile.className = `type-tile${type.id === selectedTypeId ? " selected" : ""}`;
    tile.style.setProperty("--swatch", tint(type.color, 88));
    tile.style.setProperty("--swatch-stroke", shade(type.color, 0, 0.42));
    tile.style.setProperty("--swatch-fine-stroke", shade(type.color, -58, 0.38));

    const selectButton = document.createElement("button");
    selectButton.className = "type-select";
    selectButton.type = "button";
    selectButton.setAttribute("aria-label", `Select ${type.name}`);
    selectButton.addEventListener("click", () => {
      selectedTypeId = type.id;
      renderTypes();
      saveCurrentPlan();
    });
    selectButton.addEventListener("dblclick", () => {
      renameType(type.id);
    });

    const name = document.createElement("span");
    name.className = "type-name";
    name.textContent = `${type.name}:`;

    const swatch = document.createElement("span");
    swatch.className = "type-swatch";
    swatch.setAttribute("aria-hidden", "true");

    const deleteButton = document.createElement("button");
    deleteButton.className = "delete-type";
    deleteButton.type = "button";
    deleteButton.textContent = "x";
    deleteButton.disabled = types.length === 1;
    deleteButton.setAttribute("aria-label", `Delete ${type.name}`);
    deleteButton.addEventListener("click", (event) => {
      event.stopPropagation();
      deleteType(type.id);
    });

    selectButton.append(name, swatch);
    tile.append(selectButton, deleteButton);
    fragment.appendChild(tile);
  });

  typeList.replaceChildren(fragment);
}

function startPaint(event) {
  if (event.button !== 0) {
    return;
  }

  isPainting = true;
  isClearing = spacePressed;
  lastPaintKey = "";
  paintCell(event.currentTarget);
}

function continuePaint(event) {
  if (!isPainting) {
    return;
  }

  paintCell(event.currentTarget);
}

function paintAtPointer(event) {
  if (!isPainting) {
    return;
  }

  if (event.buttons === 0) {
    isPainting = false;
    isClearing = false;
    lastPaintKey = "";
    return;
  }

  const target = document.elementFromPoint(event.clientX, event.clientY);
  const cell = target ? target.closest(".hour-cell") : null;

  if (cell && weekBoard.contains(cell)) {
    paintCell(cell);
  }
}

function paintCell(cell) {
  const day = Number(cell.dataset.day);
  const hour = Number(cell.dataset.hour);
  const nextTypeId = isClearing ? null : selectedTypeId;
  const paintKey = `${day}-${hour}-${nextTypeId || "empty"}`;

  if (paintKey === lastPaintKey) {
    return;
  }

  lastPaintKey = paintKey;
  grid[day][hour] = nextTypeId;
  applyCellStyle(cell, getType(nextTypeId), day, hour);
  saveCurrentPlan();
}

function deleteType(typeId) {
  if (types.length === 1) {
    return;
  }

  types = types.filter((type) => type.id !== typeId);
  grid = grid.map((row) => row.map((value) => (value === typeId ? null : value)));

  if (selectedTypeId === typeId) {
    selectedTypeId = types[0].id;
  }

  render();
  saveCurrentPlan();
}

function renameType(typeId) {
  const currentType = getType(typeId);

  if (!currentType) {
    return;
  }

  const nextName = window.prompt("Hour type name", currentType.name);

  if (nextName === null) {
    return;
  }

  const cleanName = nextName.trim();

  if (!cleanName || cleanName === currentType.name) {
    return;
  }

  types = types.map((type) => (type.id === typeId ? { ...type, name: cleanName } : type));
  renderTypes();
  saveCurrentPlan();
}

function cleanAllTiles() {
  grid = makeDefaultGrid();
  isPainting = false;
  isClearing = false;
  lastPaintKey = "";
  renderBoard();
  saveCurrentPlan();
}

function savePlan() {
  const payload = makePlanPayload();
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = `week-hours-plan-${new Date().toISOString().slice(0, 10)}.week-hours.json`;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

async function loadPlan(event) {
  const [file] = event.target.files;

  if (!file) {
    return;
  }

  try {
    const data = JSON.parse(await file.text());
    const normalized = normalizePlan(data);
    types = normalized.types;
    selectedTypeId = normalized.selectedTypeId;
    startHour = normalized.startHour;
    grid = normalized.grid;
    render();
    saveCurrentPlan();
  } catch (error) {
    window.alert("This file does not look like a saved One Week Hours plan.");
  } finally {
    loadFile.value = "";
  }
}

function loadSavedPlan() {
  const savedPlan = readCookie(stateCookieName);

  if (!savedPlan) {
    return;
  }

  try {
    const normalized = normalizeSavedPlan(parseCookiePayload(savedPlan));
    types = normalized.types;
    selectedTypeId = normalized.selectedTypeId;
    startHour = normalized.startHour;
    grid = normalized.grid;
  } catch (error) {
    clearSavedPlan();
  }
}

function saveCurrentPlan() {
  try {
    const encoded = encodeCookiePayload(makeCookiePayload());
    document.cookie = `${stateCookieName}=${encoded}; max-age=${stateCookieMaxAge}; path=/; SameSite=Lax`;
  } catch (error) {
    console.warn("Could not save the current plan in cookies.", error);
  }
}

function clearSavedPlan() {
  document.cookie = `${stateCookieName}=; max-age=0; path=/; SameSite=Lax`;
}

function readCookie(name) {
  const prefix = `${name}=`;
  const match = document.cookie
    .split(";")
    .map((cookie) => cookie.trim())
    .find((cookie) => cookie.startsWith(prefix));

  return match ? match.slice(prefix.length) : "";
}

function makePlanPayload() {
  return {
    version: 1,
    savedAt: new Date().toISOString(),
    startHour,
    selectedTypeId,
    types,
    grid
  };
}

function makeCookiePayload() {
  const typeIndexes = new Map(types.map((type, index) => [type.id, index]));
  const selectedIndex = types.findIndex((type) => type.id === selectedTypeId);

  return {
    v: 1,
    a: new Date().toISOString(),
    h: startHour,
    s: selectedIndex >= 0 ? selectedIndex : 0,
    t: types.map((type) => [type.id, type.name, type.color]),
    g: grid.map((row) =>
      row.map((typeId) => (typeIndexes.has(typeId) ? typeIndexes.get(typeId) : null))
    )
  };
}

function normalizeSavedPlan(data) {
  if (data && Array.isArray(data.types) && Array.isArray(data.grid)) {
    return normalizePlan(data);
  }

  return normalizePlan(expandCookiePayload(data));
}

function expandCookiePayload(data) {
  if (!data || !Array.isArray(data.t) || !Array.isArray(data.g)) {
    throw new Error("Invalid saved plan");
  }

  const expandedTypes = data.t.map((type) => ({
    id: type[0],
    name: type[1],
    color: type[2]
  }));
  const selectedType = expandedTypes[Number.isInteger(data.s) ? data.s : 0];
  const expandedGrid = days.map((_, dayIndex) => {
    const row = Array.isArray(data.g[dayIndex]) ? data.g[dayIndex] : [];

    return Array.from({ length: 24 }, (_, hour) => {
      const typeIndex = row[hour];
      return Number.isInteger(typeIndex) && expandedTypes[typeIndex] ? expandedTypes[typeIndex].id : null;
    });
  });

  return {
    types: expandedTypes,
    selectedTypeId: selectedType ? selectedType.id : undefined,
    startHour: data.h,
    grid: expandedGrid
  };
}

function encodeCookiePayload(payload) {
  const bytes = new TextEncoder().encode(JSON.stringify(payload));
  const binary = Array.from(bytes, (byte) => String.fromCharCode(byte)).join("");
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function parseCookiePayload(value) {
  try {
    return decodeCookiePayload(value);
  } catch (error) {
    return JSON.parse(decodeURIComponent(value));
  }
}

function decodeCookiePayload(value) {
  const base64 = value.replace(/-/g, "+").replace(/_/g, "/");
  const paddedBase64 = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), "=");
  const binary = atob(paddedBase64);
  const bytes = Uint8Array.from(binary, (character) => character.charCodeAt(0));
  return JSON.parse(new TextDecoder().decode(bytes));
}

function normalizePlan(data) {
  if (!data || !Array.isArray(data.types) || !Array.isArray(data.grid)) {
    throw new Error("Invalid plan");
  }

  const loadedTypes = data.types
    .filter((type) => type && typeof type.id === "string" && typeof type.name === "string" && isHexColor(type.color))
    .map((type) => ({
      id: type.id,
      name: type.name.trim() || "Untitled",
      color: type.color
    }));

  if (!loadedTypes.length) {
    throw new Error("No types");
  }

  const knownIds = new Set(loadedTypes.map((type) => type.id));
  const loadedGrid = days.map((_, dayIndex) => {
    const row = Array.isArray(data.grid[dayIndex]) ? data.grid[dayIndex] : [];
    return Array.from({ length: 24 }, (_, hour) => (knownIds.has(row[hour]) ? row[hour] : null));
  });

  const loadedStartHour = Number.isFinite(Number(data.startHour)) ? Number(data.startHour) : 6;
  const loadedSelectedTypeId = knownIds.has(data.selectedTypeId) ? data.selectedTypeId : loadedTypes[0].id;

  return {
    types: loadedTypes,
    selectedTypeId: loadedSelectedTypeId,
    startHour: ((Math.round(loadedStartHour) % 24) + 24) % 24,
    grid: loadedGrid
  };
}

function makeDefaultGrid() {
  return days.map(() => Array.from({ length: 24 }, () => null));
}

function displayHourForColumn(col) {
  return (startHour + col) % 24;
}

function updateStartHourInput() {
  startHourInput.value = String(startHour);
}

function updateStartHourLabel() {
  startHourLabel.value = formatHour(startHour);
  startHourInput.setAttribute("aria-valuetext", formatHour(startHour));
}

function formatHour(hour) {
  const normalized = ((hour % 24) + 24) % 24;
  const suffix = normalized < 12 ? "a" : "p";
  const twelveHour = normalized % 12 || 12;
  return `${String(twelveHour).padStart(2, "0")}${suffix}`;
}

function getType(typeId) {
  return types.find((type) => type.id === typeId) || null;
}

function applyCellStyle(cell, type, day, hour) {
  const color = type ? type.color : "#e8e6df";
  cell.style.setProperty("--fill", tint(color, type ? 88 : 42));
  cell.style.setProperty("--stroke", shade(color, type ? 0 : -24, type ? 0.42 : 0.34));
  cell.style.setProperty("--fine-stroke", shade(color, -56, 0.36));
  cell.style.setProperty("--tilt", `${(((day + 1) * (hour + 3)) % 5 - 2) * 0.34}deg`);
}

function makeSpacer() {
  const spacer = document.createElement("div");
  spacer.setAttribute("aria-hidden", "true");
  return spacer;
}

function isTextInput(target) {
  return target instanceof HTMLInputElement && target.type !== "range";
}

function isTypeShortcut(event) {
  return (
    /^[1-9]$/.test(event.key) &&
    !event.altKey &&
    !event.ctrlKey &&
    !event.metaKey &&
    !isTextInput(event.target)
  );
}

function isSaveShortcut(event) {
  return event.key.toLowerCase() === "s" && (event.metaKey || event.ctrlKey) && !event.altKey;
}

function isLoadShortcut(event) {
  return event.key.toLowerCase() === "k" && (event.metaKey || event.ctrlKey) && !event.altKey;
}

function deleteSpaces(value) {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");
}

function makeId(name) {
  const slug = deleteSpaces(name) || "type";
  return `${slug}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

function pickColor() {
  const used = new Set(types.map((type) => type.color.toLowerCase()));
  const available = colorPool.filter((color) => !used.has(color.toLowerCase()));

  if (available.length) {
    return available[Math.floor(Math.random() * available.length)];
  }

  const hue = Math.floor(Math.random() * 360);
  return hslToHex(hue, 70, 62);
}

function isHexColor(value) {
  return typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value);
}

function shade(hex, amount, alpha = 1) {
  const parsed = hex.replace("#", "");
  const r = clamp(parseInt(parsed.slice(0, 2), 16) + amount, 0, 255);
  const g = clamp(parseInt(parsed.slice(2, 4), 16) + amount, 0, 255);
  const b = clamp(parseInt(parsed.slice(4, 6), 16) + amount, 0, 255);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function tint(hex, amount) {
  const parsed = hex.replace("#", "");
  const r = mixWithWhite(parseInt(parsed.slice(0, 2), 16), amount);
  const g = mixWithWhite(parseInt(parsed.slice(2, 4), 16), amount);
  const b = mixWithWhite(parseInt(parsed.slice(4, 6), 16), amount);
  return `rgb(${r}, ${g}, ${b})`;
}

function mixWithWhite(channel, amount) {
  return Math.round(channel + (255 - channel) * (amount / 100));
}

function hslToHex(h, s, l) {
  const saturation = s / 100;
  const lightness = l / 100;
  const chroma = (1 - Math.abs(2 * lightness - 1)) * saturation;
  const x = chroma * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = lightness - chroma / 2;
  let r = 0;
  let g = 0;
  let b = 0;

  if (h < 60) {
    r = chroma;
    g = x;
  } else if (h < 120) {
    r = x;
    g = chroma;
  } else if (h < 180) {
    g = chroma;
    b = x;
  } else if (h < 240) {
    g = x;
    b = chroma;
  } else if (h < 300) {
    r = x;
    b = chroma;
  } else {
    r = chroma;
    b = x;
  }

  const toHex = (value) => Math.round((value + m) * 255).toString(16).padStart(2, "0");
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

function clamp(value, min, max) {
  return Math.min(Math.max(value, min), max);
}
