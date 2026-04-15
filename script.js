const NS = "http://www.w3.org/2000/svg";

const islmSvg = document.getElementById("islmSvg");
const stateSvg = document.getElementById("stateSvg");
const phillipsSvg = document.getElementById("phillipsSvg");

const speedSlider = document.getElementById("speedSlider");
const speedValue = document.getElementById("speedValue");

const shockLabel = document.getElementById("shockLabel");
const valueLabel = document.getElementById("valueLabel");

const randomShockBtn = document.getElementById("randomShockBtn");
const autoRunBtn = document.getElementById("autoRunBtn");
const stopBtn = document.getElementById("stopBtn");
const clearDotsBtn = document.getElementById("clearDotsBtn");
const estimateBtn = document.getElementById("estimateBtn");
const shockButtons = [...document.querySelectorAll(".shock-btn")];

speedValue.textContent = Number(speedSlider.value).toFixed(2);
speedSlider.addEventListener("input", () => {
  speedValue.textContent = Number(speedSlider.value).toFixed(2);
});

const COLORS = {
  demandNeg: getCSS("--demand-neg"),
  demandPos: getCSS("--demand-pos"),
  estimate: getCSS("--estimate"),
  axis: getCSS("--axis"),
  ink: getCSS("--ink")
};

function getCSS(name) {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
}

const left = {
  x0: 82,
  x1: 690,
  y0: 410,
  y1: 42,
  xmin: -2.4,
  xmax: 2.4,
  ymin: -2.0,
  ymax: 2.2
};

const right = {
  x0: 76,
  x1: 500,
  y0: 410,
  y1: 44,
  xmin: -2.3,
  xmax: 2.3,
  ymin: -2.0,
  ymax: 2.2
};

const mini = {
  x0: 120,
  x1: 650,
  yY: 54,
  yU: 84,
  xmin: -2.3,
  xmax: 2.3
};

// These four numbers control how "realistic" the cloud looks.
const DOT_SETTINGS = {
  uSlope: -0.72,
  piSlope: 0.42,
  uNoise: 0.18,
  piNoise: 0.32
};

let busy = false;
let autoRun = false;
let autoTimer = null;
let runId = 0;

let historyDots = [];
let showEstimate = false;
let currentFit = null;

const ui = {};

const currentDisplay = {
  phase: "baseline",
  color: COLORS.ink,
  isShift: 0,
  lmShift: 0,
  uShock: 0,
  piInflation: 0,
  priceText: "",
  label: "Baseline"
};

setupSVGs();
renderAll();

shockButtons.forEach(btn => {
  btn.addEventListener("click", () => runShock(btn.dataset.shock));
});

randomShockBtn.addEventListener("click", () => {
  runShock(Math.random() < 0.5 ? "demandNeg" : "demandPos");
});

autoRunBtn.addEventListener("click", () => {
  autoRun = true;
  if (!busy) {
    runShock(Math.random() < 0.5 ? "demandNeg" : "demandPos");
  }
  updateButtons();
});

stopBtn.addEventListener("click", () => {
  autoRun = false;
  if (autoTimer) {
    clearTimeout(autoTimer);
    autoTimer = null;
  }
  updateButtons();
});

clearDotsBtn.addEventListener("click", () => {
  historyDots = [];
  showEstimate = false;
  currentFit = null;
  updatePhillipsHistory();
  updateStatus("Dots cleared.", "Baseline: Y = Ȳ, u = ū, π = π₀");
});

estimateBtn.addEventListener("click", () => {
  if (historyDots.length < 2) {
    updateStatus("Need at least two dots.", "Run more shocks before estimating the Phillips curve.");
    return;
  }

  currentFit = fitLinearRegression(historyDots);
  showEstimate = true;
  updatePhillipsHistory();

  if (!currentFit) {
    updateStatus("Could not estimate line.", "The data do not vary enough in unemployment.");
    return;
  }

  updateStatus(
    "Estimated Phillips curve.",
    `Estimated line: π = ${formatCoeff(currentFit.intercept)} ${currentFit.slope >= 0 ? "+" : "-"} ${Math.abs(currentFit.slope).toFixed(2)}u`
  );
});

