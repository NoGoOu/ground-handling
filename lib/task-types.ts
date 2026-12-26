/** The agents of a task, as stored: the arrival agent and the departure agent. */
export interface TaskAgents {
  id: string;
  arrivalAgentId: string | null;
  departureAgentId: string | null;
}

/**
 * The agents of a task who also work another task of the same flight: the
 * tasks of a flight are for different people, so this only warns
 * (docs/spec/jaratok.md, "Feladattípusok").
 */
export function agentsOnOtherTasks(task: TaskAgents, flightTasks: readonly TaskAgents[]): string[] {
  const agentsOf = (t: TaskAgents) => [t.arrivalAgentId, t.departureAgentId].filter((id): id is string => !!id);
  const others = new Set(flightTasks.filter((t) => t.id !== task.id).flatMap(agentsOf));
  return [...new Set(agentsOf(task))].filter((id) => others.has(id));
}
