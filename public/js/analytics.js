/* =========================================
GALAXY ANALYTICS CENTRE
========================================= */

(() => {
"use strict";

const API = typeof GalaxyAdminAPI !== "undefined"
  ? GalaxyAdminAPI
  : null;

const elements = {
range: document.getElementById("analyticsRange"),
message: document.getElementById("analyticsMessage"),

totalUsers: document.getElementById("analyticsTotalUsers"),
activeUsers: document.getElementById("analyticsActiveUsers"),
totalVideos: document.getElementById("analyticsTotalVideos"),

userChart: document.getElementById("userGrowthChart"),
videoChart: document.getElementById("videoGrowthChart"),

apiStatus: document.getElementById("apiStatus"),
databaseStatus: document.getElementById("databaseStatus"),
lastUpdated: document.getElementById("analyticsLastUpdated")

};

if (!API || !elements.range) {
console.error("Galaxy Analytics: required API or HTML elements missing.");
return;
}

let currentData = null;
let resizeTimer = null;
let requestNumber = 0;

const numberFormat = new Intl.NumberFormat();

function setText(element, value) {
if (element) element.textContent = value;
}

function showMessage(message, isError = false) {
setText(elements.message, message);

if (elements.message) {
  elements.message.style.color = isError ? "#ff9292" : "#b9afd5";
}

}

function setConnectionStatus(api, database) {
setText(elements.apiStatus, api);
setText(elements.databaseStatus, database);
}

function formatNumber(value) {
const number = Number(value);

return Number.isFinite(number)
  ? numberFormat.format(number)
  : "—";

}

function getChartPoints(rows, days) {
const points = new Map();

if (Array.isArray(rows)) {
  rows.forEach(row => {
    const date = new Date(row.date);

    if (Number.isNaN(date.getTime())) return;

    const key = [
  date.getFullYear(),
  String(date.getMonth() + 1).padStart(2, "0"),
  String(date.getDate()).padStart(2, "0")
].join("-");
    const value = Number(row.total);

    points.set(key, Number.isFinite(value) ? value : 0);
  });
}

const result = [];
const today = new Date();

for (let i = days - 1; i >= 0; i--) {
  const date = new Date(
    today.getFullYear(),
    today.getMonth(),
    today.getDate() - i
  );

  const key = [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0")
  ].join("-");

  result.push({
    date,
    value: points.get(key) || 0
  });
}

return result;

}

function drawChart(canvas, points, label) {
if (!canvas) return;

const context = canvas.getContext("2d");

if (!context) return;

const width = Math.max(canvas.clientWidth, 280);
const height = 240;
const ratio = Math.min(window.devicePixelRatio || 1, 2);

canvas.width = width * ratio;
canvas.height = height * ratio;

context.setTransform(ratio, 0, 0, ratio, 0, 0);
context.clearRect(0, 0, width, height);

const padding = {
  top: 15,
  right: 15,
  bottom: 35,
  left: 42
};

const chartWidth = width - padding.left - padding.right;
const chartHeight = height - padding.top - padding.bottom;

const maximum = Math.max(
  1,
  ...points.map(point => point.value)
);

const scaleMaximum = Math.ceil(maximum * 1.15) || 1;

context.font = "11px sans-serif";
context.textAlign = "right";
context.textBaseline = "middle";

// Horizontal grid and labels.

for (let i = 0; i <= 4; i++) {
  const value = scaleMaximum * (i / 4);
  const y = padding.top + chartHeight - chartHeight * (i / 4);

  context.beginPath();
  context.strokeStyle = "rgba(255,255,255,0.09)";
  context.lineWidth = 1;
  context.moveTo(padding.left, y);
  context.lineTo(width - padding.right, y);
  context.stroke();

  context.fillStyle = "#aaa4c3";
  context.fillText(
    numberFormat.format(Math.round(value)),
    padding.left - 8,
    y
  );
}

const coordinates = points.map((point, index) => {
  const x = padding.left +
    (points.length <= 1
      ? 0
      : (index / (points.length - 1)) * chartWidth);

  const y = padding.top + chartHeight -
    (point.value / scaleMaximum) * chartHeight;

  return { x, y };
});

// Filled chart area.

if (coordinates.length > 0) {
  const gradient = context.createLinearGradient(
    0,
    padding.top,
    0,
    height - padding.bottom
  );

  gradient.addColorStop(0, "rgba(166, 119, 255, 0.30)");
  gradient.addColorStop(1, "rgba(166, 119, 255, 0.01)");

  context.beginPath();
  context.moveTo(coordinates[0].x, height - padding.bottom);

  coordinates.forEach(point => {
    context.lineTo(point.x, point.y);
  });

  context.lineTo(
    coordinates[coordinates.length - 1].x,
    height - padding.bottom
  );

  context.closePath();
  context.fillStyle = gradient;
  context.fill();
}

// Chart line.

if (coordinates.length > 0) {
  context.beginPath();

  coordinates.forEach((point, index) => {
    if (index === 0) {
      context.moveTo(point.x, point.y);
    } else {
      context.lineTo(point.x, point.y);
    }
  });

  context.strokeStyle = "#b58aff";
  context.lineWidth = 2.5;
  context.lineJoin = "round";
  context.lineCap = "round";
  context.stroke();
}

// Data points.

coordinates.forEach(point => {
  context.beginPath();
  context.arc(point.x, point.y, 3, 0, Math.PI * 2);
  context.fillStyle = "#e3d4ff";
  context.fill();
});

// Date labels.

const labelIndexes = [
  0,
  Math.floor((points.length - 1) / 2),
  points.length - 1
];

context.fillStyle = "#aaa4c3";
context.textAlign = "center";
context.textBaseline = "top";

[...new Set(labelIndexes)].forEach(index => {
  if (!points[index]) return;

  const point = coordinates[index];

  context.fillText(
    points[index].date.toLocaleDateString(undefined, {
      month: "short",
      day: "numeric"
    }),
    point.x,
    height - padding.bottom + 12
  );
});

canvas.setAttribute(
  "aria-label",
  `${label} chart showing ${points.length} daily data points.`
);

}

function renderCharts(data, days) {
const userPoints = getChartPoints(data.userGrowth, days);
const videoPoints = getChartPoints(data.videoGrowth, days);

drawChart(
  elements.userChart,
  userPoints,
  "User growth"
);

drawChart(
  elements.videoChart,
  videoPoints,
  "Video growth"
);

}

async function loadAnalytics() {
const days = Number(elements.range.value);

if (![7, 30, 90].includes(days)) return;

const thisRequest = ++requestNumber;

showMessage("Loading Galaxy analytics...");
setConnectionStatus("Checking...", "Checking...");

try {
  const data = await API.request(
    `/api/admin/analytics?days=${days}`
  );

  if (thisRequest !== requestNumber) return;

  if (!data || data.success !== true || !data.summary) {
    throw new Error("The analytics API returned an unexpected response.");
  }

  currentData = data;

  setText(
    elements.totalUsers,
    formatNumber(data.summary.totalUsers)
  );

  setText(
    elements.activeUsers,
    formatNumber(data.summary.activeUsers)
  );

  setText(
    elements.totalVideos,
    formatNumber(data.summary.totalVideos)
  );

  renderCharts(data, days);

  setConnectionStatus("Connected", "Query successful");

  setText(
    elements.lastUpdated,
    new Date().toLocaleString()
  );

  showMessage(`Analytics successfully loaded for the last ${days} days.`);

} catch (error) {
  if (thisRequest !== requestNumber) return;

  console.error("Galaxy Analytics error:", error);

  setConnectionStatus(
    "Unavailable",
    "Not confirmed"
  );

  showMessage(
    error.message || "Unable to load analytics. Please try again.",
    true
  );
}

}

elements.range.addEventListener("change", loadAnalytics);

window.addEventListener("resize", () => {
clearTimeout(resizeTimer);

resizeTimer = setTimeout(() => {
  if (currentData) {
    renderCharts(currentData, Number(elements.range.value));
  }
}, 150);

});

window.addEventListener(
  "galaxy:admin-ready",
  loadAnalytics,
  { once: true }
);

})();