function setupSVGs() {
  setupLeftPanel();
  setupStatePanel();
  setupPhillipsPanel();
  updateButtons();
}

function setupLeftPanel() {
  clearSVG(islmSvg);
  addArrowDefs(islmSvg, "islm");

  ui.leftBaseGroup = svg("g");
  ui.leftShockGroup = svg("g");
  ui.leftPointGroup = svg("g");

  islmSvg.append(ui.leftBaseGroup, ui.leftShockGroup, ui.leftPointGroup);

  islmSvg.append(
    svg("line", {
      x1: left.x0, y1: left.y0, x2: left.x1, y2: left.y0,
      stroke: COLORS.axis, "stroke-width": 4, "marker-end": "url(#islm-arrow)"
    }),
    svg("line", {
      x1: left.x0, y1: left.y0, x2: left.x0, y2: left.y1,
      stroke: COLORS.axis, "stroke-width": 4, "marker-end": "url(#islm-arrow)"
    })
  );

  const baseEq = solveIntersection(0, 0);
  const baseEqPx = mapLeft(baseEq.x, baseEq.y);
  const baseFeX = mapLeftX(0);

  ui.leftBaseGroup.append(
    svg("line", {
      x1: left.x0 + 2,
      y1: baseEqPx.y,
      x2: baseFeX,
      y2: baseEqPx.y,
      stroke: "#9aa2b1",
      "stroke-width": 2,
      "stroke-dasharray": "7 7"
    })
  );

  ui.baseISPath = svg("path", {
    d: makeCurvePath("IS", 0),
    fill: "none",
    stroke: COLORS.axis,
    "stroke-width": 7,
    "stroke-linecap": "round"
  });

  ui.baseLMPath = svg("path", {
    d: makeCurvePath("LM", 0),
    fill: "none",
    stroke: COLORS.axis,
    "stroke-width": 7,
    "stroke-linecap": "round"
  });

  ui.baseFELine = svg("line", {
    x1: baseFeX,
    y1: left.y1 + 6,
    x2: baseFeX,
    y2: left.y0,
    stroke: COLORS.axis,
    "stroke-width": 8
  });

  ui.leftBaseGroup.append(ui.baseISPath, ui.baseLMPath, ui.baseFELine);

  ui.shockISPath = svg("path", {
    fill: "none",
    stroke: "transparent",
    "stroke-width": 7,
    "stroke-linecap": "round",
    opacity: 0
  });

  ui.shockLMPath = svg("path", {
    fill: "none",
    stroke: "transparent",
    "stroke-width": 7,
    "stroke-linecap": "round",
    opacity: 0
  });

  ui.priceArrow = svg("line", {
    x1: 0, y1: 0, x2: 0, y2: 0,
    stroke: COLORS.axis,
    "stroke-width": 4,
    "marker-end": "url(#islm-arrow)",
    opacity: 0
  });

  ui.priceLabel = text("", 0, 0, 34, "italic");
  ui.priceLabel.setAttribute("opacity", "0");

  ui.dynamicISLabel = text("", 0, 0, 50, "italic");
  ui.dynamicISLabel.setAttribute("opacity", "0");

  ui.dynamicLMLabel = text("", 0, 0, 50, "italic");
  ui.dynamicLMLabel.setAttribute("opacity", "0");

  ui.leftShockGroup.append(
    ui.shockISPath,
    ui.shockLMPath,
    ui.priceArrow,
    ui.priceLabel,
    ui.dynamicISLabel,
    ui.dynamicLMLabel
  );

  ui.baseEqDot = svg("circle", {
    cx: baseEqPx.x,
    cy: baseEqPx.y,
    r: 12,
    fill: "#ffffff",
    stroke: COLORS.axis,
    "stroke-width": 5
  });

  ui.shortRunDotLeft = svg("circle", {
    cx: baseEqPx.x,
    cy: baseEqPx.y,
    r: 9,
    fill: "transparent",
    stroke: "transparent",
    "stroke-width": 3,
    opacity: 0
  });

  ui.longRunDotLeft = svg("circle", {
    cx: baseEqPx.x,
    cy: baseEqPx.y,
    r: 9,
    fill: "transparent",
    stroke: "transparent",
    "stroke-width": 3,
    opacity: 0
  });

  ui.labelBLeft = text("B", 0, 0, 42, "italic");
  ui.labelBLeft.setAttribute("opacity", "0");

  ui.labelCLeft = text("C", 0, 0, 42, "italic");
  ui.labelCLeft.setAttribute("opacity", "0");

  ui.leftPointGroup.append(
    ui.baseEqDot,
    ui.shortRunDotLeft,
    ui.longRunDotLeft,
    ui.labelBLeft,
    ui.labelCLeft
  );

  ui.leftBaseGroup.append(
    text("r", left.x0 - 34, left.y1 + 8, 40),
    text("Y", left.x1 - 6, left.y0 + 34, 40),
    text("IS", mapLeftX(2.0), mapLeftY(-0.78), 42, "italic"),
    text("LM", mapLeftX(2.0), mapLeftY(1.5), 42, "italic"),
    text("FE", baseFeX - 22, left.y1 + 10, 42, "italic"),
    text("A", baseEqPx.x + 32, baseEqPx.y + 14, 52, "italic"),
    text("r*", left.x0 - 38, baseEqPx.y + 14, 38, "italic"),
    text("Ȳ", baseFeX - 12, left.y0 + 46, 44)
  );
}

