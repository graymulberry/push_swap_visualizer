(function (root) {
  "use strict";

  const PSV = root.PSV || (root.PSV = {});
  const Constants = typeof require === "function" ? require("./constants.js") : PSV;
  const Validator = typeof require === "function" ? require("./validator.js") : PSV;
  const Engine = typeof require === "function" ? require("./engine.js") : PSV;
  const Renderer = typeof require === "function" ? require("./renderer.js") : PSV;

  const { DEFAULT_CONFIG } = Constants;
  const {
    parseAndValidateNumbers,
    parseAndValidateSequence,
    generateRandomValues
  } = Validator;
  const {
    createNodes,
    applyOp,
    applyRankFormula,
    computeDisorder
  } = Engine;
  const { createRenderer } = Renderer;

  function bootApp() {
    const dom = {
      toggleMemory: document.getElementById("toggleMemory"),
      toggleRanks: document.getElementById("toggleRanks"),
      toggleCSnippet: document.getElementById("toggleCSnippet"),
      modeSelect: document.getElementById("modeSelect"),
      toggleSetupBtn: document.getElementById("toggleSetupBtn"),
      setupDrawer: document.getElementById("setupDrawer"),
      numbersInput: document.getElementById("numbersInput"),
      allowDuplicates: document.getElementById("allowDuplicates"),
      inputError: document.getElementById("inputError"),
      initBtn: document.getElementById("initBtn"),
      cancelSetupBtn: document.getElementById("cancelSetupBtn"),
      sortedBanner: document.getElementById("sortedBanner"),
      sortedSummaryText: document.getElementById("sortedSummaryText"),
      bannerResetSameBtn: document.getElementById("bannerResetSameBtn"),
      bannerNewValuesBtn: document.getElementById("bannerNewValuesBtn"),
      bannerDismissBtn: document.getElementById("bannerDismissBtn"),
      metricOps: document.getElementById("metricOps"),
      metricNoOps: document.getElementById("metricNoOps"),
      metricDisorder: document.getElementById("metricDisorder"),
      metricStatus: document.getElementById("metricStatus"),
      benchmarkMetric: document.getElementById("benchmarkMetric"),
      metricBenchmark: document.getElementById("metricBenchmark"),
      rankFormulaBar: document.getElementById("rankFormulaBar"),
      rankFormulaInput: document.getElementById("rankFormulaInput"),
      applyFormulaBtn: document.getElementById("applyFormulaBtn"),
      formulaError: document.getElementById("formulaError"),
      tabManual: document.getElementById("tabManual"),
      tabSequence: document.getElementById("tabSequence"),
      previewOpTitle: document.getElementById("previewOpTitle"),
      previewModeBadge: document.getElementById("previewModeBadge"),
      previewOpDesc: document.getElementById("previewOpDesc"),
      previewWrites: document.getElementById("previewWrites"),
      previewOpCode: document.getElementById("previewOpCode"),
      pasteSeqInput: document.getElementById("pasteSeqInput"),
      seqError: document.getElementById("seqError"),
      loadSeqBtn: document.getElementById("loadSeqBtn"),
      seqPrevBtn: document.getElementById("seqPrevBtn"),
      seqPlayBtn: document.getElementById("seqPlayBtn"),
      seqNextBtn: document.getElementById("seqNextBtn"),
      seqRunAllBtn: document.getElementById("seqRunAllBtn"),
      seqStatus: document.getElementById("seqStatus"),
      canvasModeLabel: document.getElementById("canvasModeLabel"),
      stackACount: document.getElementById("stackACount"),
      stackBCount: document.getElementById("stackBCount"),
      stackAPtrs: document.getElementById("stackAPtrs"),
      stackBPtrs: document.getElementById("stackBPtrs"),
      stackAList: document.getElementById("stackAList"),
      stackBList: document.getElementById("stackBList"),
      historyCursorLabel: document.getElementById("historyCursorLabel"),
      undoBtn: document.getElementById("undoBtn"),
      redoBtn: document.getElementById("redoBtn"),
      resetBtn: document.getElementById("resetBtn"),
      historyList: document.getElementById("historyList")
    };

    // Initialize state from DEFAULT_CONFIG in js/constants.js
    const state = {
      mode: DEFAULT_CONFIG.mode,
      showMemory: DEFAULT_CONFIG.showMemory,
      showRanks: DEFAULT_CONFIG.showRanks,
      rankFormula: DEFAULT_CONFIG.defaultFormula,
      showCSnippet: DEFAULT_CONFIG.showCSnippet,
      allowDuplicates: false,
      initialNodes: [],
      initialDisorder: 0,
      minVal: 0,
      maxVal: 1,
      minCustomRank: 0,
      maxCustomRank: 1,
      history: [],
      currentIndex: 0,
      hoveredOp: null,
      bannerDismissed: false,
      sequence: [],
      seqCursor: 0,
      playTimer: null
    };

    // Sync UI checkboxes and inputs to DEFAULT_CONFIG on startup
    dom.modeSelect.value = state.mode;
    dom.toggleMemory.checked = state.showMemory;
    dom.toggleRanks.checked = state.showRanks;
    dom.rankFormulaInput.value = state.rankFormula;
    dom.rankFormulaBar.classList.toggle("hidden", !state.showRanks);
    dom.toggleCSnippet.checked = state.showCSnippet;

    const renderer = createRenderer(dom);

    function stopAutoPlay() {
      if (state.playTimer) {
        clearInterval(state.playTimer);
        state.playTimer = null;
        dom.seqPlayBtn.textContent = "Play";
      }
    }

    function switchLeftTab(tabName) {
      const isManual = tabName === "manual";
      dom.tabManual.classList.toggle("hidden", !isManual);
      dom.tabSequence.classList.toggle("hidden", isManual);

      document.querySelectorAll(".tab-btn").forEach((btn) => {
        const active = btn.dataset.tab === tabName;
        btn.classList.toggle("active", active);
        btn.setAttribute("aria-selected", String(active));
      });
    }

    function syncSequenceUi() {
      const currEntry = state.history[state.currentIndex];
      if (state.sequence.length === 0) {
        state.seqCursor = 0;
        dom.seqPrevBtn.disabled = true;
        dom.seqNextBtn.disabled = true;
        dom.seqPlayBtn.disabled = true;
        dom.seqRunAllBtn.disabled = true;
        dom.seqStatus.textContent = "No sequence loaded.";
        return;
      }

      state.seqCursor = typeof currEntry.seqStep === "number" ? currEntry.seqStep : 0;
      dom.seqPrevBtn.disabled = state.seqCursor <= 0 || state.currentIndex <= 0;
      dom.seqNextBtn.disabled = state.seqCursor >= state.sequence.length;
      dom.seqPlayBtn.disabled = state.seqCursor >= state.sequence.length;
      dom.seqRunAllBtn.disabled = state.seqCursor >= state.sequence.length;

      const lastOp = state.seqCursor > 0 ? ` (last: ${state.sequence[state.seqCursor - 1]})` : "";
      dom.seqStatus.textContent = `Sequence Step ${state.seqCursor} / ${state.sequence.length}${lastOp}`;
    }

    function setHistoryIndex(index) {
      stopAutoPlay();
      state.currentIndex = Math.max(0, Math.min(index, state.history.length - 1));
      syncSequenceUi();
      renderer.renderAll(state, setHistoryIndex);
    }

    function resetToInit() {
      stopAutoPlay();
      renderer.resetHistoryCache();
      state.history = [state.history[0]];
      state.currentIndex = 0;
      state.seqCursor = 0;
      state.bannerDismissed = false;
      syncSequenceUi();
      renderer.renderAll(state, setHistoryIndex);
    }

    function initializeSimulation(values) {
      stopAutoPlay();
      renderer.resetHistoryCache();

      const nodes = createNodes(values, state.rankFormula);
      const bounds = applyRankFormula(nodes, state.rankFormula);

      state.initialNodes = nodes;
      state.initialDisorder = computeDisorder(nodes, []);
      state.minVal = Math.min(...values);
      state.maxVal = Math.max(...values);
      state.minCustomRank = bounds.error ? 0 : bounds.minRank;
      state.maxCustomRank = bounds.error ? 1 : bounds.maxRank;
      state.history = [
        {
          op: "INIT",
          stackA: [...nodes],
          stackB: [],
          isNoOp: false,
          movedIds: [],
          seqStep: 0
        }
      ];
      state.currentIndex = 0;
      state.bannerDismissed = false;
      state.sequence = [];
      state.seqCursor = 0;

      syncSequenceUi();
      renderer.renderAll(state, setHistoryIndex);
    }

    /**
     * Evaluates a user formula across all existing nodes without resetting
     * stack positions or operation history.
     */
    function handleApplyRankFormula() {
      const raw = dom.rankFormulaInput.value;
      const res = applyRankFormula(state.initialNodes, raw);
      if (res.error) {
        dom.formulaError.textContent = res.error;
        dom.formulaError.classList.add("visible");
        return;
      }
      dom.formulaError.classList.remove("visible");
      state.rankFormula = raw.trim();
      state.minCustomRank = res.minRank;
      state.maxCustomRank = res.maxRank;
      renderer.renderAll(state, setHistoryIndex);
    }

    function recordOperation(op, seqStep) {
      const curr = state.history[state.currentIndex];
      const result = applyOp({ stackA: curr.stackA, stackB: curr.stackB }, op);

      if (state.currentIndex < state.history.length - 1) {
        renderer.resetHistoryCache();
        state.history = state.history.slice(0, state.currentIndex + 1);
      }

      state.history.push({
        op,
        stackA: result.stackA,
        stackB: result.stackB,
        isNoOp: !result.changed,
        movedIds: result.moved,
        seqStep
      });
      state.currentIndex++;
      state.bannerDismissed = false;
    }

    function handleManualOperation(op) {
      stopAutoPlay();
      if (state.sequence.length > 0) {
        state.sequence = [];
      }
      recordOperation(op, null);
      syncSequenceUi();
      renderer.renderAll(state, setHistoryIndex);
    }

    function stepSequenceForward() {
      if (state.seqCursor >= state.sequence.length) {
        stopAutoPlay();
        return;
      }
      const op = state.sequence[state.seqCursor];
      const nextStep = state.seqCursor + 1;

      const nextEntry = state.history[state.currentIndex + 1];
      if (nextEntry && nextEntry.op === op && nextEntry.seqStep === nextStep) {
        state.currentIndex++;
      } else {
        recordOperation(op, nextStep);
      }
      syncSequenceUi();
      renderer.renderAll(state, setHistoryIndex);
    }

    function stepSequenceBackward() {
      stopAutoPlay();
      if (state.seqCursor <= 0 || state.currentIndex <= 0) return;
      setHistoryIndex(state.currentIndex - 1);
    }

    function runAllSequence() {
      stopAutoPlay();
      if (state.seqCursor >= state.sequence.length) return;

      if (state.currentIndex < state.history.length - 1) {
        renderer.resetHistoryCache();
        state.history = state.history.slice(0, state.currentIndex + 1);
      }

      let curr = state.history[state.currentIndex];
      for (let i = state.seqCursor; i < state.sequence.length; i++) {
        const op = state.sequence[i];
        const res = applyOp({ stackA: curr.stackA, stackB: curr.stackB }, op);
        const entry = {
          op,
          stackA: res.stackA,
          stackB: res.stackB,
          isNoOp: !res.changed,
          movedIds: i === state.sequence.length - 1 ? res.moved : [],
          seqStep: i + 1
        };
        state.history.push(entry);
        curr = entry;
      }

      state.currentIndex = state.history.length - 1;
      state.bannerDismissed = false;
      syncSequenceUi();
      renderer.renderAll(state, setHistoryIndex);
    }

    // Top Header Toggles & Mode Selector
    dom.toggleMemory.addEventListener("change", (e) => {
      state.showMemory = e.target.checked;
      renderer.renderAll(state, setHistoryIndex);
    });

    dom.toggleRanks.addEventListener("change", (e) => {
      state.showRanks = e.target.checked;
      dom.rankFormulaBar.classList.toggle("hidden", !state.showRanks);
      renderer.renderAll(state, setHistoryIndex);
    });

    dom.toggleCSnippet.addEventListener("change", (e) => {
      state.showCSnippet = e.target.checked;
      renderer.applyHoverPreview(state, state.hoveredOp);
    });

    dom.modeSelect.addEventListener("change", (e) => {
      state.mode = e.target.value;
      renderer.renderAll(state, setHistoryIndex);
    });

    // Custom Rank Formula Controls
    dom.applyFormulaBtn.addEventListener("click", handleApplyRankFormula);
    dom.rankFormulaInput.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        handleApplyRankFormula();
      }
    });

    document.querySelectorAll(".formula-preset-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        dom.rankFormulaInput.value = btn.dataset.formula;
        handleApplyRankFormula();
      });
    });

    // Left-Panel Mode Tabs
    document.querySelectorAll(".tab-btn").forEach((btn) => {
      btn.addEventListener("click", () => switchLeftTab(btn.dataset.tab));
    });

    // Dataset Setup Drawer
    dom.toggleSetupBtn.addEventListener("click", () => {
      dom.setupDrawer.classList.toggle("collapsed");
    });

    dom.cancelSetupBtn.addEventListener("click", () => {
      dom.setupDrawer.classList.add("collapsed");
    });

    document.querySelectorAll(".preset-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        const count = Number(btn.dataset.count);
        dom.numbersInput.value = generateRandomValues(count).join(" ");
        dom.inputError.classList.remove("visible");
      });
    });

    dom.initBtn.addEventListener("click", () => {
      const allowDups = dom.allowDuplicates.checked;
      const parsed = parseAndValidateNumbers(dom.numbersInput.value, allowDups);
      if (parsed.error) {
        dom.inputError.textContent = parsed.error;
        dom.inputError.classList.add("visible");
        return;
      }
      dom.inputError.classList.remove("visible");
      state.allowDuplicates = allowDups;
      initializeSimulation(parsed.values);
      dom.setupDrawer.classList.add("collapsed");
    });

    // Operation Buttons + Lightweight Hover/Focus Preview
    document.querySelectorAll(".op-btn").forEach((btn) => {
      const op = btn.dataset.op;
      btn.addEventListener("click", () => handleManualOperation(op));

      const showPreview = () => {
        state.hoveredOp = op;
        renderer.applyHoverPreview(state, op);
      };
      const hidePreview = () => {
        if (state.hoveredOp === op) {
          state.hoveredOp = null;
          renderer.applyHoverPreview(state, null);
        }
      };

      btn.addEventListener("mouseenter", showPreview);
      btn.addEventListener("mouseleave", hidePreview);
      btn.addEventListener("focus", showPreview);
      btn.addEventListener("blur", hidePreview);
    });

    // History & Banner Controls
    dom.undoBtn.addEventListener("click", () => {
      if (state.currentIndex > 0) setHistoryIndex(state.currentIndex - 1);
    });

    dom.redoBtn.addEventListener("click", () => {
      if (state.currentIndex < state.history.length - 1) setHistoryIndex(state.currentIndex + 1);
    });

    dom.resetBtn.addEventListener("click", resetToInit);
    dom.bannerResetSameBtn.addEventListener("click", resetToInit);

    dom.bannerNewValuesBtn.addEventListener("click", () => {
      dom.setupDrawer.classList.remove("collapsed");
      dom.numbersInput.focus();
    });

    dom.bannerDismissBtn.addEventListener("click", () => {
      state.bannerDismissed = true;
      renderer.renderAll(state, setHistoryIndex);
    });

    // Paste-Sequence Debugger Controls
    dom.loadSeqBtn.addEventListener("click", () => {
      stopAutoPlay();
      dom.seqError.classList.remove("visible");
      const parsed = parseAndValidateSequence(dom.pasteSeqInput.value);
      if (parsed.error) {
        dom.seqError.textContent = parsed.error;
        dom.seqError.classList.add("visible");
        return;
      }
      state.sequence = parsed.ops;
      resetToInit();
    });

    dom.seqNextBtn.addEventListener("click", stepSequenceForward);
    dom.seqPrevBtn.addEventListener("click", stepSequenceBackward);
    dom.seqRunAllBtn.addEventListener("click", runAllSequence);

    dom.seqPlayBtn.addEventListener("click", () => {
      if (state.playTimer) {
        stopAutoPlay();
        return;
      }
      dom.seqPlayBtn.textContent = "Pause";
      state.playTimer = setInterval(() => {
        if (state.seqCursor >= state.sequence.length) {
          stopAutoPlay();
        } else {
          stepSequenceForward();
        }
      }, 260);
    });

    // Keyboard Shortcuts (ignored while typing inside inputs/textareas)
    document.addEventListener("keydown", (e) => {
      const active = document.activeElement;
      const tag = active ? active.tagName : "";
      const isTyping = tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || Boolean(active?.isContentEditable);

      if (isTyping) return;

      if ((e.ctrlKey || e.metaKey) && e.code === "KeyZ" && !e.shiftKey) {
        e.preventDefault();
        if (state.currentIndex > 0) setHistoryIndex(state.currentIndex - 1);
        return;
      }

      if ((e.ctrlKey || e.metaKey) && (e.code === "KeyY" || (e.code === "KeyZ" && e.shiftKey))) {
        e.preventDefault();
        if (state.currentIndex < state.history.length - 1) setHistoryIndex(state.currentIndex + 1);
        return;
      }

      if (e.code === "ArrowLeft") {
        e.preventDefault();
        if (state.sequence.length > 0 && state.seqCursor > 0) {
          stepSequenceBackward();
        } else if (state.currentIndex > 0) {
          setHistoryIndex(state.currentIndex - 1);
        }
      } else if (e.code === "ArrowRight") {
        e.preventDefault();
        if (state.sequence.length > 0 && state.seqCursor < state.sequence.length) {
          stepSequenceForward();
        } else if (state.currentIndex < state.history.length - 1) {
          setHistoryIndex(state.currentIndex + 1);
        }
      }
    });

    const initialParsed = parseAndValidateNumbers(dom.numbersInput.value, false);
    initializeSimulation(initialParsed.values);
  }

  if (typeof document !== "undefined") {
    bootApp();
  }

  const exported = { bootApp };
  Object.assign(PSV, exported);
  if (typeof module !== "undefined" && module.exports) {
    module.exports = exported;
  }
})(typeof globalThis !== "undefined" ? globalThis : this);
