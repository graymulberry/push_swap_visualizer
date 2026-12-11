(function (root) {
  "use strict";

  const PSV = root.PSV || (root.PSV = {});
  const Constants = typeof require === "function" ? require("./constants.js") : PSV;
  const Validator = typeof require === "function" ? require("./validator.js") : PSV;

  const {
    HEAP_BASE_ADDR,
    HEAP_CHUNK_STRIDE,
    EVAL_BENCHMARK_SIZES,
    formatHex
  } = Constants;
  const { compileRankFormula } = Validator;

  function swapTop(arr) {
    if (arr.length < 2) return { next: arr, changed: false, moved: [] };
    const next = [arr[1], arr[0], ...arr.slice(2)];
    return { next, changed: true, moved: [arr[1].id, arr[0].id] };
  }

  function rotateUp(arr) {
    if (arr.length < 2) return { next: arr, changed: false, moved: [] };
    const next = [...arr.slice(1), arr[0]];
    return { next, changed: true, moved: [arr[0].id] };
  }

  function rotateDown(arr) {
    if (arr.length < 2) return { next: arr, changed: false, moved: [] };
    const last = arr[arr.length - 1];
    const next = [last, ...arr.slice(0, arr.length - 1)];
    return { next, changed: true, moved: [last.id] };
  }

  function pushTop(src, dst) {
    if (src.length === 0) {
      return { nextSrc: src, nextDst: dst, changed: false, moved: [] };
    }
    const top = src[0];
    return {
      nextSrc: src.slice(1),
      nextDst: [top, ...dst],
      changed: true,
      moved: [top.id]
    };
  }

  // Table-driven dispatch for all 11 valid push_swap instructions
  const OP_HANDLERS = {
    sa: ({ stackA, stackB }) => {
      const a = swapTop(stackA);
      return { stackA: a.next, stackB, changed: a.changed, moved: a.moved };
    },
    sb: ({ stackA, stackB }) => {
      const b = swapTop(stackB);
      return { stackA, stackB: b.next, changed: b.changed, moved: b.moved };
    },
    ss: ({ stackA, stackB }) => {
      const a = swapTop(stackA);
      const b = swapTop(stackB);
      return {
        stackA: a.next,
        stackB: b.next,
        changed: a.changed || b.changed,
        moved: [...a.moved, ...b.moved]
      };
    },
    pa: ({ stackA, stackB }) => {
      const p = pushTop(stackB, stackA);
      return { stackA: p.nextDst, stackB: p.nextSrc, changed: p.changed, moved: p.moved };
    },
    pb: ({ stackA, stackB }) => {
      const p = pushTop(stackA, stackB);
      return { stackA: p.nextSrc, stackB: p.nextDst, changed: p.changed, moved: p.moved };
    },
    ra: ({ stackA, stackB }) => {
      const a = rotateUp(stackA);
      return { stackA: a.next, stackB, changed: a.changed, moved: a.moved };
    },
    rb: ({ stackA, stackB }) => {
      const b = rotateUp(stackB);
      return { stackA, stackB: b.next, changed: b.changed, moved: b.moved };
    },
    rr: ({ stackA, stackB }) => {
      const a = rotateUp(stackA);
      const b = rotateUp(stackB);
      return {
        stackA: a.next,
        stackB: b.next,
        changed: a.changed || b.changed,
        moved: [...a.moved, ...b.moved]
      };
    },
    rra: ({ stackA, stackB }) => {
      const a = rotateDown(stackA);
      return { stackA: a.next, stackB, changed: a.changed, moved: a.moved };
    },
    rrb: ({ stackA, stackB }) => {
      const b = rotateDown(stackB);
      return { stackA, stackB: b.next, changed: b.changed, moved: b.moved };
    },
    rrr: ({ stackA, stackB }) => {
      const a = rotateDown(stackA);
      const b = rotateDown(stackB);
      return {
        stackA: a.next,
        stackB: b.next,
        changed: a.changed || b.changed,
        moved: [...a.moved, ...b.moved]
      };
    }
  };

  /**
   * Pure state transition: returns new stack arrays without mutating inputs.
   */
  function applyOp(stacks, op) {
    const handler = OP_HANDLERS[op];
    if (!handler) {
      return { stackA: stacks.stackA, stackB: stacks.stackB, changed: false, moved: [] };
    }
    return handler(stacks);
  }

  /**
   * Evaluates a user formula across all nodes and updates node.customRank in place.
   * Returns { minRank, maxRank } on success or { error } if evaluation fails.
   */
  function applyRankFormula(nodes, rawFormula) {
    const compiled = compileRankFormula(rawFormula);
    if (compiled.error) {
      return { error: compiled.error };
    }

    const n = nodes.length;
    if (n === 0) {
      return { minRank: 0, maxRank: 0 };
    }

    const minVal = Math.min(...nodes.map((node) => node.value));
    const maxVal = Math.max(...nodes.map((node) => node.value));
    const computed = [];

    for (let k = 0; k < n; k++) {
      const node = nodes[k];
      let rawResult;
      try {
        rawResult = compiled.evaluate({
          rank: node.baseRank,
          i: node.baseRank,
          val: node.value,
          x: node.value,
          n,
          N: n,
          min: minVal,
          max: maxVal
        });
      } catch (err) {
        return { error: `Error: ${err.message}` };
      }

      if (!Number.isFinite(rawResult)) {
        return { error: `Error: Formula produced "${rawResult}" for value ${node.value} (check division by zero or sqrt of negative).` };
      }

      // Format integers cleanly and round non-integers to 3 decimal places
      const cleanVal = Number.isInteger(rawResult)
        ? rawResult
        : Number(rawResult.toFixed(3));
      computed.push(cleanVal);
    }

    for (let k = 0; k < n; k++) {
      nodes[k].customRank = computed[k];
    }

    return {
      minRank: Math.min(...computed),
      maxRank: Math.max(...computed)
    };
  }

  /**
   * Creates permanent node objects with fixed simulated heap addresses,
   * base sorted index (0..N-1), and initial customRank evaluated from formula.
   */
  function createNodes(values, formula = "rank") {
    const indexed = values.map((value, idx) => ({ value, idx }));
    indexed.sort((a, b) => (a.value !== b.value ? a.value - b.value : a.idx - b.idx));

    const baseRanks = new Array(values.length);
    indexed.forEach((item, sortedRank) => {
      baseRanks[item.idx] = sortedRank;
    });

    const nodes = values.map((value, idx) => ({
      id: `node_${idx}`,
      value,
      baseRank: baseRanks[idx],
      customRank: baseRanks[idx],
      heapAddr: formatHex(HEAP_BASE_ADDR + idx * HEAP_CHUNK_STRIDE)
    }));

    applyRankFormula(nodes, formula);
    return nodes;
  }

  function countInversions(nodes) {
    let inv = 0;
    for (let i = 0; i < nodes.length; i++) {
      for (let j = i + 1; j < nodes.length; j++) {
        if (nodes[i].value > nodes[j].value) inv++;
      }
    }
    return inv;
  }

  /**
   * Computes inversion disorder across Stack A and accounts for unresolved
   * elements still parked in Stack B.
   */
  function computeDisorder(stackA, stackB) {
    const totalCount = stackA.length + stackB.length;
    if (totalCount < 2) return 0;

    const totalPairs = (totalCount * (totalCount - 1)) / 2;
    const invA = countInversions(stackA);
    const invB = countInversions(stackB);
    const unresolvedDisorder = Math.min(totalPairs, invA + invB + stackB.length);
    return (unresolvedDisorder / totalPairs) * 100;
  }

  function isStackSorted(stackA, stackB, allowDups) {
    if (stackB.length > 0) return false;
    for (let i = 0; i < stackA.length - 1; i++) {
      if (allowDups) {
        if (stackA[i].value > stackA[i + 1].value) return false;
      } else if (stackA[i].value >= stackA[i + 1].value) {
        return false;
      }
    }
    return true;
  }

  /**
   * Returns 42 evaluation thresholds only for official benchmark sizes
   * (3, 5, 100, 500), and null for all other sizes.
   */
  function getBenchmarkText(n, ops) {
    if (!EVAL_BENCHMARK_SIZES.has(n)) return null;
    if (n === 3) return `${ops} / 3 max`;
    if (n === 5) return `${ops} / 12 max`;
    if (n === 100) return `${ops} (<= 700 for 100%, <= 1100 pass)`;
    if (n === 500) return `${ops} (<= 5500 for 100%, <= 8500 pass)`;
    return null;
  }

  const exported = {
    applyOp,
    applyRankFormula,
    createNodes,
    computeDisorder,
    isStackSorted,
    getBenchmarkText
  };

  Object.assign(PSV, exported);
  if (typeof module !== "undefined" && module.exports) {
    module.exports = exported;
  }
})(typeof globalThis !== "undefined" ? globalThis : this);