function setupStatePanel() {
  clearSVG(stateSvg);
  addArrowDefs(stateSvg, "state");

  stateSvg.append(
    svg("line", {
      x1: mini.x0, y1: mini.yY, x2: mini.x1, y2: mini.yY,
      stroke: COLORS.axis, "stroke-width": 6, "marker-end": "url(#state-arrow)"
    }),
    svg("line", {
      x1: mini.x0, y1: mini.yU, x2: mini.x1, y2: mini.yU,
      stroke: COLORS.axis, "stroke-width": 6, "marker-end": "url(#state-arrow)"
    })
  );

  const centerX = mapMiniX(0);

  ui.baseYDot = svg("circle", {
    cx: centerX, cy: mini.yY, r: 9,
    fill: "#ffffff", stroke: COLORS.axis, "stroke-width": 4
  });

  ui.baseUDot = svg("circle", {
    cx: centerX, cy: mini.yU, r: 9,
    fill: "#ffffff", stroke: COLORS.axis, "stroke-width": 4
  });

  ui.currentYArrow = svg("line", {
    x1: centerX, y1: mini.yY, x2: centerX, y2: mini.yY,
    stroke: "transparent", "stroke-width": 7, "marker-end": "url(#state-arrow)"
  });

  ui.currentUArrow = svg("line", {
    x1: centerX, y1: mini.yU, x2: centerX, y2: mini.yU,
    stroke: "transparent", "stroke-width": 7, "marker-end": "url(#state-arrow)"
  });

  ui.currentYDot = svg("circle", {
    cx: centerX, cy: mini.yY, r: 8,
    fill: "transparent", stroke: "transparent", "stroke-width": 2.5, opacity: 0
  });

  ui.currentUDot = svg("circle", {
    cx: centerX, cy: mini.yU, r: 8,
    fill: "transparent", stroke: "transparent", "stroke-width": 2.5, opacity: 0
  });

  stateSvg.append(
    ui.currentYArrow,
    ui.currentUArrow,
    ui.baseYDot,
    ui.baseUDot,
    ui.currentYDot,
    ui.currentUDot,
    text("Y", mini.x1 + 12, mini.yY + 10, 36),
    text("u", mini.x1 + 12, mini.yU + 10, 36),
    text("Ȳ", centerX - 16, mini.yY - 16, 34),
    text("ū", centerX - 15, mini.yU + 36, 34)
  );
}

