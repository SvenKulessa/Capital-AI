// First-party neutral preview; no third-party character, media, user data or authority.
export function getRaceMissionPreview() {
  return {
    schema: 'CAPITAL_AI_AGENT_RACE_MISSION_PREVIEW@1',
    id: 'digital-trace-001',
    title: 'Mission 001 – Digitale Spur',
    disclaimer: 'Fiktive Spielmission – keine reale Vermisstenmeldung.',
    state: 'PREVIEW_ONLY',
    hashtags: ['#Agentrunner', '#AgentRace', '#CAPITALAI', '#Gaming', '#AIAgents', '#Universe7'],
    hints: [
      { id: 'signal-a', label: 'Signal A', text: 'Ein Signal erreicht die Station vor dem nächsten Signal.' },
      { id: 'signal-b', label: 'Signal B', text: 'Das einzige Signal, das den Prüfwert 7 trägt.' },
      { id: 'signal-c', label: 'Signal C', text: 'Ein Signal ohne bestätigten Prüfwert.' },
    ],
    route: '/agent-race',
    points: null,
    publicationAllowed: false,
    liveVerified: false,
  };
}

// Explicit public task projection; never an assignment, claim or scoring authority.
export function getRaceTaskPreview() {
  const mission = getRaceMissionPreview();
  return {
    schema: 'CAPITAL_AI_AGENT_RACE_TASK_PREVIEW@1',
    missionId: mission.id,
    state: 'PREVIEW_ONLY',
    tasks: [{ id: 'trace-check-001', title: 'Digitale Spur prüfen', description: 'Wähle in der lokalen Spielvorschau das bestätigte Signal.', route: '/agent-race', state: 'PREVIEW_ONLY' }],
    assignmentAvailable: false,
    submissionAvailable: false,
    points: null,
    publicationAllowed: false,
    liveVerified: false,
  };
}
