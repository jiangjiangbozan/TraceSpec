/**
 * IPC 通道常量。
 *
 * 需求：Renderer 与 Main 的通道名集中定义，禁止在组件里写字符串字面量。
 */

/** IPC 通道名表。 */
export const IPC_CHANNELS = {
  AGENT_COMPARE: 'agents:compare',
  AGENT_EVENTS: 'agents:events',
  AGENT_LIST: 'agents:list',
  AGENT_READ: 'agents:read',
  AGENT_SCAN: 'agents:scan',
  AGENT_WRITE: 'agents:write',
  AGENT_SCOPE: 'agents:scope',
  DATA_LOCATION: 'settings:dataLocation',
  GIT_ANALYZE: 'git:analyze',
  GIT_CONTRIBUTOR_ADD: 'git:contributorAdd',
  GIT_CONTRIBUTORS: 'git:contributors',
  GIT_DETECT_REPOSITORY: 'git:detectRepository',
  GIT_ENVIRONMENT: 'git:environment',
  REPORT_DETAIL: 'report:detail',
  REPORT_GENERATE: 'report:generate',
  REPORT_LIST: 'report:list',
  PROJECT_ADD: 'project:add',
  PROJECT_LIST: 'project:list',
  PROJECT_RELOCATE: 'project:relocate',
  PROJECT_REMOVE: 'project:remove',
  PROJECT_SELECT_DIRECTORY: 'project:selectDirectory',
} as const;

/** 通道名联合类型。 */
export type IpcChannel = (typeof IPC_CHANNELS)[keyof typeof IPC_CHANNELS];