function setupPhillipsPanel() {
  clearSVG(phillipsSvg);
  addArrowDefs(phillipsSvg, "phillips");

  ui.phiBaseGroup = svg("g");
  ui.phiEstimateGroup = svg("g");
  ui.phiHistoryGroup = svg("g");

  phillipsSvg.append(ui.phiBaseGroup, ui.phiEstimateGroup, ui.phiHistoryGroup);

  phillipsSvg.append(
    svg("line", {
      x1: right.x0, y1: right.y0, x2: right.x1, y2: right.y0,
      stroke: COLORS.axis, "stroke-width": 4, "marker-end": "url(#phillips-arrow)"
    }),
    svg("line", {
      x1: right.x0, y1: right.y0, x2: right.x0, y2: right.y1,
      stroke: COLORS.axis, "stroke-width": 4, "marker-end": "url(#phillips-arrow)"
    })
  );

  const center = mapRight(0, 0);

  ui.estimatePath = svg("path", {
    d: "",
    fill: "none",
    stroke: COLORS.estimate,
    "stroke-width": 5,
    "stroke-dasharray": "14 10",
    "stroke-linecap": "round",
    opacity: 0
  });

  ui.phiBaseGroup.append(
    svg("line", {
      x1: center.x,
      y1: right.y0,
      x2: center.x,
      y2: right.y1 + 10,
      stroke: "#b1b8c5",
      "stroke-width": 2,
      "stroke-dasharray": "8 8"
    }),
    svg("line", {
      x1: right.x0 + 2,
      y1: center.y,
      x2: right.x1,
      y2: center.y,
      stroke: "#b1b8c5",
      "stroke-width": 2,
      "stroke-dasharray": "8 8"
    }),
    svg("circle", {
      cx: center.x,
      cy: center.y,
      r: 11,
      fill: COLORS.axis
    }),
    text("π", right.x0 - 26, right.y1 + 8, 42),
    text("u", right.x1 - 4, right.y0 + 34, 42),
    text("π₀", right.x0 - 34, center.y + 12, 34),
    text("ū", center.x - 12, right.y0 + 42, 34),
    text("A", center.x + 28, center.y - 28, 48, "italic")
  );

  ui.phiEstimateGroup.append(ui.estimatePath);
}

function runShock(type) {
  if (busy) return;

  const shock = buildShock(type);
  busy = true;
  runId += 1;
  const myRun = runId;
  updateButtons();

  updateStatus(
    `${shock.label} | random size = ${shock.size.toFixed(2)}`,
    `IS shifts to B first. Then LM adjusts with ${shock.priceText}. After that adjustment is complete, one Phillips dot is added.`
  );

  const speed = Number(speedSlider.value);
  const stage1 = 850 / speed;
  const stage2 = 950 / speed;
  const hold = 450;

  animatePhase(
    0,
    1,
    stage1,
    p => {
      if (myRun !== runId) return;

      Object.assign(currentDisplay, {
        phase: "sr",
        color: shock.color,
        label: shock.label,
        isShift: shock.isShift * p,
        lmShift: 0,
        uShock: shock.uShock * p,
        piInflation: 0,
        priceText: ""
      });

      renderAll();
    },
    () => {
      if (myRun !== runId) return;

      Object.assign(currentDisplay, {
        phase: "lr",
        color: shock.color,
        label: shock.label,
        isShift: shock.isShift,
        lmShift: 0,
        uShock: shock.uShock,
        piInflation: 0,
        priceText: shock.priceText
      });

      renderAll();

      animatePhase(
        0,
        1,
        stage2,
        p => {
          if (myRun !== runId) return;

          Object.assign(currentDisplay, {
            phase: "lr",
            color: shock.color,
            label: shock.label,
            isShift: shock.isShift,
            lmShift: shock.lmShiftFinal * p,
            uShock: shock.uShock,
            piInflation: shock.piInflation * p,
            priceText: shock.priceText
          });

          renderAll();
        },
        () => {
          if (myRun !== runId) return;

          historyDots.push({
            u: shock.uShock,
            pi: shock.piInflation,
            color: shock.color
          });

          if (showEstimate) {
            currentFit = fitLinearRegression(historyDots);
          }

          updatePhillipsHistory();

          setTimeout(() => {
            if (myRun !== runId) return;

            Object.assign(currentDisplay, {
              phase: "baseline",
              color: COLORS.ink,
              label: "Baseline",
              isShift: 0,
              lmShift: 0,
              uShock: 0,
              piInflation: 0,
              priceText: ""
            });

            renderAll();
            busy = false;
            updateButtons();
            updateStatus("Ready.", "Baseline: Y = Ȳ, u = ū, π = π₀");

            if (autoRun) {
              autoTimer = setTimeout(() => {
                runShock(Math.random() < 0.5 ? "demandNeg" : "demandPos");
              }, 160);
            }
          }, hold);
        }
      );
    }
  );
}

