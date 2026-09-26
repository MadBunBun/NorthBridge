# NorthBridge: Constraint-Based Search (CBS) Mechanism

This document provides a technical specification and architectural deep-dive into the **Constraint-Based Search (CBS)** engine powering the NorthBridge PC Builder. The system formulates system generation and live compatibility checking as a **Constraint Satisfaction and Optimization Problem (CSP / COP)** over a relational hardware knowledge graph.

---

## 1. High-Level Architecture

The CBS mechanism replaces naive greedy heuristics with a formal constraint solver pipeline consisting of four major stages:

```mermaid
flowchart TD
    subgraph Data ["1. Knowledge Graph & Port Ingestion"]
        DB["Supabase (nb_component_ports, nb_port_kinds)"] -->|Batched Fetch| FPD["fetchPortsForDomains()"]
        FPD --> PBP["In-Memory PortsByPart Map"]
    end

    subgraph Pruning ["2. AC-3 Domain Pruning"]
        PBP --> PD["pruneDomains()"]
        Catalog["Catalog Candidate Pools"] --> PD
        Anchors["User Anchors / Locked Components"] --> PD
        PD --> Pruned["Arc-Consistent Domains"]
    end

    subgraph Solver ["3. Heuristic Backtracking & Optimization"]
        Pruned --> BS["backtrackSearch() / solveHybridBuild()"]
        MRV["MRV Variable Ordering\n(Fewest Candidates First)"] --> BS
        VO["Value Ordering\n(Compute: Perf Desc | Support: Price Asc)"] --> BS
        BB["Branch-and-Bound\n(minCostRemaining > budget)"] --> BS
        Obj["Objective Function\n(evaluateUseCaseEquation)"] --> BS
    end

    subgraph Application ["4. Builder UI Application"]
        BS --> GenBuild["Generate Build / Re-Roll"]
        Pruned --> LivePicker["availableProductsOf() (Dropdown Filtering)"]
        BS --> SuggestFix["suggestFix() (Single-Slot Repair)"]
    end
```

---

## 2. Port Knowledge Graph Data Model

