(function (root) {
  "use strict";

  const PSV = root.PSV || (root.PSV = {});
  const Constants = typeof require === "function" ? require("./constants.js") : PSV;
  const {
    INT_MIN,
    INT_MAX,
    MAX_INPUT_SIZE,
    MAX_SEQUENCE_LENGTH,
    VALID_OPS
  } = Constants;

  /**
   * Parses space/comma/newline separated integers and enforces 32-bit bounds
   * and optional uniqueness rules.
   */
  function parseAndValidateNumbers(rawText, allowDups) {
    const cleaned = rawText.replace(/["']/g, " ").trim();
    if (!cleaned) {
      return { error: "Error: Input is empty. Enter at least one integer." };
    }

    const tokens = cleaned.split(/[\s,]+/).filter(Boolean);
    if (tokens.length === 0) {
      return { error: "Error: No integers found. Enter valid integer tokens." };
    }
    if (tokens.length > MAX_INPUT_SIZE) {
      return { error: `Error: Too many integers (${tokens.length}). Maximum allowed is ${MAX_INPUT_SIZE}.` };
    }

    const values = [];
    const seen = new Set();

    for (let i = 0; i < tokens.length; i++) {
      const tok = tokens[i];
      if (!/^[+-]?\d+$/.test(tok)) {
        return { error: `Error: "${tok}" is not a valid integer.` };
      }
      const num = Number(tok);
      if (!Number.isSafeInteger(num) || num < INT_MIN || num > INT_MAX) {
        return { error: `Error: "${tok}" exceeds 32-bit signed integer limits (INT_MIN..INT_MAX).` };
      }
      if (!allowDups && seen.has(num)) {
        return { error: `Error: Duplicate integer "${num}" detected (enable "Allow duplicates" to permit).` };
      }
      seen.add(num);
      values.push(num);
    }

    return { values };
  }

  /**
   * Parses raw stdout from a student's C push_swap executable.
   */
  function parseAndValidateSequence(rawText) {
    const cleaned = rawText.trim();
    if (!cleaned) {
      return { error: "Error: Paste one or more instructions before loading." };
    }

    const tokens = cleaned.split(/\s+/).map((t) => t.toLowerCase()).filter(Boolean);
    if (tokens.length === 0) {
      return { error: "Error: No instructions found." };
    }
    if (tokens.length > MAX_SEQUENCE_LENGTH) {
      return { error: `Error: Sequence too long (${tokens.length} ops). Maximum allowed is ${MAX_SEQUENCE_LENGTH}.` };
    }

    for (let i = 0; i < tokens.length; i++) {
      if (!VALID_OPS.has(tokens[i])) {
        return { error: `Error: Invalid instruction "${tokens[i]}" at position #${i + 1}.` };
      }
    }

    return { ops: tokens };
  }

  /**
   * Generates a set of unique random integers for preset buttons.
   */
  function generateRandomValues(count) {
    const pool = new Set();
    const range = Math.max(400, count * 4);
    const offset = Math.floor(range / 3);
    while (pool.size < count) {
      pool.add(Math.floor(Math.random() * range) - offset);
    }
    return Array.from(pool);
  }

  // =========================================================================
  // Safe Recursive-Descent Math Evaluator for User Rank Formulas
  // Evaluates expressions without eval() or new Function().
  // =========================================================================
  const MATH_FUNCS = {
    sqrt: { arity: 1, fn: (a) => Math.sqrt(a) },
    floor: { arity: 1, fn: (a) => Math.floor(a) },
    ceil: { arity: 1, fn: (a) => Math.ceil(a) },
    round: { arity: 1, fn: (a) => Math.round(a) },
    abs: { arity: 1, fn: (a) => Math.abs(a) },
    log2: { arity: 1, fn: (a) => Math.log2(a) },
    log10: { arity: 1, fn: (a) => Math.log10(a) },
    pow: { arity: 2, fn: (a, b) => Math.pow(a, b) },
    min: { arity: 2, fn: (a, b) => Math.min(a, b) },
    max: { arity: 2, fn: (a, b) => Math.max(a, b) }
  };

  function tokenizeFormula(src) {
    const tokens = [];
    let i = 0;
    while (i < src.length) {
      const ch = src[i];
      if (/\s/.test(ch)) {
        i++;
        continue;
      }
      if (/\d/.test(ch) || (ch === "." && /\d/.test(src[i + 1] || ""))) {
        const match = src.slice(i).match(/^\d+(\.\d+)?/);
        tokens.push({ type: "num", value: Number(match[0]) });
        i += match[0].length;
        continue;
      }
      if (/[A-Za-z_]/.test(ch)) {
        const match = src.slice(i).match(/^[A-Za-z_][A-Za-z0-9_.]*/);
        const rawIdent = match[0].startsWith("Math.") ? match[0].slice(5) : match[0];
        tokens.push({ type: "ident", value: rawIdent });
        i += match[0].length;
        continue;
      }
      const three = src.slice(i, i + 3);
      if (three === ">>>") {
        tokens.push({ type: "op", value: three });
        i += 3;
        continue;
      }
      const two = src.slice(i, i + 2);
      if (two === "<<" || two === ">>" || two === "**") {
        tokens.push({ type: "op", value: two });
        i += 2;
        continue;
      }
      if ("+-*/%&|^~(),".includes(ch)) {
        tokens.push({ type: ch === "(" || ch === ")" || ch === "," ? ch : "op", value: ch });
        i++;
        continue;
      }
      return { error: `Error: Unexpected character "${ch}" in formula.` };
    }
    return { tokens };
  }

  /**
   * Validates and compiles a user rank formula into a reusable evaluator fn(vars).
   */
  function compileRankFormula(rawFormula) {
    const trimmed = String(rawFormula || "").trim();
    if (!trimmed) {
      return { error: "Error: Rank formula cannot be empty." };
    }

    const lexed = tokenizeFormula(trimmed);
    if (lexed.error) return { error: lexed.error };
    const tokens = lexed.tokens;
    if (tokens.length === 0) {
      return { error: "Error: Rank formula cannot be empty." };
    }

    function evaluateWithVars(vars) {
      let pos = 0;

      function peek() {
        return tokens[pos];
      }

      function consume() {
        return tokens[pos++];
      }

      function parseBitOr() {
        let left = parseBitXor();
        while (peek() && peek().type === "op" && peek().value === "|") {
          consume();
          left = (left | parseBitXor());
        }
        return left;
      }

      function parseBitXor() {
        let left = parseBitAnd();
        while (peek() && peek().type === "op" && peek().value === "^") {
          consume();
          left = (left ^ parseBitAnd());
        }
        return left;
      }

      function parseBitAnd() {
        let left = parseShift();
        while (peek() && peek().type === "op" && peek().value === "&") {
          consume();
          left = (left & parseShift());
        }
        return left;
      }

      function parseShift() {
        let left = parseAddSub();
        while (peek() && peek().type === "op" && (peek().value === "<<" || peek().value === ">>" || peek().value === ">>>")) {
          const op = consume().value;
          const right = parseAddSub();
          if (op === "<<") left = left << right;
          else if (op === ">>") left = left >> right;
          else left = left >>> right;
        }
        return left;
      }

      function parseAddSub() {
        let left = parseMulDiv();
        while (peek() && peek().type === "op" && (peek().value === "+" || peek().value === "-")) {
          const op = consume().value;
          const right = parseMulDiv();
          left = op === "+" ? left + right : left - right;
        }
        return left;
      }

      function parseMulDiv() {
        let left = parsePow();
        while (peek() && peek().type === "op" && (peek().value === "*" || peek().value === "/" || peek().value === "%")) {
          const op = consume().value;
          const right = parsePow();
          if (op === "*") left = left * right;
          else if (op === "/") left = left / right;
          else left = left % right;
        }
        return left;
      }

      function parsePow() {
        const base = parseUnary();
        if (peek() && peek().type === "op" && peek().value === "**") {
          consume();
          return Math.pow(base, parsePow());
        }
        return base;
      }

      function parseUnary() {
        if (peek() && peek().type === "op" && (peek().value === "+" || peek().value === "-" || peek().value === "~")) {
          const op = consume().value;
          const val = parseUnary();
          if (op === "+") return +val;
          if (op === "-") return -val;
          return ~val;
        }
        return parsePrimary();
      }

      function parsePrimary() {
        const tok = peek();
        if (!tok) {
          throw new Error("Unexpected end of formula.");
        }

        if (tok.type === "num") {
          consume();
          return tok.value;
        }

        if (tok.type === "(") {
          consume();
          const val = parseBitOr();
          if (!peek() || peek().type !== ")") {
            throw new Error("Missing closing parenthesis ')'.");
          }
          consume();
          return val;
        }

        if (tok.type === "ident") {
          const name = consume().value;
          // Function call
          if (peek() && peek().type === "(") {
            const spec = MATH_FUNCS[name];
            if (!spec) {
              throw new Error(`Unknown function "${name}()".`);
            }
            consume(); // '('
            const args = [];
            if (!peek() || peek().type !== ")") {
              args.push(parseBitOr());
              while (peek() && peek().type === ",") {
                consume();
                args.push(parseBitOr());
              }
            }
            if (!peek() || peek().type !== ")") {
              throw new Error(`Missing ')' after ${name}(...) arguments.`);
            }
            consume();
            if (args.length !== spec.arity) {
              throw new Error(`Function "${name}" expects ${spec.arity} argument(s), got ${args.length}.`);
            }
            return spec.fn(...args);
          }

          // Variable lookup
          if (Object.prototype.hasOwnProperty.call(vars, name)) {
            return vars[name];
          }
          throw new Error(`Unknown variable "${name}". Allowed: rank, val, n, min, max.`);
        }

        throw new Error(`Unexpected token "${tok.value}".`);
      }

      const result = parseBitOr();
      if (pos < tokens.length) {
        throw new Error(`Unexpected trailing token "${tokens[pos].value}".`);
      }
      return result;
    }

    // Dry-run syntax and arity check before accepting the formula
    try {
      evaluateWithVars({ rank: 0, i: 0, val: 1, x: 1, n: 1, N: 1, min: 1, max: 1 });
    } catch (err) {
      return { error: `Error: ${err.message}` };
    }

    return { evaluate: evaluateWithVars, formula: trimmed };
  }

  const exported = {
    parseAndValidateNumbers,
    parseAndValidateSequence,
    generateRandomValues,
    compileRankFormula
  };

  Object.assign(PSV, exported);
  if (typeof module !== "undefined" && module.exports) {
    module.exports = exported;
  }
})(typeof globalThis !== "undefined" ? globalThis : this);