function buildShock(type) {
  const size = 0.45 + Math.random() * 1.0;
  const sign = type === "demandPos" ? 1 : -1;
  const color = type === "demandPos" ? COLORS.demandPos : COLORS.demandNeg;

  const isShift = sign * 1.15 * size;
  const lmShiftFinal = -isShift;

  const eqSR = solveIntersection(isShift, 0);

  const uNoise = randCentered(DOT_SETTINGS.uNoise);
  const piNoise = randCentered(DOT_SETTINGS.piNoise);

  const uShock = clamp(
    DOT_SETTINGS.uSlope * eqSR.x + uNoise,
    right.xmin + 0.05,
    right.xmax - 0.05
  );

  const piInflation = clamp(
    DOT_SETTINGS.piSlope * isShift + piNoise,
    right.ymin + 0.05,
    right.ymax - 0.05
  );

  return {
    type,
    size,
    color,
    label: sign > 0 ? "Positive demand shock" : "Negative demand shock",
    isShift,
    lmShiftFinal,
    uShock,
    piInflation,
    priceText: sign > 0 ? "P ↑" : "P ↓"
  };
}

function randCentered(scale = 1) {
  const r = (Math.random() + Math.random() + Math.random() - 1.5) / 1.5;
  return r * scale;
}

function renderAll() {
  renderLeft();
  renderStateBars();
  updatePhillipsHistory();
}

