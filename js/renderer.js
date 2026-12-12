(function (root) {
  "use strict";

  const PSV = root.PSV || (root.PSV = {});
  const Constants = typeof require === "function" ? require("./constants.js") : PSV;
  const Adapters = typeof require === "function" ? require("./adapters.js") : PSV;
  const Engine = typeof require === "function" ? require("./engine.js") : PSV;

  const { OP_DESCRIPTIONS } = Constants;
  const { MODE_ADAPTERS } = Adapters;
  const { applyOp, computeDisorder, isStackSorted, getBenchmarkText } = Engine;

  const SVG_NS = "http://www.w3.org/2000/svg";

    /**
   * Deterministically translates an execution trace into a hardcoded
   * pseudo-code sequence with run-length loop folding and a clear disclaimer.
   */
  function reconstructPseudoCode(historySlice) {
    const disclaimerLines = [
      `// =========================================================================`,
      `// DISCLAIMER: HARDCODED TRACE ONLY — DO NOT USE DIRECTLY IN ANY PROJECT.`,
      `// This pseudo-code is generated strictly from your previous steps and`,
      `// ONLY works for the exact values and steps you used previously.`,
      `// =========================================================================`
    ];

    if (!Array.isArray(historySlice) || historySlice.length === 0) {
      return [
        ...disclaimerLines,
        `ALGORITHM user_push_swap(stack_a, stack_b):`,
        `    return`
      ].join("\n");
    }

    const initA = historySlice[0].stackA || [];
    const n = initA.length;
    const effectiveSteps = [];

    for (let i = 1; i < historySlice.length; i++) {
      const prev = historySlice[i - 1];
      const curr = historySlice[i];
      if (!curr.isNoOp) {
        effectiveSteps.push({
          op: curr.op,
          prevA: prev.stackA,
          prevB: prev.stackB
        });
      }
    }

    if (effectiveSteps.length === 0) {
      return [
        ...disclaimerLines,
        `ALGORITHM user_push_swap(stack_a, stack_b):`,
        `    // Input stack_a (N = ${n}) is already sorted in ascending order.`,
        `    if is_sorted(stack_a) and is_empty(stack_b):`,
        `        return`
      ].join("\n");
    }

    function inferGuard(step) {
      const { op, prevA, prevB } = step;
      const lenA = prevA.length;
      const lenB = prevB.length;

      if (op === "sa" && lenA >= 2 && prevA[0].baseRank > prevA[1].baseRank) {
        return "if stack_a[0] > stack_a[1]:";
      }
      if (op === "sb" && lenB >= 2 && prevB[0].baseRank < prevB[1].baseRank) {
        return "if stack_b[0] < stack_b[1]:";
      }
      if (op === "ra" && lenA >= 2) {
        const maxRankA = Math.max(...prevA.map((node) => node.baseRank));
        if (prevA[0].baseRank === maxRankA) {
          return "if stack_a[0] == max(stack_a):";
        }
        if (prevA[0].baseRank > prevA[lenA - 1].baseRank) {
          return "if stack_a[0] > last(stack_a):";
        }
      }
      if (op === "rra" && lenA >= 2) {
        const minRankA = Math.min(...prevA.map((node) => node.baseRank));
        if (prevA[lenA - 1].baseRank === minRankA) {
          return "if last(stack_a) == min(stack_a):";
        }
        if (prevA[lenA - 1].baseRank < prevA[0].baseRank) {
          return "if last(stack_a) < stack_a[0]:";
        }
      }
      if (op === "pb" && lenA >= 1) {
        const minRankA = Math.min(...prevA.map((node) => node.baseRank));
        if (prevA[0].baseRank === minRankA) {
          return "if stack_a[0] == min(stack_a):";
        }
      }
      if (op === "pa" && lenB >= 1) {
        const maxRankB = Math.max(...prevB.map((node) => node.baseRank));
        if (prevB[0].baseRank === maxRankB) {
          return "if stack_b[0] == max(stack_b):";
        }
      }
      return null;
    }

    // Fold consecutive identical operations into repeat loops
    const blocks = [];
    let idx = 0;
    while (idx < effectiveSteps.length) {
      const currentOp = effectiveSteps[idx].op;
      let count = 1;
      while (idx + count < effectiveSteps.length && effectiveSteps[idx + count].op === currentOp) {
        count++;
      }
      blocks.push({
        op: currentOp,
        count,
        guard: count === 1 ? inferGuard(effectiveSteps[idx]) : null
      });
      idx += count;
    }

    // Group blocks into macro phases (pushing to B vs sorting A vs merging back)
    const phases = [];
    let currentPhase = null;
    blocks.forEach((blk) => {
      let phaseType = "Stack A Reordering";
      if (blk.op === "pb") {
        phaseType = "Partition / Push to Stack B";
      } else if (blk.op === "pa") {
        phaseType = "Merge / Push Back to Stack A";
      } else if (currentPhase && currentPhase.title === "Partition / Push to Stack B" && (blk.op === "rb" || blk.op === "rrb" || blk.op === "sb")) {
        phaseType = "Partition / Push to Stack B";
      } else if (currentPhase && currentPhase.title === "Merge / Push Back to Stack A" && (blk.op === "rb" || blk.op === "rrb" || blk.op === "ra" || blk.op === "rra")) {
        phaseType = "Merge / Push Back to Stack A";
      }

      if (!currentPhase || currentPhase.title !== phaseType) {
        currentPhase = { title: phaseType, blocks: [] };
        phases.push(currentPhase);
      }
      currentPhase.blocks.push(blk);
    });

    const lines = [
      ...disclaimerLines,
      `ALGORITHM user_push_swap(stack_a, stack_b):`,
      `    // Hardcoded trace reconstructed from ${effectiveSteps.length} effective steps (N = ${n})`,
      `    if is_sorted(stack_a) and is_empty(stack_b):`,
      `        return`,
      ``
    ];

    phases.forEach((phase, pIdx) => {
      lines.push(`    // Phase ${pIdx + 1}: ${phase.title}`);
      phase.blocks.forEach((blk) => {
        if (blk.count > 1) {
          lines.push(`    repeat ${blk.count} times:`);
          lines.push(`        ${blk.op}()`);
        } else if (blk.guard) {
          lines.push(`    ${blk.guard}`);
          lines.push(`        ${blk.op}()`);
        } else {
          lines.push(`    ${blk.op}()`);
        }
      });
      lines.push(``);
    });

    lines.push(`    return stack_a`);
    return lines.join("\n");
  }

  function createRenderer(dom) {
    let renderedHistoryCount = 0;
    let committedArrowHtml = "";
    let arrowHoldTimer = null;
    let arrowClearTimer = null;
    let celebrationTimer = null;

    function clearArrowTimers() {
      if (arrowHoldTimer) {
        clearTimeout(arrowHoldTimer);
        arrowHoldTimer = null;
      }
      if (arrowClearTimer) {
        clearTimeout(arrowClearTimer);
        arrowClearTimer = null;
      }
    }

    function clearMotionOverlay() {
      clearArrowTimers();
      committedArrowHtml = "";
      if (dom.motionOverlay) {
        dom.motionOverlay.classList.remove("fading");
        dom.motionOverlay.innerHTML = "";
      }
    }

    /**
     * Triggers a peripheral viewport vignette flash ("bullet-hit" red on NO-OP,
     * celebration green when Stack A reaches sorted order).
     */
    function triggerScreenFlash(type) {
      const el = dom.screenFlashOverlay;
      if (!el) return;
      el.classList.remove("flash-noop", "flash-sorted");
      void el.offsetWidth;
      if (type === "noop") {
        el.classList.add("flash-noop");
      } else if (type === "sorted") {
        el.classList.add("flash-sorted");
      }
    }

    /**
     * Triggers a mini celebratory particle burst and panel pop animation
     * whenever the list reaches sorted order (including sorted initialization).
     */
    function triggerCelebration() {
      triggerScreenFlash("sorted");

      [dom.sortedBanner, dom.historyPanel].forEach((panel) => {
        if (!panel) return;
        panel.classList.remove("celebrate-pop");
        void panel.offsetWidth;
        panel.classList.add("celebrate-pop");
      });

      const layer = dom.celebrationLayer;
      if (!layer) return;

      if (celebrationTimer) {
        clearTimeout(celebrationTimer);
        celebrationTimer = null;
      }
      layer.innerHTML = "";

      const palette = ["#15803d", "#22c55e", "#0891b2", "#2563eb", "#eab308", "#7c3aed"];
      const particleCount = 28;
      for (let i = 0; i < particleCount; i++) {
        const piece = document.createElement("span");
        piece.className = "confetti-piece";
        const angle = (Math.PI * 2 * i) / particleCount + (Math.random() - 0.5) * 0.25;
        const radius = 90 + Math.random() * 190;
        const dx = Math.round(Math.cos(angle) * radius);
        const dy = Math.round(Math.sin(angle) * radius * 0.75 + 95);
        const rot = Math.round((Math.random() - 0.5) * 720);
        const delay = (Math.random() * 0.14).toFixed(2);

        piece.style.backgroundColor = palette[i % palette.length];
        piece.style.setProperty("--dx", `${dx}px`);
        piece.style.setProperty("--dy", `${dy}px`);
        piece.style.setProperty("--rot", `${rot}deg`);
        piece.style.setProperty("--delay", `${delay}s`);
        layer.appendChild(piece);
      }

      celebrationTimer = setTimeout(() => {
        layer.innerHTML = "";
        celebrationTimer = null;
      }, 1650);
    }

    /**
     * Computes Kyle Loudon-style curved Bezier arrow descriptors showing
     * where affected nodes move for a given push_swap operation.
     */
    function buildMotionArrows(state, op) {
      if (!op || !dom.stacksContainer) return [];
      const curr = state.history[state.currentIndex];
      const containerRect = dom.stacksContainer.getBoundingClientRect();

      function getNodeBox(stackKey, index) {
        const listEl = stackKey === "A" ? dom.stackAList : dom.stackBList;
        const cards = listEl.querySelectorAll(".node-card");
        if (cards[index]) {
          const r = cards[index].getBoundingClientRect();
          return {
            left: r.left - containerRect.left,
            right: r.right - containerRect.left,
            top: r.top - containerRect.top,
            bottom: r.bottom - containerRect.top,
            midY: (r.top + r.bottom) / 2 - containerRect.top
          };
        }
        const lr = listEl.getBoundingClientRect();
        return {
          left: lr.left - containerRect.left + 14,
          right: lr.right - containerRect.left - 14,
          top: lr.top - containerRect.top + 14,
          bottom: lr.top - containerRect.top + 48,
          midY: lr.top - containerRect.top + 30
        };
      }

      const arrows = [];

      function addSwapArrows(stackKey, len) {
        if (len < 2) return;
        const c0 = getNodeBox(stackKey, 0);
        const c1 = getNodeBox(stackKey, 1);
        const edgeX = Math.max(c0.right, c1.right);

        arrows.push({
          d: `M ${edgeX - 8} ${c0.midY + 3} C ${edgeX + 24} ${c0.midY + 6}, ${edgeX + 24} ${c1.midY - 6}, ${edgeX - 8} ${c1.midY - 3}`,
          color: "#2563eb",
          dashed: false
        });
        arrows.push({
          d: `M ${edgeX - 24} ${c1.midY - 3} C ${edgeX - 48} ${c1.midY - 6}, ${edgeX - 48} ${c0.midY + 6}, ${edgeX - 24} ${c0.midY + 3}`,
          color: "#7c3aed",
          dashed: false
        });
      }

      function addRotateArrows(stackKey, len) {
        if (len < 2) return;
        const c0 = getNodeBox(stackKey, 0);
        const c1 = getNodeBox(stackKey, 1);
        const cLast = getNodeBox(stackKey, len - 1);
        const edgeX = Math.max(c0.right, cLast.right);

        arrows.push({
          d: `M ${edgeX - 8} ${c0.midY} C ${edgeX + 30} ${c0.midY + 14}, ${edgeX + 30} ${cLast.midY - 14}, ${edgeX - 8} ${cLast.midY}`,
          color: "#2563eb",
          dashed: false
        });
        arrows.push({
          d: `M ${edgeX - 24} ${c1.midY - 3} C ${edgeX - 44} ${c1.midY - 5}, ${edgeX - 44} ${c0.midY + 5}, ${edgeX - 24} ${c0.midY + 3}`,
          color: "#0891b2",
          dashed: true
        });
      }

      function addReverseRotateArrows(stackKey, len) {
        if (len < 2) return;
        const c0 = getNodeBox(stackKey, 0);
        const c1 = getNodeBox(stackKey, 1);
        const cLast = getNodeBox(stackKey, len - 1);
        const edgeX = Math.max(c0.right, cLast.right);

        arrows.push({
          d: `M ${edgeX - 8} ${cLast.midY} C ${edgeX + 30} ${cLast.midY - 14}, ${edgeX + 30} ${c0.midY + 14}, ${edgeX - 8} ${c0.midY}`,
          color: "#7c3aed",
          dashed: false
        });
        arrows.push({
          d: `M ${edgeX - 24} ${c0.midY + 3} C ${edgeX - 44} ${c0.midY + 5}, ${edgeX - 44} ${c1.midY - 5}, ${edgeX - 24} ${c1.midY - 3}`,
          color: "#0891b2",
          dashed: true
        });
      }

      if (op === "sa" || op === "ss") addSwapArrows("A", curr.stackA.length);
      if (op === "sb" || op === "ss") addSwapArrows("B", curr.stackB.length);

      if (op === "pb" && curr.stackA.length >= 1) {
        const a0 = getNodeBox("A", 0);
        const b0 = getNodeBox("B", 0);
        const archY = Math.min(a0.midY, b0.midY) - 26;
        arrows.push({
          d: `M ${a0.right - 4} ${a0.midY} C ${a0.right + 28} ${archY}, ${b0.left - 28} ${archY}, ${b0.left + 4} ${b0.midY}`,
          color: "#b45309",
          dashed: false
        });
      }

      if (op === "pa" && curr.stackB.length >= 1) {
        const b0 = getNodeBox("B", 0);
        const a0 = getNodeBox("A", 0);
        const archY = Math.min(a0.midY, b0.midY) - 26;
        arrows.push({
          d: `M ${b0.left + 4} ${b0.midY} C ${b0.left - 28} ${archY}, ${a0.right + 28} ${archY}, ${a0.right - 4} ${a0.midY}`,
          color: "#0891b2",
          dashed: false
        });
      }

      if (op === "ra" || op === "rr") addRotateArrows("A", curr.stackA.length);
      if (op === "rb" || op === "rr") addRotateArrows("B", curr.stackB.length);
      if (op === "rra" || op === "rrr") addReverseRotateArrows("A", curr.stackA.length);
      if (op === "rrb" || op === "rrr") addReverseRotateArrows("B", curr.stackB.length);

      return arrows;
    }

    function renderArrowsToOverlay(arrows) {
      const svg = dom.motionOverlay;
      if (!svg) return;
      svg.classList.remove("fading");
      svg.innerHTML = "";

      if (arrows.length === 0) return;

      const defs = document.createElementNS(SVG_NS, "defs");
      const colors = ["#2563eb", "#7c3aed", "#0891b2", "#b45309"];
      colors.forEach((hex) => {
        const marker = document.createElementNS(SVG_NS, "marker");
        marker.setAttribute("id", `arrow-${hex.slice(1)}`);
        marker.setAttribute("viewBox", "0 0 10 10");
        marker.setAttribute("refX", "8");
        marker.setAttribute("refY", "5");
        marker.setAttribute("markerWidth", "6.5");
        marker.setAttribute("markerHeight", "6.5");
        marker.setAttribute("orient", "auto-start-reverse");

        // Open V-shaped line arrowhead (not a filled triangle)
        const chevron = document.createElementNS(SVG_NS, "path");
        chevron.setAttribute("d", "M 1.5 1.5 L 8.5 5 L 1.5 8.5");
        chevron.setAttribute("fill", "none");
        chevron.setAttribute("stroke", hex);
        chevron.setAttribute("stroke-width", "1.85");
        chevron.setAttribute("stroke-linecap", "round");
        chevron.setAttribute("stroke-linejoin", "round");
        marker.appendChild(chevron);
        defs.appendChild(marker);
      });
      svg.appendChild(defs);

      arrows.forEach((arrow) => {
        const halo = document.createElementNS(SVG_NS, "path");
        halo.setAttribute("d", arrow.d);
        halo.setAttribute("fill", "none");
        halo.setAttribute("stroke", "rgba(255, 255, 255, 0.85)");
        halo.setAttribute("stroke-width", "4.5");
        halo.setAttribute("stroke-linecap", "round");
        svg.appendChild(halo);

        const path = document.createElementNS(SVG_NS, "path");
        path.setAttribute("d", arrow.d);
        path.setAttribute("fill", "none");
        path.setAttribute("stroke", arrow.color);
        path.setAttribute("stroke-width", "2.25");
        path.setAttribute("stroke-linecap", "round");
        if (arrow.dashed) {
          path.setAttribute("stroke-dasharray", "4 3");
        }
        path.setAttribute("marker-end", `url(#arrow-${arrow.color.slice(1)})`);
        svg.appendChild(path);
      });
    }

    function capturePendingArrows(state, op) {
      const arrows = buildMotionArrows(state, op);
      renderArrowsToOverlay(arrows);
      committedArrowHtml = dom.motionOverlay ? dom.motionOverlay.innerHTML : "";
    }

    function commitPendingArrows() {
      const svg = dom.motionOverlay;
      if (!svg || !committedArrowHtml) return;
      clearArrowTimers();
      svg.classList.remove("fading");
      svg.innerHTML = committedArrowHtml;

      arrowHoldTimer = setTimeout(() => {
        svg.classList.add("fading");
        arrowClearTimer = setTimeout(() => {
          clearMotionOverlay();
        }, 850);
      }, 1700);
    }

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
        if (!arrowHoldTimer) {
          clearMotionOverlay();
        }
        return;
      }

      clearArrowTimers();
      renderArrowsToOverlay(buildMotionArrows(state, hoveredOp));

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

      // Strong sorted signals apply both when sorted via operations AND when initialized already sorted
      const isSortedState = sorted && curr.stackA.length > 0;
      if (dom.historyPanel) {
        dom.historyPanel.classList.toggle("is-sorted", isSortedState);
      }
      if (dom.historySortedNote) {
        dom.historySortedNote.classList.toggle("hidden", !isSortedState);
        if (isSortedState && dom.historySortedText) {
          dom.historySortedText.textContent =
            totalOps === 0 ? "List is already sorted!" : `List is sorted (${totalOps} ops)!`;
        }
      }

      const benchmarkText = getBenchmarkText(state.initialNodes.length, totalOps);
      if (benchmarkText === null) {
        dom.benchmarkMetric.classList.add("hidden");
      } else {
        dom.benchmarkMetric.classList.remove("hidden");
        dom.metricBenchmark.textContent = benchmarkText;
      }

      if (isSortedState && !state.bannerDismissed) {
        dom.sortedSummaryText.textContent =
          totalOps === 0
            ? "Initialized already sorted (0 operations)."
            : `Completed in ${totalOps} operations (initial disorder: ${state.initialDisorder.toFixed(1)}%).`;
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
      resetHistoryCache,
      triggerScreenFlash,
      triggerCelebration,
      capturePendingArrows,
      commitPendingArrows,
      clearMotionOverlay
    };
  }

  const exported = { createRenderer, reconstructPseudoCode };
  Object.assign(PSV, exported);
  if (typeof module !== "undefined" && module.exports) {
    module.exports = exported;
  }
})(typeof globalThis !== "undefined" ? globalThis : this);