Compatibility rules are decoupled from application code and modeled as a bipartite knowledge graph in PostgreSQL ([`20260823_csp_constraint_kinds.sql`](file:///C:/Repos/NorthBridge/northbridge/supabase/migrations/20260823_csp_constraint_kinds.sql#L1-L40)).

### Tables

1. **`nb_port_kinds`**: Defines compatibility dimensions and their mathematical comparison semantics:
   - `kind_name` (`text`, Primary Key): e.g., `'Socket'`, `'Memory Type'`, `'Form Factor'`, `'Wattage'`, `'GPU Clearance'`.
   - `comparator` (`text`): Comparison operator (`'eq'`, `'gte'`, `'lte'`).
2. **`nb_component_ports`**: Connects physical components to their port assertions:
   - `pcpart_id` (`uuid`, Foreign Key to `nb_pcparts`).
   - `kind_name` (`text`, Foreign Key to `nb_port_kinds`).
   - `port_value` (`text`): Qualitative spec (e.g., `'AM5'`, `'DDR5'`, `'ATX'`). Multiple rows per part are supported (e.g., a case supporting `'ATX'`, `'Micro-ATX'`, and `'Mini-ITX'`).
   - `port_numeric_value` (`numeric`): Quantitative spec for inequalities (e.g., `750` for 750W, `340` for 340mm clearance).
   - `role` (`text`): Distinguishes sides of inequality constraints (`'supply'` vs. `'demand'`).

### In-Memory Graph Indexing

To eliminate per-pair SQL latency during recursive search, [`fetchPortsForDomains`](file:///C:/Repos/NorthBridge/northbridge/src/shared/constraintSolver.ts#L44-L55) executes a single batched query across all active candidate domains:

```typescript
export type PortsByPart = Map<string, Map<string, PortRecord[]>>;
```

All subsequent compatibility evaluations execute in-memory in microseconds.

---

## 3. Pairwise Compatibility & Domain Constraints

Compatibility evaluation is centralized in [`PORT_KIND_DEFS`](file:///C:/Repos/NorthBridge/northbridge/src/shared/compatibility.ts#L62-L105):

| Component Pair | Kind Name | Comparator | Rule Logic |
| :--- | :--- | :---: | :--- |
| **CPU $\leftrightarrow$ Motherboard** | `Socket` | `eq` | Sockets must match (e.g., `AM5 == AM5`) |
| **Motherboard $\leftrightarrow$ RAM** | `Memory Type` | `eq` | Memory standard must match (e.g., `DDR5 == DDR5`) |
| **Motherboard $\leftrightarrow$ Case** | `Form Factor` | `eq` | Case supported form factors must include Motherboard form factor |
| **PSU $\leftrightarrow$ Case** | `Form Factor` | `eq` | Case power supply bay must match PSU form factor (e.g., `ATX`) |
| **PSU $\leftrightarrow$ GPU** | `Wattage` | `gte` | PSU supplied wattage $\ge$ GPU recommended wattage |
| **Case $\leftrightarrow$ GPU** | `GPU Clearance` | `gte` | Case maximum GPU length $\ge$ GPU physical length |

### Evaluation Semantics (`checkConstraint` & `pairCompatible`)

- **Default Compatibility**: Categories with no explicit constraint definition between them (e.g., RAM vs. GPU) are compatible by default.
- **Precision Over Recall**: Missing graph data on either side returns `null` (satisfaction), ensuring missing attributes never create false-positive conflicts.
- **Role Alignment**: For `gte`/`lte` rules, the solver pairs the component tagged `role = 'supply'` against the one tagged `role = 'demand'`, regardless of assignment ordering.

### Integrated Graphics Rule (`hasIntegratedGraphics`)

For builds without a discrete graphics card, [`hasIntegratedGraphics`](file:///C:/Repos/NorthBridge/northbridge/src/shared/compatibility.ts#L173-L218) inspects CPU specifications and model nomenclatures:
- **AMD Ryzen**: Flags APU series (`5600G`, `8600G`, `3000G`) and AM5 non-F processors (`7600`, `7800X3D`, `9600X`) as valid; flags AM4 standard CPUs and AM5 `F` models (`7500F`) as lacking iGPU.
- **Intel Core**: Flags standard Core i3/i5/i7/i9 and Core Ultra as valid; flags `F` or `KF` suffixes (`12400F`, `13600KF`, `14700KF`) as lacking display output.

---

## 4. Arc-Consistency (AC-3) Domain Pruning

Before backtracking search or live slot suggestions, [`pruneDomains`](file:///C:/Repos/NorthBridge/northbridge/src/shared/constraintSolver.ts#L60-L89) executes the **AC-3 algorithm**:

```
Algorithm AC-3 Domain Pruning
Input: domains D, ports graph P, fixed anchors F
1. For each category C:
     If F[C] is set: D[C] <- [F[C]]
2. Repeat until no domains are modified:
     changed <- false
     For each pair (CatA, CatB) with an active constraint:
       Prune CatA:
         D[CatA] <- { a in D[CatA] | exists b in D[CatB] such that pairCompatible(P, a, b) }
         If size changed: changed <- true
3. Return D
```

If a user selects an **AM5 CPU**, that selection collapses `domains['CPU']` to a single part. In the first iteration, all Intel motherboards (LGA1700/LGA1851) are eliminated from `domains['Motherboard']`. In the next iteration, DDR4 RAM modules are eliminated because remaining AM5 motherboards only accept DDR5.

---

## 5. Backtracking Search & Optimization (`backtrackSearch`)

[`backtrackSearch`](file:///C:/Repos/NorthBridge/northbridge/src/shared/constraintSolver.ts#L119-L237) searches the pruned domains to find a globally compatible build that maximizes performance within the target budget.

### Key Algorithmic Optimizations

1. **MRV (Minimum Remaining Values) Variable Ordering**:
   Categories are explored in ascending order of domain size:
   ```typescript
   const ordered = [...scope].sort((a, b) => (sortedDomains[a]?.length ?? 0) - (sortedDomains[b]?.length ?? 0));
   ```
   The most constrained category is assigned first, causing incompatible branches to fail early near the root of the search tree.

2. **Domain Value Ordering Heuristic**:
   - **Compute Categories (`CPU`, `GPU`)**: Sorted descending by benchmark score (derived from NanoReview hardware benchmarks). The search explores peak performance candidates first.
   - **Supporting Categories (`Motherboard`, `RAM`, `PSU`, `Case`, `Cooler`, `Storage`)**: Sorted ascending by price (cheapest first). This reserves maximum financial headroom for compute hardware.

3. **Branch-and-Bound Lower Bounding**:
   The engine computes the absolute minimum candidate cost (`minCatCost`) for every category. At depth `index`:
   $$\text{minCostRemaining}(\text{index}) = \sum_{k=\text{index}}^{N} \min_{p \in D_k}(\text{price}(p))$$
   $$\text{If } \text{currentCost} + \text{minCostRemaining}(\text{index}) > \text{budget} \implies \textbf{Prune Branch}$$

4. **Leaf Peripheral Capping**:
   Peripheral categories that do not impact the compute objective (`Storage`, `Case`, `Cooler`) cap their search width at 3 candidates (`if (leafCount > 3) break;`), avoiding combinatorial explosion across functionally equivalent items.

5. **Depth-First Node Limit**:
   A guard threshold (`maxNodes = 25000`) prevents thread starvation on edge-case catalogs, degrading gracefully from guaranteed global optimum to best feasible configuration found.

6. **Variety Jitter**:
   When `variety: true`, subtle score jitter is introduced during value sorting. The solver stores top builds within 12% of the best score (`viable >= bestScore * 0.88`) and randomly selects from this tier, providing diverse yet optimal configurations across successive clicks.

---

## 6. Hybrid Anchor Mode (`solveHybridBuild`)

In [`solveHybridBuild`](file:///C:/Repos/NorthBridge/northbridge/src/shared/constraintSolver.ts#L248-L286):

1. **Seamless Auto-Anchoring**: Any part manually chosen by the user in [`BuilderView.tsx`](file:///C:/Repos/NorthBridge/northbridge/src/views/BuilderView.tsx#L216-L320) is treated as a hard anchor.
2. **Constraint Propagation**: AC-3 propagates outward from the anchors across all open slots.
3. **Scoped Search**: Search scope is restricted strictly to empty slots:
   ```typescript
   const scope = allCategories.filter((c) => !anchors[c] && (pruned[c]?.length ?? 0) > 0);
   ```
4. **Soft Budget Fallback**: If user anchors are too expensive to leave budget for remaining slots, the search re-executes without the strict budget filter. This produces a complete, compatible build and triggers an over-budget advisory banner in the UI.

---

## 7. Workload-Specific Objective Functions

The objective score being maximized is dynamically evaluated via [`evaluateUseCaseEquation`](file:///C:/Repos/NorthBridge/northbridge/src/shared/builderFilterConfig.ts#L322-L366):

- **Gaming**: Heavy GPU prioritization with geometric mean bottleneck penalty:
  $$\text{Score} = (0.65 \cdot \text{GPU} + 0.35 \cdot \text{CPU}) \cdot \min\left(1, \frac{\sqrt{\text{CPU} \cdot \text{GPU}}}{40}\right)$$
- **Editing**: Heavy multi-core CPU compute weighting ($0.60 \cdot \text{CPU} + 0.40 \cdot \text{GPU}$).
- **Office**: Discrete GPU search is bypassed, CPU domain is restricted via `hasIntegratedGraphics`, and unused budget is credited:
  $$\text{Score} = 1.0 \cdot \text{CPU} + 1.0 \cdot \text{Savings}$$
- **Personal / 3D Rendering**: Configurable via admin telemetry settings.

---

## 8. Real-Time UI Integration

The constraint system drives interactive builder features:

1. **Live Picker Forward-Checking ([`availableProductsOf`](file:///C:/Repos/NorthBridge/northbridge/src/views/BuilderView.tsx#L149-L155))**:
   When browsing parts for an empty slot, items incompatible with any existing selection are filtered out live using `pairCompatible`.
2. **Single-Slot Nudge Repair ([`suggestFix`](file:///C:/Repos/NorthBridge/northbridge/src/viewmodels/useBuilderViewModel.ts#L148-L165))**:
   When an incompatibility occurs, the viewmodel executes a 1-slot search holding all other parts fixed:
   $$\text{Objective} = -|\text{CandidatePrice} - \text{CurrentPrice}|$$
   This identifies a compatible replacement that minimizes cost divergence.