function renderLeft() {
  const isShift = currentDisplay.isShift;
  const lmShift = currentDisplay.lmShift;
  const color = currentDisplay.color;

  const eqSR = solveIntersection(isShift, 0);
  const eqNow = solveIntersection(isShift, lmShift);

  if (Math.abs(isShift) > 0.02) {
    ui.shockISPath.setAttribute("d", makeCurvePath("IS", isShift));
    ui.shockISPath.setAttribute("stroke", color);
    ui.shockISPath.setAttribute("opacity", "1");

    ui.dynamicISLabel.textContent = "IS′";
    ui.dynamicISLabel.setAttribute("x", mapLeftX(1.62 + isShift * 0.22));
    ui.dynamicISLabel.setAttribute("y", mapLeftY(-1.15));
    ui.dynamicISLabel.setAttribute("fill", color);
    ui.dynamicISLabel.setAttribute("opacity", "1");
  } else {
    ui.shockISPath.setAttribute("opacity", "0");
    ui.dynamicISLabel.setAttribute("opacity", "0");
  }

  if (Math.abs(lmShift) > 0.02) {
    ui.shockLMPath.setAttribute("d", makeCurvePath("LM", lmShift));
    ui.shockLMPath.setAttribute("stroke", color);
    ui.shockLMPath.setAttribute("opacity", "1");

    ui.dynamicLMLabel.textContent = "LM′";
    ui.dynamicLMLabel.setAttribute("x", mapLeftX(1.0 + lmShift * 0.18));
    ui.dynamicLMLabel.setAttribute("y", mapLeftY(1.55));
    ui.dynamicLMLabel.setAttribute("fill", color);
    ui.dynamicLMLabel.setAttribute("opacity", "1");
  } else {
    ui.shockLMPath.setAttribute("opacity", "0");
    ui.dynamicLMLabel.setAttribute("opacity", "0");
  }

  if (Math.abs(lmShift) > 0.02) {
    const xAnchor = 1.10;
    const p0 = mapLeft(xAnchor, LMfunc(xAnchor, 0));
    const p1 = mapLeft(xAnchor, LMfunc(xAnchor, lmShift));

    ui.priceArrow.setAttribute("x1", p0.x);
    ui.priceArrow.setAttribute("y1", p0.y);
    ui.priceArrow.setAttribute("x2", p1.x);
    ui.priceArrow.setAttribute("y2", p1.y);
    ui.priceArrow.setAttribute("stroke", color);
    ui.priceArrow.setAttribute("opacity", "1");

    ui.priceLabel.textContent = currentDisplay.priceText;
    ui.priceLabel.setAttribute("x", (p0.x + p1.x) / 2 + 14);
    ui.priceLabel.setAttribute("y", (p0.y + p1.y) / 2 - 8);
    ui.priceLabel.setAttribute("fill", color);
    ui.priceLabel.setAttribute("opacity", "1");
  } else {
    ui.priceArrow.setAttribute("opacity", "0");
    ui.priceLabel.setAttribute("opacity", "0");
  }

  if (currentDisplay.phase === "sr" || currentDisplay.phase === "lr") {
    const pB = mapLeft(eqSR.x, eqSR.y);
    ui.shortRunDotLeft.setAttribute("cx", pB.x);
    ui.shortRunDotLeft.setAttribute("cy", pB.y);
    ui.shortRunDotLeft.setAttribute("fill", color);
    ui.shortRunDotLeft.setAttribute("stroke", "#ffffff");
    ui.shortRunDotLeft.setAttribute("opacity", "0.96");

    ui.labelBLeft.setAttribute("x", pB.x - 28);
    ui.labelBLeft.setAttribute("y", pB.y + 22);
    ui.labelBLeft.setAttribute("fill", color);
    ui.labelBLeft.setAttribute("opacity", "1");
  } else {
    ui.shortRunDotLeft.setAttribute("opacity", "0");
    ui.labelBLeft.setAttribute("opacity", "0");
  }

  if (currentDisplay.phase === "lr") {
    const pC = mapLeft(eqNow.x, eqNow.y);
    ui.longRunDotLeft.setAttribute("cx", pC.x);
    ui.longRunDotLeft.setAttribute("cy", pC.y);
    ui.longRunDotLeft.setAttribute("fill", "white");
    ui.longRunDotLeft.setAttribute("stroke", color);
    ui.longRunDotLeft.setAttribute("opacity", "1");

    ui.labelCLeft.setAttribute("x", pC.x + 16);
    ui.labelCLeft.setAttribute("y", pC.y - 12);
    ui.labelCLeft.setAttribute("fill", color);
    ui.labelCLeft.setAttribute("opacity", "1");
  } else {
    ui.longRunDotLeft.setAttribute("opacity", "0");
    ui.labelCLeft.setAttribute("opacity", "0");
  }
}

