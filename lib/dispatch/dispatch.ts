import { conflictsOf, mergeWindows, type ConflictKind } from "@/lib/board";
import { breaksIn } from "@/lib/planning/position";
import type { PlanningSettings } from "@/lib/planning/settings";
import { subtractWindows } from "@/lib/staffing/roster";
import { toLocalDate } from "@/lib/time";
import { windowsOverlap, type OccupancyWindow, type TimeWindow } from "@/lib/turnaround";
import { coveredMinutes, dutyBlocks, minutesOf, spreadOf, targetOf, usefulMinutes, type Duty } from "./coverage";
import { dispatchDayOf, dispatchRange } from "./day";
import { DISPATCH } from "./limits";

// The dispatcher (docs/spec/kioszto.md): gives the
// windows of the day to the agents of the actual roster. Pure and
// deterministic: the data layer loads the day and writes the changes.
//
// 1. What it may not touch stays (docs/spec/kioszto.md, "Mihez nyúlhat").
// 2. Of its own assignments, in time order, the ones in conflict are released.
// 3. The free windows go, in time order, to the candidate furthest behind.
// 4. For a window with no candidate one assignment may move, if that frees somebody.
// 5. The shifts are evened out: freely in the daily run, by the conditions of
//    docs/spec/kioszto.md, "Lefedettség: az igazságos elosztás mércéje" during the day.

const MINUTE_MS = 60_000;

/** One occupancy window: a part of a task, or a person's place of an ad hoc task. */
export interface DispatchWindow extends OccupancyWindow {
  id: string;
  taskId: string;
  /** The flight, or the ad hoc task: its other tasks and places are for other people. */
  flightId: string;
  adHoc: boolean;
  agentId: string | null;
  /** Set by hand, or locked: also an empty part can be. */
  locked: boolean;
  /** Recorded on, or past the planned status; a window that has begun counts as such by itself. */
  started: boolean;
  /** A trainee or a practical exam is on it: it is tied to its agent. */
  held: boolean;
  /** The rules do not ask for it any more. */
  surplus: boolean;
  /** Already moved for balance on the day. */
  balanced: boolean;
  requires: readonly string[];
  /** With all of these no further task is needed (docs/spec/feladat-szabalyok.md, "Kiértékelés"). */
  prefers: readonly string[];
}

/** A trainee's time next to an agent: taken, but not coverage. */
export interface Practice extends TimeWindow {
  id: string;
  taskId: string;
  flightId: string;
  agentId: string;
}

export interface DispatchInput {
  now: Date;
  mode: "DAILY" | "ROUND";
  /** Every window that touches the shifts, also those of the days next to it. */
  windows: readonly DispatchWindow[];
  practice: readonly Practice[];
  duties: readonly Duty[];
  /** Only these get work: active agents. */
  agents: readonly { id: string; name: string }[];
  qualified: (agentId: string, qualificationId: string, day: string) => boolean;
  settings: PlanningSettings;
}

export type ChangeReason =
  | { kind: "DAILY" }
  | { kind: "OPEN" }
  | { kind: "CONFLICT"; conflicts: ConflictKind[] }
  | { kind: "SURPLUS" }
  /** Moved to free somebody for the other window, which had no candidate. */
  | { kind: "SWAP"; windowId: string }
  /** The spread of the day before and after, in percentage points. */
  | { kind: "BALANCE"; before: number; after: number };

export interface DispatchChange {
  windowId: string;
  from: string | null;
  to: string | null;
  reason: ChangeReason;
}

export type OpenReason = "NO_CANDIDATE" | "LOCKED" | "STARTED" | "HELD";

export interface DispatchResult {
  day: string;
  changes: DispatchChange[];
  /** The windows of the day left with nobody, in time order. */
  open: { windowId: string; reason: OpenReason }[];
}

const byTime = (a: TimeWindow & { id: string }, b: TimeWindow & { id: string }) =>
  a.start.getTime() - b.start.getTime() || a.end.getTime() - b.end.getTime() || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);

interface DutyState {
  duty: Duty;
  useful: number;
  blocks: TimeWindow[];
  /** Whether the break can be kept at all; training may leave no room for it. */
  breakPossible: boolean;
}

interface AgentState {
  id: string;
  name: string;
  duties: DutyState[];
  stretches: TimeWindow[];
  blocks: TimeWindow[];
  practice: Practice[];
  windows: DispatchWindow[];
  /** Goes up with every change of the windows. */
  version: number;
}

const begun = (window: DispatchWindow, now: Date) => window.started || window.start <= now;

