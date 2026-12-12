# push_swap_visualizer

> **AI Disclaimer:** This project was created with the assistance of AI tools for code structure, SVG rendering, and unit test scaffolding. All architectural goals, pedagogical features, and design choices were directed and verified by the author.

View in browser : https://graymulberry.github.io/push_swap_visualizer/

## Description

`push_swap_visualizer` is an offline, browser-based sandbox and simulated memory debugger for the École 42 `push_swap` project. 
It helps students visualize stack operations (`sa`, `sb`, `ss`, `pa`, `pb`, `ra`, `rb`, `rr`, `rra`, `rrb`, `rrr`), inspect C pointer rewiring, and measure inversion disorder.

```text
+--------------------+     +--------------------+     +--------------------+
|  Input Values /    | --> |  Stack Engine &    | --> |  Dual-Stack Canvas |
|  C Program Stdout  |     |  Memory Simulator  |     |  & Motion Arrows   |
+--------------------+     +--------------------+     +--------------------+
                                     |
                                     v
                           +--------------------+
                           |  History, Disorder |
                           |  & Pseudo-Code     |
                           +--------------------+
```

### Key Features

* **Five C Data Structure Modes:** Switch between Doubly Linked List, Singly Linked List, Circular Singly Linked List, Circular Doubly Linked List, and Contiguous Array.
* **Simulated Heap Addresses:** Inspect permanent 32-byte aligned node addresses (`0x7f8a1c00`, stride `0x20`) and `head`/`tail` pointer updates.
* **Curved Motion Arrows:** Hover or focus any operation button to preview node movement paths before you commit a step.
* **Custom Rank Formula Lab:** Display normalized ranks or custom mathematical expressions (`floor(rank / sqrt(n))`, bit shifts) in a second node field while keeping raw integer values visible.
* **Instant Visual Signals:** Red peripheral flashes and red history tags highlight `NO-OP` moves; green flashes and history highlights celebrate a sorted Stack A.
* **Paste C Output Debugger:** Paste stdout from your C program to step forward, step backward, or auto-play execution.
* **On-Demand Pseudo-Code:** After sorting a list, generate a basic trace-to-pseudo-code summary of your steps.

## Instructions

### Build and Run Locally

1. Clone the repository and enter the project directory:
   ```bash
   cd push_swap_visualizer
   ```
2. Run the Node.js unit tests:
   ```bash
   make test
   ```
3. Build the standalone HTML file (`push_swap_visualizer.html`):
   ```bash
   make
   ```
4. Open the visualizer in your default web browser:
   ```bash
   make open
   ```

CAUTION: Do not edit `push_swap_visualizer.html` directly. Edit the modular files in `index.html`, `css/`, and `js/`, then run `make` to rebuild the bundle.

### How to Use the Sandbox

1. Click **Edit / New Values** to enter custom integers or generate a random preset (`3`, `5`, `10`, or `50` numbers).
2. Select your target C data structure from the top-right dropdown menu.
3. Hover over operation buttons in **Manual Controls** to inspect pointer writes and motion arrows, then click to execute.
4. Switch to **Paste C Output** to load and step through the instruction list produced by your C binary.
5. Use `Ctrl+Z`, `Ctrl+Y`, or the Left and Right arrow keys to step backward and forward through history.

## Pedagogical Questions Explored

This tool was built modestly to explore a few common learning hurdles in `push_swap`:

* **Abstract Rules vs. Memory Layout:** Beginners often mix up *what* an operation does to the stack with *how* C pointers move in memory. Showing five data structures side by side demonstrates that the abstract rules remain identical while the pointer rewiring changes.
* **Pointer Movement vs. Value Copying:** Seeing permanent heap addresses move between Stack A and Stack B clarifies why `pa` and `pb` run in $O(1)$ time without copying integer payloads.
* **Raw Values vs. Normalized Ranks:** Keeping the original integer visible while adding a second `rank` field helps learners experiment with index compression, buckets, and bit masks without losing sight of the actual numbers.
* **From Hand-Solving to Code:** Many learners can sort 5 numbers manually (much like solving a Rubik's cube by feel) but struggle to write general rules for a program. Highlighting `NO-OP` mistakes and offering on-demand pseudo-code helps bridge manual intuition and structured logic.

## How Standard Algorithms Are Born?

Standard algorithms rarely appear out of thin air. They usually grow from concrete human problem-solving through observation, pattern recognition, and constraint mapping. Here are a few practical pointers to help you turn your own experiments into an algorithm:

### Transforming Your Manual Trace into Rules

1. **Solve Small Sets by Hand First:** Start with 3, 4, and 5 numbers. Record every move you make in the visualizer.
2. **Spot Repeated Actions:** Whenever you press the same operation several times in a row (such as `ra` or `rra`), ask yourself *when* you decided to stop. That stopping condition becomes your `while` loop.
3. **Identify Your Triggers:** Before you click `sa`, `pb`, or `pa`, look at the top elements of Stack A and Stack B. Ask what comparison made you choose that move (for example, comparing the top two values, or checking if a value is the current minimum or maximum). Those comparisons become your `if` guards.
4. **Test Across Multiple Permutations:** A sequence of moves that sorts one list is only a trace. Test your `if` and `while` rules on 5 to 10 different random lists of the same size to verify that your conditions hold for every order.

### Adapting Standard Algorithms to Two-Stack Constraints

Classic textbook sorting algorithms assume random array access (`array[i]`), where you can read or swap any two elements in $O(1)$ time. `push_swap` restricts you to two stacks and three access points: the top of Stack A, the top of Stack B, and the bottom of either stack (via reverse rotation).

* **Translate Random Access into Rotations:** If a standard algorithm wants to pick a specific element, calculate how many `ra` or `rra` steps bring that element to the top. Choose the shorter direction.
* **Use Stack B as Auxiliary Storage:** Instead of allocating a second array for partitioning or merging, use `pb` to separate elements into groups (such as smaller values, rank chunks, or bit buckets) and `pa` to reassemble them in order.
* **Maintain a Stack Invariant:** Decide on one simple rule that stays true during your algorithm—for example, keeping Stack B sorted in descending order so every `pa` places elements directly into their final ascending position on Stack A.
* **Measure Trade-Offs with Disorder and Ranks:** Use the **Custom Ranks** lab and the **Global Disorder** metric to observe how pre-sorting into buckets or working on bit representations changes the total operation count as $N$ grows from `5` to `100` and `500`.


## Resources

### Books

* **Mastering Algorithms with C** by Kyle Loudon — Reference for linked lists, stacks, sorting algorithms, and pointer-movement diagrams.
* **The C Programming Language (2nd Edition)** by Brian W. Kernighan and Dennis M. Ritchie — Foundational guide to C syntax, pointers, structs, and memory idioms.
* **Beej's Guide to C Programming** by Brian "Beej" Hall — Accessible reference for C pointers, dynamic memory allocation, and standard library functions.
* **Data Structures Using C** by Reema Thareja — Clear diagrams and C implementations for singly, doubly, and circular linked lists.
* **Grokking Algorithms** by Aditya Bhargava — Illustrated introduction to sorting strategies, Big-O complexity, and divide-and-conquer thinking.
* **The Linux Programming Interface** by Michael Kerrisk — Deep reference on Linux system calls and how heap allocation (`malloc` and `free`) interacts with virtual memory.

### Videos & Peer Projects

* **Bro Code (YouTube):** Clear visual explanations of data structures, sorting algorithms, and C programming fundamentals.
* **Peer Visualizer by Maxence Lobry:** [https://maxencelobry.github.io/push_swap/](https://maxencelobry.github.io/push_swap/) — Clean web-hosted `push_swap` visualizer built by a fellow 42 peer.