function renderStateBars() {
  const eqNow = solveIntersection(currentDisplay.isShift, currentDisplay.lmShift);
  const centerX = mapMiniX(0);

  const yX = mapMiniX(eqNow.x);
  const uX = mapMiniX(currentDisplay.uShock);
  const active = currentDisplay.phase !== "baseline";

  ui.currentYArrow.setAttribute("x1", centerX);
  ui.currentYArrow.setAttribute("x2", yX);
  ui.currentYArrow.setAttribute("y1", mini.yY);
  ui.currentYArrow.setAttribute("y2", mini.yY);
  ui.currentYArrow.setAttribute("stroke", currentDisplay.color);

  ui.currentUArrow.setAttribute("x1", centerX);
  ui.currentUArrow.setAttribute("x2", uX);
  ui.currentUArrow.setAttribute("y1", mini.yU);
  ui.currentUArrow.setAttribute("y2", mini.yU);
  ui.currentUArrow.setAttribute("stroke", currentDisplay.color);

  ui.currentYDot.setAttribute("cx", yX);
  ui.currentYDot.setAttribute("cy", mini.yY);
  ui.currentYDot.setAttribute("fill", currentDisplay.color);
  ui.currentYDot.setAttribute("stroke", "#ffffff");

  ui.currentUDot.setAttribute("cx", uX);
  ui.currentUDot.setAttribute("cy", mini.yU);
  ui.currentUDot.setAttribute("fill", currentDisplay.color);
  ui.currentUDot.setAttribute("stroke", "#ffffff");

  ui.currentYArrow.setAttribute("opacity", active ? "1" : "0");
  ui.currentUArrow.setAttribute("opacity", active ? "1" : "0");
  ui.currentYDot.setAttribute("opacity", active ? "1" : "0");
  ui.currentUDot.setAttribute("opacity", active ? "1" : "0");
}

function updatePhillipsHistory() {
  clearChildren(ui.phiHistoryGroup);

  historyDots.forEach(d => {
    const p = mapRight(d.u, d.pi);
    ui.phiHistoryGroup.append(
      svg("circle", {
        cx: p.x,
        cy: p.y,
        r: 6.5,
        fill: d.color,
        opacity: 0.92,
        stroke: "#ffffff",
        "stroke-width": 1.8
      })
    );
  });

  if (showEstimate && currentFit && historyDots.length >= 2) {
    const xs = historyDots.map(d => d.u);
    const xmin = Math.max(right.xmin, Math.min(...xs) - 0.2);
    const xmax = Math.min(right.xmax, Math.max(...xs) + 0.2);

    const p1 = mapRight(xmin, currentFit.intercept + currentFit.slope * xmin);
    const p2 = mapRight(xmax, currentFit.intercept + currentFit.slope * xmax);

    ui.estimatePath.setAttribute("d", `M ${p1.x} ${p1.y} L ${p2.x} ${p2.y}`);
    ui.estimatePath.setAttribute("opacity", "1");
  } else {
    ui.estimatePath.setAttribute("opacity", "0");
  }
}

function fitLinearRegression(points) {
  if (points.length < 2) return null;

  const n = points.length;
  let sumX = 0;
  let sumY = 0;
  let sumXX = 0;
  let sumXY = 0;

  for (const p of points) {
    sumX += p.u;
    sumY += p.pi;
    sumXX += p.u * p.u;
    sumXY += p.u * p.pi;
  }

  const denom = n * sumXX - sumX * sumX;
  if (Math.abs(denom) < 1e-10) return null;

  const slope = (n * sumXY - sumX * sumY) / denom;
  const intercept = (sumY - slope * sumX) / n;

  return { slope, intercept };
}

function solveIntersection(isShift, lmShift) {
  let bestX = 0;
  let bestDiff = Infinity;
  let bestY = 0;

  for (let i = 0; i <= 700; i++) {
    const x = left.xmin + (left.xmax - left.xmin) * (i / 700);
    const yIS = ISfunc(x, isShift);
    const yLM = LMfunc(x, lmShift);
    const diff = Math.abs(yIS - yLM);

    if (diff < bestDiff) {
      bestDiff = diff;
      bestX = x;
      bestY = (yIS + yLM) / 2;
    }
  }

  return { x: bestX, y: bestY };
}