/** Why an empty window stays so; null when it may be given to somebody. */
export function closedReason(window: DispatchWindow, now: Date): Exclude<OpenReason, "NO_CANDIDATE"> | null {
  if (window.locked) return "LOCKED";
  if (window.held) return "HELD";
  // An ad hoc task often starts at once: it can be given out until it ends.
  if (window.adHoc ? window.started || window.end <= now : begun(window, now)) return "STARTED";
  return null;
}

export function dispatch(input: DispatchInput): DispatchResult {
  const { now, mode, settings, qualified } = input;
  const day = dispatchDayOf(now);
  const range = dispatchRange(day);

  const hasBreak = ({ duty, blocks }: Pick<DutyState, "duty" | "blocks">, windows: readonly TimeWindow[]) =>
    settings.breakMinutes === 0 ||
    minutesOf(duty) <= settings.breakAfterMinutes ||
    breaksIn(duty, subtractWindows([duty], [...blocks, ...windows]), settings) !== null;

  const agents = new Map<string, AgentState>();
  for (const { id, name } of input.agents) {
    const duties = input.duties
      .filter((duty) => duty.agentId === id)
      .map((duty) => {
        const blocks = dutyBlocks(duty);
        return { duty, blocks, useful: usefulMinutes(duty, settings), breakPossible: hasBreak({ duty, blocks }, []) };
      });
    agents.set(id, {
      id,
      name,
      duties,
      stretches: mergeWindows(duties.flatMap(({ duty }) => duty.segments.filter((segment) => segment.operative))),
      blocks: duties.flatMap(({ blocks }) => blocks),
      practice: input.practice.filter((practice) => practice.agentId === id),
      windows: [],
      version: 0,
    });
  }

  // --- What the dispatcher may touch ---
  const inDay = (window: TimeWindow) => window.start >= range.start && window.start < range.end;
  const own = (window: DispatchWindow) => !!window.agentId && inDay(window) && !begun(window, now) && !window.locked && !window.held;

  const sorted = [...input.windows].sort(byTime);
  const owner = new Map<string, string | null>(sorted.map((window) => [window.id, window.agentId]));
  const reasons = new Map<string, ChangeReason>();
  const give = (window: DispatchWindow, agent: AgentState) => {
    agent.windows.push(window);
    agent.version++;
    owner.set(window.id, agent.id);
  };
  const take = (window: DispatchWindow, agent: AgentState) => {
    agent.windows = agent.windows.filter((other) => other.id !== window.id);
    agent.version++;
    owner.set(window.id, null);
  };

  // --- Whether an agent can take a window ---
  const lacks = (agentId: string, ids: readonly string[], window: TimeWindow) =>
    ids.length === 0 ? 0 : ids.filter((id) => !qualified(agentId, id, toLocalDate(window.start))).length;
  const conflicts = (agent: AgentState, window: DispatchWindow): ConflictKind[] => {
    const kinds = conflictsOf(window, [...agent.windows, ...agent.practice], agent.stretches, agent.blocks);
    return lacks(agent.id, window.requires, window) > 0 ? [...kinds, "QUALIFICATION"] : kinds;
  };
  const isCandidate = (agent: AgentState, window: DispatchWindow) =>
    conflicts(agent, window).length === 0 &&
    agent.duties.every(
      (state) => !state.breakPossible || !windowsOverlap(state.duty, window) || hasBreak(state, [...agent.windows, ...agent.practice, window]),
    );

  // --- 1–2. What stays, and what is released ---
  const free: DispatchWindow[] = [];
  const mine: DispatchWindow[] = [];
  for (const window of sorted) {
    if (!window.agentId) {
      if (inDay(window) && !window.surplus && !closedReason(window, now)) free.push(window);
    } else if (own(window)) mine.push(window);
    else agents.get(window.agentId)?.windows.push(window);
  }
  for (const window of mine) {
    const agent = agents.get(window.agentId!);
    // Somebody no longer active has no shift to work in.
    const kinds: ConflictKind[] = agent ? conflicts(agent, window) : ["OUTSIDE_SHIFT"];
    if (!window.surplus && kinds.length === 0) {
      agent!.windows.push(window);
      continue;
    }
    owner.set(window.id, null);
    reasons.set(window.id, window.surplus ? { kind: "SURPLUS" } : { kind: "CONFLICT", conflicts: kinds });
    if (!window.surplus) free.push(window);
  }

  // --- 3. The free windows, to whoever is furthest behind their target ---
  const covered = (agent: AgentState, { duty }: DutyState, windows: readonly DispatchWindow[] = agent.windows) => coveredMinutes(duty, windows);
  const targets = new Map<string, number>();
  {
    const sums = new Map<string, { work: number; useful: number }>();
    const sumOf = (key: string) => sums.get(key) ?? sums.set(key, { work: 0, useful: 0 }).get(key)!;
    for (const agent of agents.values()) {
      for (const state of agent.duties) {
        if (state.useful === 0) continue;
        const sum = sumOf(state.duty.day);
        sum.work += covered(agent, state);
        sum.useful += state.useful;
      }
    }
    for (const window of free) sumOf(day).work += minutesOf(window);
    for (const [key, { work, useful }] of sums) targets.set(key, targetOf(work, useful));
  }
  const behind = (agent: AgentState, window: TimeWindow) => {
    const state = agent.duties.find(({ duty }) => windowsOverlap(duty, window));
    return state ? targets.get(state.duty.day)! * state.useful - covered(agent, state) || 0 : 0;
  };
  const candidatesFor = (window: DispatchWindow) =>
    [...agents.values()]
      .filter((agent) => isCandidate(agent, window))
      .map((agent) => ({ agent, lacking: lacks(agent.id, window.prefers, window), behind: behind(agent, window) }))
      .sort((a, b) => a.lacking - b.lacking || b.behind - a.behind || a.agent.name.localeCompare(b.agent.name, "hu") || (a.agent.id < b.agent.id ? -1 : 1));
  const giveOut = (window: DispatchWindow, agent: AgentState) => {
    give(window, agent);
    if (!reasons.has(window.id)) reasons.set(window.id, { kind: mode === "DAILY" ? "DAILY" : "OPEN" });
  };
  for (const window of free.sort(byTime)) {
    const [first] = candidatesFor(window);
    if (first) giveOut(window, first.agent);
  }

  // --- 4. One assignment moved for a window nobody could take ---
  const leadEnd = new Date(now.getTime() + DISPATCH.moveLeadMinutes * MINUTE_MS);
  /** During the day what starts soon stays where it is. */
  const inTime = (window: DispatchWindow) => mode === "DAILY" || window.start >= leadEnd;
  const without = (agent: AgentState, window: DispatchWindow) => ({ ...agent, windows: agent.windows.filter((other) => other !== window) });
  const mayMove = new Set([...mine, ...free].filter(inTime).map((window) => window.id));
  for (const window of free) {
    if (owner.get(window.id)) continue;
    // An earlier move may have freed somebody for this one too.
    const [first] = candidatesFor(window);
    if (first) {
      giveOut(window, first.agent);
      continue;
    }
    let best: { agent: AgentState; moved: DispatchWindow; to: AgentState; lacking: number; behind: number } | null = null;
    for (const agent of agents.values()) {
      for (const moved of [...agent.windows].sort(byTime)) {
        // A flight's task does not make room for an ad hoc one (docs/spec/kioszto.md, "Hogyan oszt ki").
        if (!mayMove.has(moved.id) || (window.adHoc && !moved.adHoc) || !isCandidate(without(agent, moved), window)) continue;
        const target = candidatesFor(moved).find((other) => other.agent !== agent);
        if (!target) continue;
        const lacking = lacks(agent.id, window.prefers, window) + target.lacking;
        if (!best || lacking < best.lacking || (lacking === best.lacking && target.behind > best.behind)) best = { agent, moved, to: target.agent, lacking, behind: target.behind };
      }
    }
    if (!best) continue;
    take(best.moved, best.agent);
    give(best.moved, best.to);
    if (!reasons.has(best.moved.id)) reasons.set(best.moved.id, { kind: "SWAP", windowId: window.id });
    giveOut(window, best.agent);
  }

  // --- 5. Balance ---
  const movable = new Set(
    [...mine, ...free]
      .filter((window) => owner.get(window.id))
      // During the day what this round has just given out is left alone.
      .filter((window) => mode === "DAILY" || (!reasons.has(window.id) && !window.balanced && inTime(window)))
      .map((window) => window.id),
  );
  const shifts = [...agents.values()]
    .flatMap((agent) => agent.duties.filter(({ duty, useful }) => duty.day === day && useful > 0).map((state) => ({ agent, state, ratio: 0, index: 0 })))
    .sort((a, b) => a.agent.name.localeCompare(b.agent.name, "hu") || (a.state.duty.id < b.state.duty.id ? -1 : 1));
  type ShiftState = (typeof shifts)[number];
  const ratioOf = (shift: ShiftState, windows?: readonly DispatchWindow[]) => covered(shift.agent, shift.state, windows) / shift.state.useful;
  shifts.forEach((shift, index) => Object.assign(shift, { ratio: ratioOf(shift), index }));
  const target = targets.get(day) ?? 0;

  /** Whether the new ratios are better: in the daily run also when only the shifts between the two extremes get closer. */
  const better = (a: ShiftState, ra: number, b: ShiftState, rb: number, others: readonly number[], spread: number) => {
    const off = (ratio: number) => (ratio - target) ** 2;
    const gain = off(a.ratio) + off(b.ratio) - off(ra) - off(rb);
    if (mode === "ROUND" ? gain <= -1e-9 : gain <= 1e-9) return null;
    const after = spreadOf([...others, ra, rb]);
    return after < spread || (mode === "DAILY" && after === spread) ? { after, gain } : null;
  };
  type Step = { a: ShiftState; b: ShiftState; give: DispatchWindow; back: DispatchWindow | null; after: number; gain: number };
  const isBetterStep = (step: Step, best: Step | null) => !best || step.after < best.after || (step.after === best.after && step.gain > best.gain);

  // A pair with nothing to win is not looked at again until one of the two changes.
  const settled = new Map<number, string>();

  /** The first pair with something to win, from the most to the least covered shift. */
  const nextStep = (spread: number, swap: boolean): Step | null => {
    const order = [...shifts].sort((x, y) => y.ratio - x.ratio);
    /** The largest and the smallest ratio without the two: they are at the ends of the order. */
    const extremes = (a: ShiftState, b: ShiftState) => {
      const other = (shift: ShiftState) => shift !== a && shift !== b;
      return [order.find(other), order.findLast(other)].flatMap((shift) => (shift ? [shift.ratio] : []));
    };
    for (const a of order) {
      const offered = a.agent.windows.filter((window) => movable.has(window.id) && windowsOverlap(a.state.duty, window)).sort(byTime);
      if (offered.length === 0) continue;
      for (const b of order.toReversed()) {
        if (b.ratio >= a.ratio) break;
        if (b.agent === a.agent) continue;
        const pair = (a.index * shifts.length + b.index) * 2 + (swap ? 1 : 0);
        const versions = `${a.agent.version}:${b.agent.version}`;
        if (settled.get(pair) === versions) continue;
        const others = extremes(a, b);
        let best: Step | null = null;
        const returned = swap ? b.agent.windows.filter((window) => movable.has(window.id) && windowsOverlap(b.state.duty, window)).sort(byTime) : [null];
        for (const window of offered) {
          if (lacks(b.agent.id, window.prefers, window) > lacks(a.agent.id, window.prefers, window)) continue;
          for (const back of returned) {
            if (back && lacks(a.agent.id, back.prefers, back) > lacks(b.agent.id, back.prefers, back)) continue;
            const left = without(a.agent, window);
            const right = back ? without(b.agent, back) : b.agent;
            const found = better(a, ratioOf(a, back ? [...left.windows, back] : left.windows), b, ratioOf(b, [...right.windows, window]), others, spread);
            if (!found) continue;
            const step = { a, b, give: window, back, ...found };
            if (isBetterStep(step, best) && isCandidate(right, window) && (!back || isCandidate(left, back))) best = step;
          }
        }
        if (best) return best;
        settled.set(pair, versions);
      }
    }
    return null;
  };
  const move = (window: DispatchWindow, from: ShiftState, to: ShiftState, before: number, after: number) => {
    take(window, from.agent);
    give(window, to.agent);
    const reason = reasons.get(window.id);
    if (!reason) reasons.set(window.id, { kind: "BALANCE", before, after });
    else if (reason.kind === "BALANCE") reason.after = after;
    if (mode === "ROUND") movable.delete(window.id);
  };
  if (shifts.length > 1) {
    let spread = spreadOf(shifts.map((shift) => shift.ratio));
    // Every step lowers the sum of the squares or the spread, so it ends; the limit is for safety.
    for (let steps = 0; steps < 2000 && (mode === "DAILY" || spread >= DISPATCH.balanceSpread); steps++) {
      const step = nextStep(spread, false) ?? (mode === "DAILY" ? nextStep(spread, true) : null);
      if (!step) break;
      move(step.give, step.a, step.b, spread, step.after);
      if (step.back) move(step.back, step.b, step.a, spread, step.after);
      // Two shifts of one agent share its windows.
      for (const shift of shifts) if (shift.agent === step.a.agent || shift.agent === step.b.agent) shift.ratio = ratioOf(shift);
      spread = spreadOf(shifts.map((shift) => shift.ratio));
    }
  }

  return {
    day,
    changes: sorted.flatMap((window) => {
      const to = owner.get(window.id)!;
      return to === window.agentId ? [] : [{ windowId: window.id, from: window.agentId, to, reason: reasons.get(window.id)! }];
    }),
    open: sorted.flatMap((window) =>
      owner.get(window.id) || !inDay(window) || window.surplus ? [] : [{ windowId: window.id, reason: window.agentId ? ("NO_CANDIDATE" as const) : (closedReason(window, now) ?? "NO_CANDIDATE") }],
    ),
  };
}
