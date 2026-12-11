(function (root) {
  "use strict";

  const PSV = root.PSV || (root.PSV = {});
  const Constants = typeof require === "function" ? require("./constants.js") : PSV;
  const Adapters = typeof require === "function" ? require("./adapters.js") : PSV;
  const Engine = typeof require === "function" ? require("./engine.js") : PSV;

  const { OP_DESCRIPTIONS } = Constants;
  const { MODE_ADAPTERS } = Adapters;
  const { applyOp, computeDisorder, isStackSorted, getBenchmarkText } = Engine;

  function createRenderer(dom) {
    let renderedHistoryCount = 0;

    function renderPointerBoxes(adapter, stack, stackKey, container, showMemory) {
      container.innerHTML = "";
      if (!showMemory) {
        container.classList.add("hidden");
        return;
      }
      container.classList.remove("hidden");

      const boxes = adapter.getPointerBoxes(stack, stackKey);
      boxes.forEach((box) => {
        const row = document.createElement("div");
        row.className = "ptr-row";
        row.dataset.ptrKey = box.ptrKey;
        row.title = box.tooltip;

        const nameSpan = document.createElement("span");
        nameSpan.className = "ptr-name";
        nameSpan.textContent = box.name;

        const valSpan = document.createElement("span");
        valSpan.className = "ptr-val" + (box.isNull ? " null" : "");
        valSpan.textContent = box.value;

        row.appendChild(nameSpan);
        row.appendChild(valSpan);
        container.appendChild(row);
      });
    }

    function renderStackNodes(adapter, stack, stackKey, container, state, movedSet) {
      container.innerHTML = "";
      if (stack.length === 0) {
        const empty = document.createElement("div");
        empty.className = "empty-stack";
        empty.textContent = adapter.isArray ? "[ Empty Array: size = 0 ]" : "[ Empty List: head = NULL ]";
        container.appendChild(empty);
        return;
      }

      const valSpanRange = state.maxVal - state.minVal;
      const rankSpanRange = state.maxCustomRank - state.minCustomRank;

      stack.forEach((node, index) => {
        const info = adapter.getNodeDisplay(stack, index, stackKey);
        const card = document.createElement("div");
        card.className = "node-card";
        card.dataset.nodeId = node.id;

        if (info.isHead) card.classList.add("is-head");
        if (info.isTail) card.classList.add("is-tail");
        if (movedSet.has(node.id)) card.classList.add("just-moved");

        const topDiv = document.createElement("div");
        topDiv.className = "node-top";

        const mainDiv = document.createElement("div");
        mainDiv.className = "node-main";

        const idxSpan = document.createElement("span");
        idxSpan.className = "node-idx";
        idxSpan.textContent = `[${index}]`;

        // Always keep the primary integer value visible even when ranking is enabled
        const valSpan = document.createElement("span");
        valSpan.className = "node-value";
        valSpan.textContent = String(node.value);
        valSpan.title = state.showRanks
          ? `Raw value: ${node.value} | Formula (${state.rankFormula}): ${node.customRank} | Sorted index: ${node.baseRank}`
          : `Raw integer value: ${node.value}`;

        mainDiv.appendChild(idxSpan);
        mainDiv.appendChild(valSpan);

        const badgesDiv = document.createElement("div");
        badgesDiv.className = "node-badges";

        if (info.isHead) {
          const b = document.createElement("span");
          b.className = "badge badge-head";
          b.textContent = "HEAD";
          badgesDiv.appendChild(b);
        }
        if (info.isTail) {
          const b = document.createElement("span");
          b.className = "badge badge-tail";
          b.textContent = "TAIL";
          badgesDiv.appendChild(b);
        }
        if (state.showMemory) {
          const b = document.createElement("span");
          b.className = "badge badge-addr";
          b.textContent = info.addrBadge;
          badgesDiv.appendChild(b);
        }

        topDiv.appendChild(mainDiv);
        topDiv.appendChild(badgesDiv);
        card.appendChild(topDiv);

        // Scale bar width by rank when Custom Ranks is enabled, or by raw value otherwise
        let ratio = 0.5;
        if (state.showRanks) {
          ratio = rankSpanRange > 0 ? (node.customRank - state.minCustomRank) / rankSpanRange : 0.5;
        } else {
          ratio = valSpanRange > 0 ? (node.value - state.minVal) / valSpanRange : 0.5;
        }
        const pct = Math.round(ratio * 85 + 15);

        const barWrap = document.createElement("div");
        barWrap.className = "value-bar-wrap";
        const barFill = document.createElement("div");
        barFill.className = "value-bar-fill";
        barFill.style.setProperty("--bar-width", `${pct}%`);
        barWrap.appendChild(barFill);
        card.appendChild(barWrap);

        // Render second struct field row when rank display or pointer fields are active
        const hasPointerFields = state.showMemory && info.fields.length > 0;
        if (state.showRanks || hasPointerFields) {
          const ptrsDiv = document.createElement("div");
          ptrsDiv.className = "node-ptrs";

          if (state.showRanks) {
            const rankFieldDiv = document.createElement("div");
            rankFieldDiv.className = "ptr-field rank-field";
            rankFieldDiv.title = `Formula (${state.rankFormula}) = ${node.customRank} | Sorted index (0..N-1): ${node.baseRank}`;
            rankFieldDiv.textContent = "rank: ";

            const rankSpanVal = document.createElement("span");
            rankSpanVal.textContent = String(node.customRank);
            rankFieldDiv.appendChild(rankSpanVal);
            ptrsDiv.appendChild(rankFieldDiv);
          }

          if (hasPointerFields) {
            info.fields.forEach((f) => {
              const fieldDiv = document.createElement("div");
              fieldDiv.className = "ptr-field" + (f.isLoop ? " loop-link" : "");
              fieldDiv.dataset.nodeId = node.id;
              fieldDiv.dataset.field = f.name;
              fieldDiv.textContent = `${f.name}: `;

              const spanVal = document.createElement("span");
              spanVal.textContent = f.value;
              fieldDiv.appendChild(spanVal);
              ptrsDiv.appendChild(fieldDiv);
            });
          }

          card.appendChild(ptrsDiv);
        }

        container.appendChild(card);
      });
    }

    function syncHistory(state, onSelectHistoryIndex) {
      const total = state.history.length;
      if (renderedHistoryCount > total) {
        dom.historyList.innerHTML = "";
        renderedHistoryCount = 0;
      }

      for (let i = renderedHistoryCount; i < total; i++) {
        const entry = state.history[i];
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "hist-item";
        btn.dataset.index = String(i);
        if (entry.isNoOp) btn.classList.add("noop");

        const label = document.createElement("span");
        label.textContent = i === 0 ? "0. INIT" : `${i}. ${entry.op}`;
        btn.appendChild(label);

        if (entry.isNoOp) {
          const tag = document.createElement("span");
          tag.className = "noop-tag";
          tag.textContent = "NO-OP";
          btn.appendChild(tag);
        }

        btn.addEventListener("click", () => onSelectHistoryIndex(i));
        dom.historyList.appendChild(btn);
      }
      renderedHistoryCount = total;

      const items = dom.historyList.children;
      for (let i = 0; i < items.length; i++) {
        const item = items[i];
        item.classList.toggle("active", i === state.currentIndex);
        item.classList.toggle("future", i > state.currentIndex);
      }

      dom.historyCursorLabel.textContent = `${state.currentIndex} / ${total - 1}`;
      dom.undoBtn.disabled = state.currentIndex <= 0;
      dom.redoBtn.disabled = state.currentIndex >= total - 1;

      const activeEl = items[state.currentIndex];
      if (activeEl) {
        activeEl.scrollIntoView({ block: "nearest" });
      }
    }

    /**
     * Lightweight hover/focus preview update: toggles .will-change classes
     * without re-rendering stack DOM cards or resetting scroll positions.
     */
    function applyHoverPreview(state, hoveredOp) {
      const adapter = MODE_ADAPTERS[state.mode];
      const curr = state.history[state.currentIndex];

      document.querySelectorAll(".will-change").forEach((el) => {
        el.classList.remove("will-change");
      });

      dom.previewModeBadge.textContent = adapter.id;
      dom.previewWrites.innerHTML = "";
      dom.previewOpCode.classList.toggle("hidden", !state.showCSnippet);

      if (!hoveredOp) {
        dom.previewOpTitle.textContent = "Hover or focus an operation";
        dom.previewOpDesc.textContent =
          "Hover or focus an operation button to highlight modified pointers and inspect exact address writes.";
        dom.previewOpCode.textContent = "// Waiting for operation focus...";
        return;
      }

      const nextStacks = applyOp({ stackA: curr.stackA, stackB: curr.stackB }, hoveredOp);
      const plan = adapter.planOperation(
        { stackA: curr.stackA, stackB: curr.stackB },
        nextStacks,
        hoveredOp
      );

      dom.previewOpTitle.textContent = `Instruction: ${hoveredOp}`;
      dom.previewOpDesc.textContent = OP_DESCRIPTIONS[hoveredOp] || "";
      dom.previewOpCode.textContent = plan.snippet;

      if (plan.writes.length === 0) {
        const noWrite = document.createElement("div");
        noWrite.textContent = "No pointer writes (NO-OP on current stack size).";
        dom.previewWrites.appendChild(noWrite);
        return;
      }

      plan.writes.forEach((w) => {
        const line = document.createElement("div");
        line.textContent = `${w.label}: ${w.oldValue} -> ${w.newValue}`;
        dom.previewWrites.appendChild(line);

        if (w.target === "ptr") {
          const ptrEl = document.querySelector(`.ptr-row[data-ptr-key="${w.stackKey}:${w.ptrName}"]`);
          if (ptrEl) ptrEl.classList.add("will-change");
        } else if (w.target === "node") {
          const cardEl = document.querySelector(`.node-card[data-node-id="${w.nodeId}"]`);
          if (cardEl) cardEl.classList.add("will-change");
          const fieldEl = document.querySelector(
            `.ptr-field[data-node-id="${w.nodeId}"][data-field="${w.field}"]`
          );
          if (fieldEl) fieldEl.classList.add("will-change");
        }
      });
    }

    function renderAll(state, onSelectHistoryIndex) {
      const adapter = MODE_ADAPTERS[state.mode];
      const curr = state.history[state.currentIndex];
      const unit = adapter.isArray ? "items" : "nodes";

      dom.canvasModeLabel.textContent = `Mode: ${adapter.label}`;
      dom.stackACount.textContent = `${curr.stackA.length} ${unit}`;
      dom.stackBCount.textContent = `${curr.stackB.length} ${unit}`;

      const movedSet = new Set(curr.movedIds || []);
      renderPointerBoxes(adapter, curr.stackA, "A", dom.stackAPtrs, state.showMemory);
      renderPointerBoxes(adapter, curr.stackB, "B", dom.stackBPtrs, state.showMemory);
      renderStackNodes(adapter, curr.stackA, "A", dom.stackAList, state, movedSet);
      renderStackNodes(adapter, curr.stackB, "B", dom.stackBList, state, movedSet);

      syncHistory(state, onSelectHistoryIndex);
      applyHoverPreview(state, state.hoveredOp);

      const activeOps = state.history.slice(1, state.currentIndex + 1);
      const totalOps = activeOps.length;
      const noOps = activeOps.filter((h) => h.isNoOp).length;
      const disorder = computeDisorder(curr.stackA, curr.stackB);
      const sorted = isStackSorted(curr.stackA, curr.stackB, state.allowDuplicates);

      dom.metricOps.textContent = String(totalOps);
      dom.metricNoOps.textContent = String(noOps);
      dom.metricDisorder.textContent = `${disorder.toFixed(1)}% (init: ${state.initialDisorder.toFixed(1)}%)`;
      dom.metricDisorder.className = "metric-val " + (disorder === 0 ? "good" : "warn");

      dom.metricStatus.textContent = sorted
        ? "SORTED"
        : curr.stackB.length > 0
          ? `Unsorted (${curr.stackB.length} in B)`
          : "Unsorted";
      dom.metricStatus.className = "metric-val " + (sorted ? "good" : "warn");

      const benchmarkText = getBenchmarkText(state.initialNodes.length, totalOps);
      if (benchmarkText === null) {
        dom.benchmarkMetric.classList.add("hidden");
      } else {
        dom.benchmarkMetric.classList.remove("hidden");
        dom.metricBenchmark.textContent = benchmarkText;
      }

      if (sorted && totalOps > 0 && !state.bannerDismissed) {
        dom.sortedSummaryText.textContent =
          `Completed in ${totalOps} operations (initial disorder: ${state.initialDisorder.toFixed(1)}%).`;
        dom.sortedBanner.classList.add("visible");
      } else {
        dom.sortedBanner.classList.remove("visible");
      }
    }

    function resetHistoryCache() {
      dom.historyList.innerHTML = "";
      renderedHistoryCount = 0;
    }

    return {
      renderAll,
      applyHoverPreview,
      resetHistoryCache
    };
  }

  const exported = { createRenderer };
  Object.assign(PSV, exported);
  if (typeof module !== "undefined" && module.exports) {
    module.exports = exported;
  }
})(typeof globalThis !== "undefined" ? globalThis : this);