function ISfunc(x, shift) {
  const z = x - shift;
  return 0.12 * z * z - 0.68 * z;
}

function LMfunc(x, shift) {
  const z = x - shift;
  return 0.12 * z * z + 0.68 * z;
}

function makeCurvePath(kind, shift) {
  const fn = kind === "IS" ? ISfunc : LMfunc;
  let d = "";

  for (let i = 0; i <= 140; i++) {
    const x = left.xmin + (left.xmax - left.xmin) * (i / 140);
    const y = fn(x, shift);
    const px = mapLeftX(x);
    const py = mapLeftY(y);
    d += (i === 0 ? "M" : "L") + px + "," + py + " ";
  }

  return d;
}

function animatePhase(from, to, duration, onUpdate, onDone) {
  const start = performance.now();

  function step(now) {
    const t = clamp((now - start) / duration, 0, 1);
    const p = from + (to - from) * easeInOutCubic(t);
    onUpdate(p);

    if (t < 1) {
      requestAnimationFrame(step);
    } else {
      onDone();
    }
  }

  requestAnimationFrame(step);
}

function updateButtons() {
  const disabled = busy;
  shockButtons.forEach(btn => btn.disabled = disabled);
  randomShockBtn.disabled = disabled;
  autoRunBtn.disabled = autoRun && busy;
  stopBtn.disabled = !autoRun && !busy;
}

function updateStatus(title, subtitle) {
  shockLabel.textContent = title;
  valueLabel.textContent = subtitle;
}

function formatCoeff(v) {
  return v >= 0 ? v.toFixed(2) : `(${v.toFixed(2)})`;
}

function addArrowDefs(root, prefix) {
  const defs = svg("defs");
  const isState = prefix === "state";

  const marker = svg("marker", {
    id: `${prefix}-arrow`,
    viewBox: "0 0 10 10",
    refX: isState ? "7.2" : "8.2",
    refY: "5",
    markerWidth: isState ? "3" : "6.5",
    markerHeight: isState ? "3" : "6.5",
    orient: "auto-start-reverse"
  });

  marker.append(
    svg("path", {
      d: "M 0 0 L 10 5 L 0 10 z",
      fill: COLORS.axis
    })
  );

  defs.append(marker);
  root.append(defs);
}

function mapLeft(x, y) {
  return { x: mapLeftX(x), y: mapLeftY(y) };
}

function mapLeftX(x) {
  return left.x0 + ((x - left.xmin) / (left.xmax - left.xmin)) * (left.x1 - left.x0);
}

function mapLeftY(y) {
  return left.y0 - ((y - left.ymin) / (left.ymax - left.ymin)) * (left.y0 - left.y1);
}

function mapRight(x, y) {
  return { x: mapRightX(x), y: mapRightY(y) };
}

function mapRightX(x) {
  return right.x0 + ((x - right.xmin) / (right.xmax - right.xmin)) * (right.x1 - right.x0);
}

function mapRightY(y) {
  return right.y0 - ((y - right.ymin) / (right.ymax - right.ymin)) * (right.y0 - right.y1);
}

function mapMiniX(x) {
  return mini.x0 + ((x - mini.xmin) / (mini.xmax - mini.xmin)) * (mini.x1 - mini.x0);
}

function easeInOutCubic(t) {
  return t < 0.5
    ? 4 * t * t * t
    : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

function text(content, x, y, size, fontStyle = "normal") {
  const t = svg("text", {
    x,
    y,
    "font-size": size,
    "font-style": fontStyle
  });
  t.textContent = content;
  return t;
}

function svg(tag, attrs = {}) {
  const node = document.createElementNS(NS, tag);
  Object.entries(attrs).forEach(([k, v]) => node.setAttribute(k, v));
  return node;
}

function clearSVG(root) {
  while (root.firstChild) root.removeChild(root.firstChild);
}

function clearChildren(node) {
  while (node.firstChild) node.removeChild(node.firstChild);
}
