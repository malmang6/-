(() => {
  const MIN_PLAYERS = 2;
  const MAX_PLAYERS = 12;
  const CANVAS_HEIGHT = 410;
  const TOP_PAD = 18;
  const BOTTOM_PAD = 18;

  const PLAYER_COLORS = [
    "#5B5CE6",
    "#FF6B4A",
    "#06B6D4",
    "#10B981",
    "#F59E0B",
    "#EC4899",
    "#8B5CF6",
    "#3B82F6",
    "#EF4444",
    "#14B8A6",
    "#D97706",
    "#6366F1",
  ];

  const SPEED_DURATION_MS = {
    slow: 2800,
    normal: 1700,
    fast: 950,
  };

  // DOM Elements
  const setupSection = document.getElementById("setupSection");
  const gameSection = document.getElementById("gameSection");
  const playerCountInput = document.getElementById("playerCountInput");
  const decreaseCountBtn = document.getElementById("decreaseCountBtn");
  const increaseCountBtn = document.getElementById("increaseCountBtn");
  const participantsContainer = document.getElementById("participantsContainer");
  const outcomesContainer = document.getElementById("outcomesContainer");
  const shuffleOutcomesBtn = document.getElementById("shuffleOutcomesBtn");
  const speedSelect = document.getElementById("speedSelect");
  const generateLadderBtn = document.getElementById("generateLadderBtn");

  const ladderBoard = document.getElementById("ladderBoard");
  const topNodes = document.getElementById("topNodes");
  const bottomNodes = document.getElementById("bottomNodes");
  const ladderCanvas = document.getElementById("ladderCanvas");
  const ctx = ladderCanvas.getContext("2d");

  const gameStatusBadge = document.getElementById("gameStatusBadge");
  const runAllBtn = document.getElementById("runAllBtn");
  const regenerateBtn = document.getElementById("regenerateBtn");
  const backToSetupBtn = document.getElementById("backToSetupBtn");
  const completedSummary = document.getElementById("completedSummary");
  const summaryChips = document.getElementById("summaryChips");

  const soundToggleBtn = document.getElementById("soundToggleBtn");
  const fanfareAudio = document.getElementById("fanfareAudio");

  const resultModal = document.getElementById("resultModal");
  const closeModalBtn = document.getElementById("closeModalBtn");
  const confirmModalBtn = document.getElementById("confirmModalBtn");
  const replaySoundBtn = document.getElementById("replaySoundBtn");
  const modalTitle = document.getElementById("modalTitle");
  const modalContent = document.getElementById("modalContent");

  const confettiCanvas = document.getElementById("confettiCanvas");
  const confettiCtx = confettiCanvas.getContext("2d");

  // State
  let soundEnabled = true;
  let audioCtx = null;
  let gameData = null;
  let revealedCols = new Set();
  let completedResults = new Map();
  let isAnimating = false;
  let activeRunners = []; // [{ col, color, points, progress }]
  let confettiParticles = [];
  let confettiFrameId = null;

  // Helpers
  function clampCount(val) {
    const parsed = parseInt(val, 10);
    if (Number.isNaN(parsed)) return MIN_PLAYERS;
    return Math.max(MIN_PLAYERS, Math.min(MAX_PLAYERS, parsed));
  }

  function getSavedInputs(container) {
    return Array.from(container.querySelectorAll("input")).map((el) => el.value);
  }

  function renderInputFields(count) {
    const prevParticipants = getSavedInputs(participantsContainer);
    const prevOutcomes = getSavedInputs(outcomesContainer);

    participantsContainer.innerHTML = "";
    outcomesContainer.innerHTML = "";

    for (let i = 0; i < count; i++) {
      const color = PLAYER_COLORS[i % PLAYER_COLORS.length];

      const pRow = document.createElement("div");
      pRow.className = "field-row";
      const pIdx = document.createElement("span");
      pIdx.className = "field-index";
      pIdx.style.backgroundColor = color;
      pIdx.textContent = String(i + 1);
      const pInput = document.createElement("input");
      pInput.type = "text";
      pInput.className = "field-input";
      pInput.maxLength = 20;
      pInput.placeholder = `참여자 ${i + 1}`;
      pInput.value = prevParticipants[i] ?? `참여자 ${i + 1}`;
      pRow.append(pIdx, pInput);
      participantsContainer.appendChild(pRow);

      const oRow = document.createElement("div");
      oRow.className = "field-row";
      const oIdx = document.createElement("span");
      oIdx.className = "field-index";
      oIdx.style.backgroundColor = "#475569";
      oIdx.textContent = String(i + 1);
      const oInput = document.createElement("input");
      oInput.type = "text";
      oInput.className = "field-input";
      oInput.maxLength = 25;
      oInput.placeholder = `결과 ${i + 1}`;
      if (prevOutcomes[i] !== undefined) {
        oInput.value = prevOutcomes[i];
      } else {
        oInput.value = i === 0 ? "당첨 🎉" : "통과";
      }
      oRow.append(oIdx, oInput);
      outcomesContainer.appendChild(oRow);
    }
  }

  function applyOutcomePreset(presetType) {
    const inputs = Array.from(outcomesContainer.querySelectorAll("input"));
    const count = inputs.length;

    if (presetType === "one-winner") {
      inputs.forEach((input, idx) => {
        input.value = idx === 0 ? "🎉 1등 당첨!" : "꽝";
      });
    } else if (presetType === "coffee") {
      inputs.forEach((input, idx) => {
        input.value = idx === 0 ? "☕ 커피 쏘기!" : "😎 면제";
      });
    } else if (presetType === "rank") {
      inputs.forEach((input, idx) => {
        input.value = `${idx + 1}등`;
      });
    }

    if (count > 1) {
      shuffleOutcomes();
    }
  }

  function shuffleOutcomes() {
    const inputs = Array.from(outcomesContainer.querySelectorAll("input"));
    const values = inputs.map((el) => el.value);
    for (let i = values.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [values[i], values[j]] = [values[j], values[i]];
    }
    inputs.forEach((el, idx) => {
      el.value = values[idx];
    });
  }

  // Audio System (WAV + Web Audio API)
  function ensureAudioContext() {
    if (!audioCtx) {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (Ctx) {
        audioCtx = new Ctx();
      }
    }
    if (audioCtx && audioCtx.state === "suspended") {
      audioCtx.resume().catch(() => {});
    }
  }

  function playStepSound(stepIndex) {
    if (!soundEnabled || !audioCtx) return;
    try {
      const now = audioCtx.currentTime;
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      const scale = [392, 440, 493.88, 523.25, 587.33, 659.25];
      osc.type = "triangle";
      osc.frequency.setValueAtTime(scale[stepIndex % scale.length], now);
      gain.gain.setValueAtTime(0.06, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start(now);
      osc.stop(now + 0.095);
    } catch (_) {
      // Ignore audio errors
    }
  }

  function playSynthFanfareFallback() {
    if (!audioCtx) return;
    const notes = [
      { freq: 523.25, delay: 0.0, dur: 0.14 },
      { freq: 659.25, delay: 0.12, dur: 0.14 },
      { freq: 783.99, delay: 0.24, dur: 0.14 },
      { freq: 1046.5, delay: 0.36, dur: 0.7 },
    ];
    const now = audioCtx.currentTime;
    notes.forEach(({ freq, delay, dur }) => {
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(freq, now + delay);
      gain.gain.setValueAtTime(0.18, now + delay);
      gain.gain.exponentialRampToValueAtTime(0.001, now + delay + dur);
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start(now + delay);
      osc.stop(now + delay + dur + 0.02);
    });
  }

  function playFanfareSound() {
    if (!soundEnabled) return;
    ensureAudioContext();
    if (fanfareAudio) {
      try {
        fanfareAudio.currentTime = 0;
        const p = fanfareAudio.play();
        if (p && typeof p.catch === "function") {
          p.catch(() => playSynthFanfareFallback());
        }
        return;
      } catch (_) {
        playSynthFanfareFallback();
        return;
      }
    }
    playSynthFanfareFallback();
  }

  // Confetti System
  function resizeConfettiCanvas() {
    confettiCanvas.width = window.innerWidth;
    confettiCanvas.height = window.innerHeight;
  }

  function launchConfetti() {
    resizeConfettiCanvas();
    const colors = [
      "#FFD166",
      "#FF4D8D",
      "#4CC9F0",
      "#06D6A0",
      "#5B5CE6",
      "#FF6B4A",
    ];
    confettiParticles = [];
    const total = 150;
    for (let i = 0; i < total; i++) {
      const fromLeft = i % 2 === 0;
      confettiParticles.push({
        x: fromLeft ? window.innerWidth * 0.22 : window.innerWidth * 0.78,
        y: window.innerHeight * 0.42,
        vx: (Math.random() - 0.5) * 15 + (fromLeft ? 3 : -3),
        vy: Math.random() * -14 - 4,
        size: Math.random() * 7 + 5,
        color: colors[i % colors.length],
        rotation: Math.random() * Math.PI * 2,
        rotSpeed: (Math.random() - 0.5) * 0.25,
        alpha: 1,
      });
    }

    if (confettiFrameId) {
      cancelAnimationFrame(confettiFrameId);
    }

    function stepConfetti() {
      confettiCtx.clearRect(0, 0, confettiCanvas.width, confettiCanvas.height);
      let alive = false;
      for (const p of confettiParticles) {
        p.x += p.vx;
        p.y += p.vy;
        p.vy += 0.34;
        p.vx *= 0.99;
        p.rotation += p.rotSpeed;
        if (p.y > confettiCanvas.height * 0.85) {
          p.alpha -= 0.025;
        }
        if (p.alpha > 0.02 && p.y < confettiCanvas.height + 40) {
          alive = true;
          confettiCtx.save();
          confettiCtx.globalAlpha = Math.max(0, p.alpha);
          confettiCtx.translate(p.x, p.y);
          confettiCtx.rotate(p.rotation);
          confettiCtx.fillStyle = p.color;
          confettiCtx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size * 0.6);
          confettiCtx.restore();
        }
      }

      if (alive) {
        confettiFrameId = requestAnimationFrame(stepConfetti);
      } else {
        confettiCtx.clearRect(0, 0, confettiCanvas.width, confettiCanvas.height);
        confettiFrameId = null;
      }
    }

    confettiFrameId = requestAnimationFrame(stepConfetti);
  }

  // Ladder Geometry & Drawing
  function getColumnX(col, numPlayers, width) {
    const colWidth = width / numPlayers;
    return colWidth * col + colWidth / 2;
  }

  function getRowY(row, numRows, height) {
    const usable = height - TOP_PAD - BOTTOM_PAD;
    return TOP_PAD + (row / (numRows + 1)) * usable;
  }

  function convertPathToPixels(path, numPlayers, numRows, width, height) {
    return path.map((pt) => ({
      x: getColumnX(pt.col, numPlayers, width),
      y: getRowY(pt.row, numRows, height),
    }));
  }

  function getPolylineLength(points) {
    let total = 0;
    for (let i = 1; i < points.length; i++) {
      total += Math.hypot(points[i].x - points[i - 1].x, points[i].y - points[i - 1].y);
    }
    return total;
  }

  function drawPartialPolyline(points, fraction, color, lineWidth) {
    if (points.length < 2 || fraction <= 0) return null;
    const totalLen = getPolylineLength(points);
    const targetLen = totalLen * Math.min(1, fraction);

    ctx.save();
    ctx.beginPath();
    ctx.moveTo(points[0].x, points[0].y);

    let covered = 0;
    let tip = points[0];

    for (let i = 1; i < points.length; i++) {
      const segLen = Math.hypot(points[i].x - points[i - 1].x, points[i].y - points[i - 1].y);
      if (covered + segLen <= targetLen) {
        ctx.lineTo(points[i].x, points[i].y);
        covered += segLen;
        tip = points[i];
      } else {
        const remain = targetLen - covered;
        const t = segLen > 0 ? remain / segLen : 0;
        const ix = points[i - 1].x + (points[i].x - points[i - 1].x) * t;
        const iy = points[i - 1].y + (points[i].y - points[i - 1].y) * t;
        ctx.lineTo(ix, iy);
        tip = { x: ix, y: iy };
        break;
      }
    }

    ctx.strokeStyle = color;
    ctx.lineWidth = lineWidth;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.stroke();
    ctx.restore();
    return tip;
  }

  function renderLadderCanvas() {
    if (!gameData) return;

    const count = gameData.participants.length;
    const rows = gameData.rows;
    const boardWidth = Math.max(520, count * 105);
    ladderBoard.style.width = `${boardWidth}px`;

    const dpr = window.devicePixelRatio || 1;
    ladderCanvas.width = boardWidth * dpr;
    ladderCanvas.height = CANVAS_HEIGHT * dpr;
    ladderCanvas.style.width = `${boardWidth}px`;
    ladderCanvas.style.height = `${CANVAS_HEIGHT}px`;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, boardWidth, CANVAS_HEIGHT);

    // Draw vertical rails
    ctx.strokeStyle = "#CBD5E1";
    ctx.lineWidth = 5;
    ctx.lineCap = "round";
    for (let c = 0; c < count; c++) {
      const x = getColumnX(c, count, boardWidth);
      ctx.beginPath();
      ctx.moveTo(x, TOP_PAD);
      ctx.lineTo(x, CANVAS_HEIGHT - BOTTOM_PAD);
      ctx.stroke();
    }

    // Draw horizontal rungs
    ctx.strokeStyle = "#94A3B8";
    ctx.lineWidth = 4.5;
    for (let r = 0; r < rows; r++) {
      const y = getRowY(r + 1, rows, CANVAS_HEIGHT);
      for (let c = 0; c < count - 1; c++) {
        if (gameData.rungs[r][c]) {
          const x1 = getColumnX(c, count, boardWidth);
          const x2 = getColumnX(c + 1, count, boardWidth);
          ctx.beginPath();
          ctx.moveTo(x1, y);
          ctx.lineTo(x2, y);
          ctx.stroke();
        }
      }
    }

    // Draw completed paths
    revealedCols.forEach((colIdx) => {
      const pts = convertPathToPixels(
        gameData.paths[colIdx],
        count,
        rows,
        boardWidth,
        CANVAS_HEIGHT
      );
      drawPartialPolyline(pts, 1, PLAYER_COLORS[colIdx % PLAYER_COLORS.length], 5.5);
    });

    // Draw active animating runners
    activeRunners.forEach((runner) => {
      const pts = convertPathToPixels(
        gameData.paths[runner.col],
        count,
        rows,
        boardWidth,
        CANVAS_HEIGHT
      );
      const tip = drawPartialPolyline(pts, runner.progress, runner.color, 6.5);
      if (tip) {
        ctx.save();
        ctx.beginPath();
        ctx.arc(tip.x, tip.y, 10, 0, Math.PI * 2);
        ctx.fillStyle = runner.color;
        ctx.fill();
        ctx.lineWidth = 3;
        ctx.strokeStyle = "#FFFFFF";
        ctx.stroke();
        ctx.restore();
      }
    });
  }

  function renderBoardNodes() {
    if (!gameData) return;
    const count = gameData.participants.length;
    topNodes.style.gridTemplateColumns = `repeat(${count}, minmax(0, 1fr))`;
    bottomNodes.style.gridTemplateColumns = `repeat(${count}, minmax(0, 1fr))`;
    topNodes.innerHTML = "";
    bottomNodes.innerHTML = "";

    gameData.participants.forEach((name, idx) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "player-node-btn";
      if (revealedCols.has(idx)) {
        btn.classList.add("is-done");
      }
      btn.style.backgroundColor = PLAYER_COLORS[idx % PLAYER_COLORS.length];
      btn.textContent = name;
      btn.title = `${name} 사다리 타기`;
      btn.addEventListener("click", () => runSingleParticipant(idx));
      topNodes.appendChild(btn);
    });

    gameData.outcomes.forEach((outcome, endIdx) => {
      const box = document.createElement("div");
      box.className = "outcome-node";
      box.dataset.endCol = String(endIdx);
      box.textContent = outcome;
      bottomNodes.appendChild(box);
    });
  }

  function updateSummarySection() {
    if (!gameData || completedResults.size === 0) {
      completedSummary.classList.add("hidden");
      summaryChips.innerHTML = "";
      return;
    }

    completedSummary.classList.remove("hidden");
    summaryChips.innerHTML = "";
    const sortedCols = Array.from(completedResults.keys()).sort((a, b) => a - b);

    sortedCols.forEach((colIdx) => {
      const res = completedResults.get(colIdx);
      const chip = document.createElement("div");
      chip.className = "summary-chip";

      const dot = document.createElement("span");
      dot.className = "summary-dot";
      dot.style.backgroundColor = PLAYER_COLORS[colIdx % PLAYER_COLORS.length];

      const label = document.createElement("span");
      label.textContent = `${res.participant} ➔ ${res.outcome}`;

      chip.append(dot, label);
      summaryChips.appendChild(chip);
    });

    // Highlight bottom outcome boxes that have been reached
    const bottomBoxes = bottomNodes.querySelectorAll(".outcome-node");
    const reachedEnds = new Set(
      Array.from(completedResults.values()).map((r) => r.end_col)
    );
    bottomBoxes.forEach((box) => {
      const endCol = Number(box.dataset.endCol);
      box.classList.toggle("is-revealed", reachedEnds.has(endCol));
    });
  }

  function setControlsDisabled(disabled) {
    runAllBtn.disabled = disabled;
    regenerateBtn.disabled = disabled;
    backToSetupBtn.disabled = disabled;
    topNodes.querySelectorAll("button").forEach((btn) => {
      btn.disabled = disabled;
    });
  }

  // Popup Modal
  function openSingleResultModal(result) {
    modalTitle.textContent = "🎉 사다리 결과 발표!";
    modalContent.innerHTML = "";

    const box = document.createElement("div");
    box.className = "single-result-box";

    const playerEl = document.createElement("div");
    playerEl.className = "single-result-player";
    playerEl.style.color = PLAYER_COLORS[result.start_col % PLAYER_COLORS.length];
    playerEl.textContent = result.participant;

    const arrowEl = document.createElement("div");
    arrowEl.className = "single-result-arrow";
    arrowEl.textContent = "▼";

    const outcomeEl = document.createElement("div");
    outcomeEl.className = "single-result-outcome";
    outcomeEl.textContent = result.outcome;

    box.append(playerEl, arrowEl, outcomeEl);
    modalContent.appendChild(box);

    resultModal.classList.remove("hidden");
    playFanfareSound();
    launchConfetti();
  }

  function openAllResultsModal(resultsList) {
    modalTitle.textContent = "🎊 전체 사다리 최종 결과!";
    modalContent.innerHTML = "";

    const list = document.createElement("div");
    list.className = "all-results-list";

    resultsList.forEach((res) => {
      const row = document.createElement("div");
      row.className = "all-result-row";

      const left = document.createElement("div");
      left.className = "all-result-left";
      const dot = document.createElement("span");
      dot.className = "summary-dot";
      dot.style.backgroundColor = PLAYER_COLORS[res.start_col % PLAYER_COLORS.length];
      const nameSpan = document.createElement("span");
      nameSpan.textContent = res.participant;
      left.append(dot, nameSpan);

      const right = document.createElement("span");
      right.className = "all-result-outcome";
      right.textContent = res.outcome;

      row.append(left, right);
      list.appendChild(row);
    });

    modalContent.appendChild(list);
    resultModal.classList.remove("hidden");
    playFanfareSound();
    launchConfetti();
  }

  function closeModal() {
    resultModal.classList.add("hidden");
  }

  // Animations
  function runSingleParticipant(colIdx) {
    if (!gameData || isAnimating) return;
    ensureAudioContext();

    if (revealedCols.has(colIdx)) {
      openSingleResultModal(gameData.results[colIdx]);
      return;
    }

    isAnimating = true;
    setControlsDisabled(true);
    gameStatusBadge.textContent = `🏃 ${gameData.participants[colIdx]} 님이 사다리를 내려가는 중...`;

    const color = PLAYER_COLORS[colIdx % PLAYER_COLORS.length];
    const duration = SPEED_DURATION_MS[speedSelect.value] || SPEED_DURATION_MS.normal;
    const startTime = performance.now();
    let lastTickStep = -1;

    activeRunners = [{ col: colIdx, color, progress: 0 }];

    function frame(now) {
      const elapsed = now - startTime;
      const progress = Math.min(1, elapsed / duration);
      activeRunners[0].progress = progress;

      const tickStep = Math.floor(progress * 10);
      if (tickStep > lastTickStep && progress < 1) {
        lastTickStep = tickStep;
        playStepSound(tickStep);
      }

      renderLadderCanvas();

      if (progress < 1) {
        requestAnimationFrame(frame);
      } else {
        activeRunners = [];
        revealedCols.add(colIdx);
        const result = gameData.results[colIdx];
        completedResults.set(colIdx, result);
        renderBoardNodes();
        renderLadderCanvas();
        updateSummarySection();
        isAnimating = false;
        setControlsDisabled(false);
        gameStatusBadge.textContent = `${result.participant} ➔ ${result.outcome}`;
        openSingleResultModal(result);
      }
    }

    requestAnimationFrame(frame);
  }

  function runAllParticipants() {
    if (!gameData || isAnimating) return;
    ensureAudioContext();

    const pendingCols = gameData.participants
      .map((_, idx) => idx)
      .filter((idx) => !revealedCols.has(idx));

    if (pendingCols.length === 0) {
      openAllResultsModal(gameData.results);
      return;
    }

    isAnimating = true;
    setControlsDisabled(true);
    gameStatusBadge.textContent = "🚀 모든 참여자가 동시에 출발했습니다!";

    const duration = SPEED_DURATION_MS[speedSelect.value] || SPEED_DURATION_MS.normal;
    const startTime = performance.now();
    let lastTickStep = -1;

    activeRunners = pendingCols.map((colIdx) => ({
      col: colIdx,
      color: PLAYER_COLORS[colIdx % PLAYER_COLORS.length],
      progress: 0,
    }));

    function frame(now) {
      const elapsed = now - startTime;
      const progress = Math.min(1, elapsed / duration);
      activeRunners.forEach((r) => {
        r.progress = progress;
      });

      const tickStep = Math.floor(progress * 10);
      if (tickStep > lastTickStep && progress < 1) {
        lastTickStep = tickStep;
        playStepSound(tickStep);
      }

      renderLadderCanvas();

      if (progress < 1) {
        requestAnimationFrame(frame);
      } else {
        activeRunners = [];
        pendingCols.forEach((colIdx) => {
          revealedCols.add(colIdx);
          completedResults.set(colIdx, gameData.results[colIdx]);
        });
        renderBoardNodes();
        renderLadderCanvas();
        updateSummarySection();
        isAnimating = false;
        setControlsDisabled(false);
        gameStatusBadge.textContent = "🎉 전체 사다리 결과가 모두 결정되었습니다!";
        openAllResultsModal(gameData.results);
      }
    }

    requestAnimationFrame(frame);
  }

  // Server Communication
  async function generateGame() {
    const participants = getSavedInputs(participantsContainer);
    const outcomes = getSavedInputs(outcomesContainer);

    generateLadderBtn.disabled = true;
    regenerateBtn.disabled = true;

    try {
      const resp = await fetch("/api/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          participants,
          outcomes,
          rows: 12,
        }),
      });

      const data = await resp.json();
      if (!resp.ok) {
        alert(data.error || "사다리를 생성하는 중 오류가 발생했습니다.");
        return;
      }

      gameData = data;
      revealedCols = new Set();
      completedResults = new Map();
      activeRunners = [];

      setupSection.classList.add("hidden");
      gameSection.classList.remove("hidden");
      gameStatusBadge.textContent = "위 참여자 이름을 클릭하거나 전체 결과 보기를 눌러주세요!";
      renderBoardNodes();
      renderLadderCanvas();
      updateSummarySection();
    } catch (err) {
      alert("서버와 통신할 수 없습니다. Flask 서버가 실행 중인지 확인해주세요.");
    } finally {
      generateLadderBtn.disabled = false;
      regenerateBtn.disabled = false;
    }
  }

  // Event Bindings
  function syncCount(nextCount) {
    const valid = clampCount(nextCount);
    playerCountInput.value = String(valid);
    renderInputFields(valid);
  }

  decreaseCountBtn.addEventListener("click", () => {
    syncCount(Number(playerCountInput.value) - 1);
  });

  increaseCountBtn.addEventListener("click", () => {
    syncCount(Number(playerCountInput.value) + 1);
  });

  playerCountInput.addEventListener("change", () => {
    syncCount(playerCountInput.value);
  });

  document.querySelectorAll("[data-preset]").forEach((btn) => {
    btn.addEventListener("click", () => {
      applyOutcomePreset(btn.dataset.preset);
    });
  });

  shuffleOutcomesBtn.addEventListener("click", shuffleOutcomes);
  generateLadderBtn.addEventListener("click", generateGame);
  regenerateBtn.addEventListener("click", generateGame);
  runAllBtn.addEventListener("click", runAllParticipants);

  backToSetupBtn.addEventListener("click", () => {
    if (isAnimating) return;
    gameSection.classList.add("hidden");
    setupSection.classList.remove("hidden");
  });

  soundToggleBtn.addEventListener("click", () => {
    soundEnabled = !soundEnabled;
    soundToggleBtn.setAttribute("aria-pressed", String(soundEnabled));
    soundToggleBtn.textContent = soundEnabled ? "🔊 효과음 켜짐" : "🔇 효과음 꺼짐";
  });

  replaySoundBtn.addEventListener("click", () => {
    playFanfareSound();
    launchConfetti();
  });

  closeModalBtn.addEventListener("click", closeModal);
  confirmModalBtn.addEventListener("click", closeModal);

  resultModal.addEventListener("click", (event) => {
    if (event.target === resultModal) {
      closeModal();
    }
  });

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && !resultModal.classList.contains("hidden")) {
      closeModal();
    }
  });

  window.addEventListener("resize", () => {
    resizeConfettiCanvas();
    if (gameData) {
      renderLadderCanvas();
    }
  });

  // Init
  renderInputFields(clampCount(playerCountInput.value));
})();
