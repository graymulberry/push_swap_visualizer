(function (root) {
  "use strict";

  // Shared browser namespace (window.PSV) or Node CommonJS module
  const PSV = root.PSV || (root.PSV = {});

  // 32-bit signed integer limits matching C <limits.h>
  const INT_MIN = -2147483648;
  const INT_MAX = 2147483647;

  // Guardrails to keep browser DOM rendering responsive
  const MAX_INPUT_SIZE = 500;
  const MAX_SEQUENCE_LENGTH = 25000;

  // Simulated memory layout constants (32-byte glibc malloc chunk alignment)
  const HEAP_BASE_ADDR = 0x7f8a1c00;
  const HEAP_CHUNK_STRIDE = 0x20;
  const ARRAY_A_BASE_ADDR = 0x7ffd1000;
  const ARRAY_B_BASE_ADDR = 0x7ffd2000;
  const INT_STRIDE = 0x04;

  // Official Ecole 42 push_swap evaluation sizes (benchmarks only show for these N)
  const EVAL_BENCHMARK_SIZES = new Set([3, 5, 100, 500]);

  // =========================================================================
  // Default UI Toggle States & Initial Rank Formula
  // Change showCSnippet to true if you want multi-line C hints visible by default.
  // =========================================================================
  const DEFAULT_CONFIG = {
    mode: "doubly",
    showMemory: true,
    showRanks: false,
    defaultFormula: "rank",
    showCSnippet: false
  };

  const VALID_OPS = new Set([
    "sa", "sb", "ss",
    "pa", "pb",
    "ra", "rb", "rr",
    "rra", "rrb", "rrr"
  ]);

  const OP_DESCRIPTIONS = {
    sa: "Swap the first 2 elements at the top of Stack A.",
    sb: "Swap the first 2 elements at the top of Stack B.",
    ss: "Execute sa and sb simultaneously.",
    pa: "Take the first element at the top of B and put it at the top of A.",
    pb: "Take the first element at the top of A and put it at the top of B.",
    ra: "Shift up all elements of Stack A by 1. The first element becomes the last.",
    rb: "Shift up all elements of Stack B by 1. The first element becomes the last.",
    rr: "Execute ra and rb simultaneously.",
    rra: "Shift down all elements of Stack A by 1. The last element becomes the first.",
    rrb: "Shift down all elements of Stack B by 1. The last element becomes the first.",
    rrr: "Execute rra and rrb simultaneously."
  };

  function formatHex(num) {
    return "0x" + num.toString(16).toLowerCase();
  }

  const exported = {
    INT_MIN,
    INT_MAX,
    MAX_INPUT_SIZE,
    MAX_SEQUENCE_LENGTH,
    HEAP_BASE_ADDR,
    HEAP_CHUNK_STRIDE,
    ARRAY_A_BASE_ADDR,
    ARRAY_B_BASE_ADDR,
    INT_STRIDE,
    EVAL_BENCHMARK_SIZES,
    DEFAULT_CONFIG,
    VALID_OPS,
    OP_DESCRIPTIONS,
    formatHex
  };

  Object.assign(PSV, exported);
  if (typeof module !== "undefined" && module.exports) {
    module.exports = exported;
  }
})(typeof globalThis !== "undefined" ? globalThis : this);
