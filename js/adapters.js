(function (root) {
  "use strict";

  const PSV = root.PSV || (root.PSV = {});
  const Constants = typeof require === "function" ? require("./constants.js") : PSV;
  const {
    ARRAY_A_BASE_ADDR,
    ARRAY_B_BASE_ADDR,
    INT_STRIDE,
    formatHex
  } = Constants;

  const NULL_STR = "0x0 (NULL)";

  const C_SNIPPETS = {
    doubly: {
      swap: [
        "t_node *first = *head;",
        "t_node *second = first->next;",
        "first->next = second->next;",
        "if (second->next) second->next->prev = first;",
        "else *tail = first;",
        "second->prev = NULL;",
        "second->next = first;",
        "first->prev = second;",
        "*head = second;"
      ].join("\n"),
      push: [
        "t_node *node = *src_head;",
        "*src_head = node->next;",
        "if (*src_head) (*src_head)->prev = NULL;",
        "else *src_tail = NULL;",
        "node->next = *dst_head;",
        "node->prev = NULL;",
        "if (*dst_head) (*dst_head)->prev = node;",
        "else *dst_tail = node;",
        "*dst_head = node;"
      ].join("\n"),
      rotate: [
        "t_node *first = *head;",
        "*head = first->next;",
        "(*head)->prev = NULL;",
        "first->next = NULL;",
        "first->prev = *tail;",
        "(*tail)->next = first;",
        "*tail = first;"
      ].join("\n"),
      rrotate: [
        "t_node *last = *tail;",
        "*tail = last->prev;",
        "(*tail)->next = NULL;",
        "last->prev = NULL;",
        "last->next = *head;",
        "(*head)->prev = last;",
        "*head = last;"
      ].join("\n")
    },
    singly: {
      swap: [
        "t_node *first = *head;",
        "t_node *second = first->next;",
        "first->next = second->next;",
        "second->next = first;",
        "*head = second;"
      ].join("\n"),
      push: [
        "t_node *node = *src_head;",
        "*src_head = node->next;",
        "node->next = *dst_head;",
        "*dst_head = node;"
      ].join("\n"),
      rotate: [
        "t_node *first = *head;",
        "t_node *last = *head;",
        "while (last->next) last = last->next;",
        "*head = first->next;",
        "first->next = NULL;",
        "last->next = first;"
      ].join("\n"),
      rrotate: [
        "t_node *prev = NULL;",
        "t_node *last = *head;",
        "while (last->next) { prev = last; last = last->next; }",
        "prev->next = NULL;",
        "last->next = *head;",
        "*head = last;"
      ].join("\n")
    },
    circular_singly: {
      swap: [
        "t_node *first = *head;",
        "t_node *second = first->next;",
        "if (second->next == first) { *head = second; return ; }",
        "t_node *tail = *head;",
        "while (tail->next != *head) tail = tail->next;",
        "first->next = second->next;",
        "second->next = first;",
        "tail->next = second;",
        "*head = second;"
      ].join("\n"),
      push: [
        "t_node *node = *src_head;",
        "if (node->next == node) *src_head = NULL;",
        "else {",
        "  t_node *st = *src_head;",
        "  while (st->next != *src_head) st = st->next;",
        "  *src_head = node->next; st->next = *src_head;",
        "}",
        "if (!*dst_head) { node->next = node; *dst_head = node; }",
        "else {",
        "  t_node *dt = *dst_head;",
        "  while (dt->next != *dst_head) dt = dt->next;",
        "  node->next = *dst_head; dt->next = node; *dst_head = node;",
        "}"
      ].join("\n"),
      rotate: [
        "// O(1) rotation: tail->next already points to *head",
        "*head = (*head)->next;"
      ].join("\n"),
      rrotate: [
        "t_node *prev = *head;",
        "while (prev->next->next != *head) prev = prev->next;",
        "*head = prev->next;"
      ].join("\n")
    },
    circular_doubly: {
      swap: [
        "t_node *first = *head;",
        "t_node *second = first->next;",
        "if (second->next == first) { *head = second; return ; }",
        "t_node *tail = first->prev;",
        "first->next = second->next;",
        "second->next->prev = first;",
        "second->prev = tail;",
        "tail->next = second;",
        "second->next = first;",
        "first->prev = second;",
        "*head = second;"
      ].join("\n"),
      push: [
        "t_node *node = *src_head;",
        "if (node->next == node) *src_head = NULL;",
        "else {",
        "  node->prev->next = node->next;",
        "  node->next->prev = node->prev;",
        "  *src_head = node->next;",
        "}",
        "if (!*dst_head) { node->next = node; node->prev = node; *dst_head = node; }",
        "else {",
        "  t_node *dt = (*dst_head)->prev;",
        "  node->next = *dst_head; node->prev = dt;",
        "  dt->next = node; (*dst_head)->prev = node; *dst_head = node;",
        "}"
      ].join("\n"),
      rotate: [
        "// O(1) rotation: ring is already closed",
        "*head = (*head)->next;"
      ].join("\n"),
      rrotate: [
        "// O(1) reverse rotation via head->prev",
        "*head = (*head)->prev;"
      ].join("\n")
    },
    array: {
      swap: [
        "int tmp = arr[0];",
        "arr[0] = arr[1];",
        "arr[1] = tmp;"
      ].join("\n"),
      push: [
        "int val = src[0];",
        "memmove(src, src + 1, (src_len - 1) * sizeof(int));",
        "memmove(dst + 1, dst, dst_len * sizeof(int));",
        "dst[0] = val;"
      ].join("\n"),
      rotate: [
        "int first = arr[0];",
        "memmove(arr, arr + 1, (len - 1) * sizeof(int));",
        "arr[len - 1] = first;"
      ].join("\n"),
      rrotate: [
        "int last = arr[len - 1];",
        "memmove(arr + 1, arr, (len - 1) * sizeof(int));",
        "arr[0] = last;"
      ].join("\n")
    }
  };

  function getOpCategory(op) {
    if (op === "pa" || op === "pb") return "push";
    if (op === "ra" || op === "rb" || op === "rr") return "rotate";
    if (op === "rra" || op === "rrb" || op === "rrr") return "rrotate";
    return "swap";
  }

  function buildStateSnapshot(mode, stackA, stackB) {
    const ptrs = {};
    const nodeFields = {};

    function recordStack(stack, key) {
      const k = stack.length;
      if (mode === "array") {
        const base = key === "A" ? ARRAY_A_BASE_ADDR : ARRAY_B_BASE_ADDR;
        ptrs[`${key}:arr`] = `${formatHex(base)} (size=${k})`;
        stack.forEach((node, i) => {
          nodeFields[node.id] = {
            slot: `${formatHex(base + i * INT_STRIDE)} = ${node.value}`
          };
        });
        return;
      }

      ptrs[`${key}:head`] = k > 0 ? stack[0].heapAddr : NULL_STR;
      if (mode === "doubly") {
        ptrs[`${key}:tail`] = k > 0 ? stack[k - 1].heapAddr : NULL_STR;
      }

      stack.forEach((node, i) => {
        const fields = {};
        if (mode === "singly") {
          fields.next = i === k - 1 ? NULL_STR : stack[i + 1].heapAddr;
        } else if (mode === "doubly") {
          fields.prev = i === 0 ? NULL_STR : stack[i - 1].heapAddr;
          fields.next = i === k - 1 ? NULL_STR : stack[i + 1].heapAddr;
        } else if (mode === "circular_singly") {
          fields.next = stack[(i + 1) % k].heapAddr;
        } else if (mode === "circular_doubly") {
          fields.prev = stack[(i - 1 + k) % k].heapAddr;
          fields.next = stack[(i + 1) % k].heapAddr;
        }
        nodeFields[node.id] = fields;
      });
    }

    recordStack(stackA, "A");
    recordStack(stackB, "B");
    return { ptrs, nodeFields };
  }

  function diffSnapshots(before, after, mode) {
    const writes = [];

    for (const [ptrKey, oldVal] of Object.entries(before.ptrs)) {
      const newVal = after.ptrs[ptrKey];
      if (oldVal !== newVal) {
        const [stackKey, ptrName] = ptrKey.split(":");
        writes.push({
          target: "ptr",
          stackKey,
          ptrName,
          field: ptrName,
          label: `*${ptrName}_${stackKey.toLowerCase()}`,
          oldValue: oldVal,
          newValue: newVal
        });
      }
    }

    for (const [nodeId, beforeFields] of Object.entries(before.nodeFields)) {
      const afterFields = after.nodeFields[nodeId] || {};
      for (const [field, oldVal] of Object.entries(beforeFields)) {
        const newVal = afterFields[field];
        if (newVal !== undefined && oldVal !== newVal) {
          writes.push({
            target: "node",
            nodeId,
            field,
            label: mode === "array" ? `slot(${nodeId})` : `${nodeId}->${field}`,
            oldValue: oldVal,
            newValue: newVal
          });
        }
      }
    }

    return writes;
  }

  function createAdapter(id, label, options) {
    return {
      id,
      label,
      hasTailPointer: Boolean(options.hasTailPointer),
      isArray: Boolean(options.isArray),

      getPointerBoxes(stack, stackKey) {
        const k = stack.length;
        const suffix = stackKey.toLowerCase();
        if (this.isArray) {
          const base = stackKey === "A" ? ARRAY_A_BASE_ADDR : ARRAY_B_BASE_ADDR;
          return [
            {
              ptrKey: `${stackKey}:arr`,
              name: `int *arr_${suffix}`,
              note: ` (contiguous buffer, size = ${k})`,
              value: formatHex(base),
              isNull: false
            }
          ];
        }

        const boxes = [
          {
            ptrKey: `${stackKey}:head`,
            name: `t_node *head_${suffix}`,
            note: " (stores address only)",
            value: k > 0 ? stack[0].heapAddr : NULL_STR,
            isNull: k === 0
          }
        ];

        if (this.hasTailPointer) {
          boxes.push({
            ptrKey: `${stackKey}:tail`,
            name: `t_node *tail_${suffix}`,
            note: " (stores address only)",
            value: k > 0 ? stack[k - 1].heapAddr : NULL_STR,
            isNull: k === 0
          });
        }
        return boxes;
      },

      getNodeDisplay(stack, index, stackKey) {
        const k = stack.length;
        const node = stack[index];
        if (this.isArray) {
          const base = stackKey === "A" ? ARRAY_A_BASE_ADDR : ARRAY_B_BASE_ADDR;
          return {
            addrBadge: `${formatHex(base + index * INT_STRIDE)} (+0x${(index * INT_STRIDE).toString(16)})`,
            isHead: index === 0,
            isTail: false,
            fields: []
          };
        }

        const fields = [];
        if (id === "singly") {
          fields.push({
            name: "next",
            value: index === k - 1 ? NULL_STR : stack[index + 1].heapAddr,
            isLoop: false
          });
        } else if (id === "doubly") {
          fields.push({
            name: "prev",
            value: index === 0 ? NULL_STR : stack[index - 1].heapAddr,
            isLoop: false
          });
          fields.push({
            name: "next",
            value: index === k - 1 ? NULL_STR : stack[index + 1].heapAddr,
            isLoop: false
          });
        } else if (id === "circular_singly") {
          const isLast = index === k - 1;
          fields.push({
            name: "next",
            value: stack[(index + 1) % k].heapAddr + (isLast ? " (head)" : ""),
            isLoop: isLast
          });
        } else if (id === "circular_doubly") {
          const isFirst = index === 0;
          const isLast = index === k - 1;
          fields.push({
            name: "prev",
            value: stack[(index - 1 + k) % k].heapAddr + (isFirst ? " (tail)" : ""),
            isLoop: isFirst
          });
          fields.push({
            name: "next",
            value: stack[(index + 1) % k].heapAddr + (isLast ? " (head)" : ""),
            isLoop: isLast
          });
        }

        return {
          addrBadge: node.heapAddr,
          isHead: index === 0,
          isTail: this.hasTailPointer && index === k - 1,
          fields
        };
      },

      getCSnippet(op) {
        return C_SNIPPETS[id][getOpCategory(op)];
      },

      planOperation(beforeStacks, afterStacks, op) {
        const beforeSnap = buildStateSnapshot(id, beforeStacks.stackA, beforeStacks.stackB);
        const afterSnap = buildStateSnapshot(id, afterStacks.stackA, afterStacks.stackB);
        return {
          op,
          mode: id,
          snippet: this.getCSnippet(op),
          writes: diffSnapshots(beforeSnap, afterSnap, id)
        };
      }
    };
  }

  const MODE_ADAPTERS = {
    doubly: createAdapter("doubly", "Doubly Linked List", { hasTailPointer: true }),
    singly: createAdapter("singly", "Singly Linked List", { hasTailPointer: false }),
    circular_singly: createAdapter("circular_singly", "Circular Singly Linked List", { hasTailPointer: false }),
    circular_doubly: createAdapter("circular_doubly", "Circular Doubly Linked List", { hasTailPointer: false }),
    array: createAdapter("array", "Contiguous Array", { isArray: true })
  };

  const exported = { MODE_ADAPTERS };
  Object.assign(PSV, exported);
  if (typeof module !== "undefined" && module.exports) {
    module.exports = exported;
  }
})(typeof globalThis !== "undefined" ? globalThis : this);
