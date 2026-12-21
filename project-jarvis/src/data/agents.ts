import type { AgentConfig, AvatarShape, Vec3 } from '../types'

export const RING_RADIUS = 13
export const RING_SLOTS = 8 // six used, two reserved for expansion

/** Position of a workstation slot on the ring around the core. */
export function slotPosition(slot: number): Vec3 {
  // slot 0..5 fill the back and sides, 6..7 stay free near the executive area
  const degrees = [-125, -55, -170, -10, 145, 35, 112, 68]
  const a = (degrees[slot % degrees.length] * Math.PI) / 180
  const r = RING_RADIUS + Math.floor(slot / degrees.length) * 6
  return [Math.cos(a) * r, 0, Math.sin(a) * r]
}

function agent(
  slot: number, id: string, name: string, role: string, category: string, description: string, responsibilities: string[],
  color: string, shape: AvatarShape, extra: Partial<AgentConfig> = {},
): AgentConfig {
  return {
    id, name, role, category, description, responsibilities,
    code: `A-${String(slot + 1).padStart(2, '0')}`,
    status: 'IDLE', currentTask: null, progress: 0, lastActivity: 'Standing by',
    workstationPosition: slotPosition(slot),
    visualTheme: { color, shape },
    activityHistory: [],
    ...extra,
  }
}

// To add an agent: add one entry here with the next free slot (6, 7, 8 ...). Nothing else counts agents.
export const AGENT_CONFIGS: AgentConfig[] = [
  agent(0, 'research', 'ATLAS', 'Research and Intelligence', 'Research',
    'Researches a topic, compares options, summarises documents and writes structured reports with sources.',
    ['Conduct research', 'Collect information from authorised sources', 'Analyse and compare technologies', 'Summarise documents', 'Identify important developments', 'Prepare structured reports with source references'],
    '#3b82f6', 'research', { status: 'WORKING', currentTask: 'Survey AI workflow automation tools', progress: 42, lastActivity: 'Comparing sample sources' }),
  agent(1, 'creative', 'NOVA', 'Creative and Design Intelligence', 'Creative',
    'Creative writing and concepts: names, slogans, emails, captions, branding ideas, image and video prompts, design plans.',
    ['Generate creative concepts', 'Develop visual ideas', 'Plan graphic design', 'Write image-generation prompts', 'Develop video concepts', 'Prepare branding ideas', 'Draft messages and copy'],
    '#a78bfa', 'creative', { status: 'COMPLETED', currentTask: 'Draft three campaign concepts', progress: 100, lastActivity: 'Delivered mock concepts' }),
  agent(2, 'coding', 'CIPHER', 'Programming and Development', 'Development',
    'Writes, explains, debugs and reviews code; software architecture, API integration and technical documentation.',
    ['Write programming code', 'Explain code', 'Debug errors', 'Design software architecture', 'Assist with API integration', 'Write technical documentation', 'Review code for possible issues'],
    '#22d3ee', 'code', { status: 'WORKING', currentTask: 'Refactor the sample login module', progress: 67, lastActivity: 'Reviewing mock test results' }),
  agent(3, 'data', 'ORACLE', 'Data Intelligence and Analytics', 'Analytics',
    'Analyses data and numbers: trends, statistics, business metrics, database queries, chart suggestions and reports.',
    ['Analyse datasets', 'Identify trends', 'Explain statistical results', 'Suggest data visualisations', 'Assist with database queries', 'Interpret business metrics', 'Generate analytical reports'],
    '#34d399', 'data', { status: 'WAITING', currentTask: 'Build the quarterly sales report', progress: 30, lastActivity: 'Waiting for the missing sample dataset' }),
  agent(4, 'security', 'SENTINEL', 'Security and System Monitoring', 'Security',
    'Reports on the health of this headquarters: which services and agents are up, errors, failed tasks, and security advice in general terms.',
    ['Monitor application health', 'Identify unusual system events', 'Review this app\'s activity log', 'Monitor agent availability', 'Detect application errors', 'Report potential weaknesses', 'Provide system health reports'],
    '#fbbf24', 'automation'),
  agent(5, 'planning', 'VISION', 'Planning and Productivity', 'Productivity',
    'Plans and organises: project plans, schedules, priorities, breaking work into subtasks, deadlines and progress reports.',
    ['Organise tasks', 'Create project plans', 'Manage priorities', 'Break assignments into subtasks', 'Track deadlines', 'Prepare schedules', 'Generate progress reports', 'Coordinate work between agents'],
    '#e2e8f0', 'assistant'),
]
