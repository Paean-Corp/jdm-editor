// Config shapes of kawo's custom nodes, as kawo parses them (see kawo `src/estau_nodes/`).
// In the graph they stay `customNode`s: `{ type: 'customNode', content: { kind, config } }`.
// kawo rejects wrong types, so numbers stay numbers and empty optional fields are left out.

export enum KawoKind {
  Approval = 'approvalNode',
  Quorum = 'quorumNode',
  Timer = 'timerNode',
  HttpGet = 'httpGetNode',
  Llm = 'llmNode',
}

// Must match kawo's `EmployeeRole` enum (src/estau_nodes/delayed/approval_node.rs).
export const EMPLOYEE_ROLES = [
  { value: 'admin', label: 'Admin' },
  { value: 'claims_officer', label: 'Claims officer' },
  { value: 'underwriter', label: 'Underwriter' },
  { value: 'finance', label: 'Finance' },
  { value: 'legal', label: 'Legal' },
  { value: 'audit', label: 'Audit' },
] as const;

export type EmployeeRole = (typeof EMPLOYEE_ROLES)[number]['value'];

// kawo also accepts `{ user: uuid }`, the editor only offers roles but keeps users it loads.
export type Approver = { role: EmployeeRole } | { user: string };

export type ApprovalConfig = {
  approver?: Approver;
  title?: string;
  description?: string;
};

export type QuorumConfig = {
  approvers?: Approver[];
  required?: number;
  title?: string;
  description?: string;
};

export type TimerConfig = { duration?: string; until?: string };

export type RetryPolicy = {
  max_attempts?: number;
  initial_delay_ms?: number;
  max_delay_ms?: number;
};

export type HttpGetConfig = {
  endpoint?: string;
  path?: string;
  query?: Record<string, string>;
  into?: string;
  retry?: RetryPolicy;
};

// `model` names a model configured where kawo's `llm` endpoint points (http-node-testbed's
// LLM_MODELS). `output_schema` is JSON text, like input node schemas; kawo also takes an object.
export type LlmConfig = {
  model?: string;
  prompt?: string;
  input?: Record<string, string>;
  output_schema?: string;
  into?: string;
  retry?: RetryPolicy;
};

export const DEFAULT_INTO = 'http';
export const DEFAULT_LLM_INTO = 'llm';
export const DEFAULT_RETRY: Required<RetryPolicy> = { max_attempts: 4, initial_delay_ms: 500, max_delay_ms: 30000 };
export const DEFAULT_LLM_RETRY: Required<RetryPolicy> = { ...DEFAULT_RETRY, max_attempts: 2 };
export const MAX_ATTEMPTS_LIMIT = 10;

export const LLM_SCHEMA_EXAMPLE = `{
  "type": "object",
  "properties": {
    "verdict": { "type": "string", "enum": ["pay", "review", "deny"] },
    "reason": { "type": "string" }
  },
  "required": ["verdict", "reason"],
  "additionalProperties": false
}`;

/** Problems with a config, by field. `_` is for the config as a whole. */
export type ConfigIssues = Record<string, string>;

const isObject = (v: unknown): v is Record<string, any> => typeof v === 'object' && v !== null && !Array.isArray(v);

export const asObject = <T extends object>(v: unknown): T => (isObject(v) ? (v as T) : ({} as T));

/** Returns a copy of `config` with `key` set, or removed when `value` is empty. */
export const withField = <T extends object>(config: T, key: keyof T & string, value: unknown): T => {
  const next = { ...config } as Record<string, unknown>;
  if (value === undefined || value === null || value === '') {
    delete next[key];
  } else {
    next[key] = value;
  }
  return next as T;
};

export const roleLabel = (role: string) => EMPLOYEE_ROLES.find((r) => r.value === role)?.label ?? role;

const isRole = (v: unknown): v is EmployeeRole => EMPLOYEE_ROLES.some((r) => r.value === v);

const approverIssue = (approver: unknown): string | undefined => {
  if (!isObject(approver)) return 'Pick an approver role';
  if ('user' in approver && typeof approver.user === 'string' && Object.keys(approver).length === 1) return undefined;
  if ('role' in approver && Object.keys(approver).length === 1) {
    return isRole(approver.role) ? undefined : `Unknown role "${approver.role}"`;
  }
  return 'Approver must be a role';
};

const optionalTextIssues = (config: Record<string, unknown>, issues: ConfigIssues) => {
  ['title', 'description'].forEach((key) => {
    if (key in config && typeof config[key] !== 'string') issues[key] = `${key} must be text`;
  });
};

export const validateApproval = (raw: unknown): ConfigIssues => {
  const config = asObject<ApprovalConfig>(raw);
  const issues: ConfigIssues = {};
  const approver = approverIssue(config.approver);
  if (approver) issues.approver = approver;
  optionalTextIssues(config, issues);
  return issues;
};

export const validateQuorum = (raw: unknown): ConfigIssues => {
  const config = asObject<QuorumConfig>(raw);
  const issues: ConfigIssues = {};
  const approvers = Array.isArray(config.approvers) ? config.approvers : [];
  if (approvers.length === 0) {
    issues.approvers = 'Add at least one seat';
  } else {
    const users = new Set<string>();
    approvers.forEach((a, i) => {
      const issue = approverIssue(a);
      if (issue) {
        issues[`approvers.${i}`] = issue;
      } else if ('user' in a) {
        if (users.has(a.user)) issues[`approvers.${i}`] = 'This user already has a seat';
        users.add(a.user);
      }
    });
  }
  const { required } = config;
  if (typeof required !== 'number' || !Number.isInteger(required)) {
    issues.required = 'Enter how many approvals are required';
  } else if (required < 1 || required > Math.max(approvers.length, 1)) {
    issues.required = `Must be between 1 and the number of seats (${approvers.length})`;
  }
  optionalTextIssues(config, issues);
  return issues;
};

// Units accepted by humantime::parse_duration, which kawo uses.
const HUMANTIME_UNITS = [
  'nanos', 'nsec', 'ns', 'usec', 'us', 'µs', 'millis', 'msec', 'ms',
  'seconds', 'second', 'secs', 'sec', 's', 'minutes', 'minute', 'mins', 'min', 'm',
  'hours', 'hour', 'hrs', 'hr', 'h', 'days', 'day', 'd', 'weeks', 'week', 'wks', 'wk', 'w',
  'months', 'month', 'M', 'years', 'year', 'yrs', 'yr', 'y',
]; // prettier-ignore
const DURATION_PART = new RegExp(`^(\\d+(?:\\.\\d+)?)\\s*(${HUMANTIME_UNITS.join('|')})$`);

export const isHumantimeDuration = (value: string): boolean => {
  const parts = value.trim().match(/\d+(?:\.\d+)?\s*[A-Za-zµ]+/g);
  if (!parts || parts.join('').replace(/\s/g, '') !== value.replace(/\s/g, '')) return false;
  return parts.every((p) => DURATION_PART.test(p.trim()));
};

const DOT_PATH = /^[^.\s]+(\.[^.\s]+)*$/;

export const validateTimer = (raw: unknown): ConfigIssues => {
  const config = asObject<Record<string, unknown>>(raw);
  const keys = Object.keys(config);
  const issues: ConfigIssues = {};
  const extra = keys.filter((k) => k !== 'duration' && k !== 'until');
  if (extra.length > 0) issues._ = `Unknown field ${extra.join(', ')}`;
  if ('duration' in config && 'until' in config) {
    issues._ = 'Set either a duration or a date, not both';
  } else if ('duration' in config) {
    const d = config.duration;
    if (typeof d !== 'string' || d.trim() === '') issues.duration = 'Enter a duration';
    else if (!isHumantimeDuration(d)) issues.duration = `"${d}" is not a duration, e.g. 90s, 2h 30m, 14d`;
  } else if ('until' in config) {
    const u = config.until;
    if (typeof u !== 'string' || u.trim() === '') issues.until = 'Enter the path of a date in the input';
    else if (!DOT_PATH.test(u)) issues.until = 'Use a dot path like policy.start_date';
  } else {
    issues._ = 'Choose a duration or a date to wait for';
  }
  return issues;
};

export const validateHttpGet = (raw: unknown): ConfigIssues => {
  const config = asObject<Record<string, any>>(raw);
  const issues: ConfigIssues = {};
  const known = ['endpoint', 'path', 'query', 'into', 'retry'];
  const extra = Object.keys(config).filter((k) => !known.includes(k));
  if (extra.length > 0) issues._ = `Unknown field ${extra.join(', ')}`;

  if (typeof config.endpoint !== 'string' || config.endpoint.trim() === '') issues.endpoint = 'Enter an endpoint name';

  const path = config.path;
  if (typeof path !== 'string' || path === '') issues.path = 'Enter a path';
  else if (!path.startsWith('/')) issues.path = 'Path must start with /';
  else if (path.split('/').some((s) => s === '..')) issues.path = 'Path can\'t contain ".."';
  else if (unclosedTemplate(path)) issues.path = 'Unclosed {{ in path';

  if ('query' in config) {
    if (!isObject(config.query) || Object.values(config.query).some((v) => typeof v !== 'string')) {
      issues.query = 'Query values must be text';
    } else if (Object.values(config.query).some(unclosedTemplate)) {
      issues.query = 'Unclosed {{ in a query value';
    }
  }

  if ('into' in config && (typeof config.into !== 'string' || config.into.trim() === '')) {
    issues.into = 'Output key must be text';
  }

  retryIssues(config, DEFAULT_RETRY, issues);
  return issues;
};

const retryIssues = (config: Record<string, any>, defaults: Required<RetryPolicy>, issues: ConfigIssues) => {
  if (!('retry' in config)) return;
  const retry = config.retry;
  if (!isObject(retry)) {
    issues.retry = 'Retry must be an object';
    return;
  }
  (['max_attempts', 'initial_delay_ms', 'max_delay_ms'] as const).forEach((k) => {
    if (k in retry && (typeof retry[k] !== 'number' || !Number.isInteger(retry[k]) || retry[k] < 0)) {
      issues[`retry.${k}`] = 'Must be a whole number';
    }
  });
  const attempts = retry.max_attempts ?? defaults.max_attempts;
  if (!issues['retry.max_attempts'] && (attempts < 1 || attempts > MAX_ATTEMPTS_LIMIT)) {
    issues['retry.max_attempts'] = `Must be between 1 and ${MAX_ATTEMPTS_LIMIT}`;
  }
};

/** Why `text` isn't a usable output schema (JSON, `"type": "object"`), or undefined. */
export const outputSchemaIssue = (text: unknown): string | undefined => {
  if (typeof text !== 'string' || text.trim() === '') return 'Describe the answer with a JSON schema';
  let schema: unknown;
  try {
    schema = JSON.parse(text);
  } catch (e) {
    return `Not valid JSON: ${(e as Error).message}`;
  }
  if (!isObject(schema) || schema.type !== 'object') return 'The schema must have "type": "object"';
  if (!isObject(schema.properties) || Object.keys(schema.properties).length === 0) {
    return 'List the answer\'s fields under "properties"';
  }
  return undefined;
};

export const validateLlm = (raw: unknown): ConfigIssues => {
  const config = asObject<Record<string, any>>(raw);
  const issues: ConfigIssues = {};
  const known = ['model', 'prompt', 'input', 'output_schema', 'into', 'retry'];
  const extra = Object.keys(config).filter((k) => !known.includes(k));
  if (extra.length > 0) issues._ = `Unknown field ${extra.join(', ')}`;

  if (typeof config.model !== 'string' || config.model.trim() === '') issues.model = 'Enter a model name';

  if (typeof config.prompt !== 'string' || config.prompt.trim() === '') issues.prompt = 'Enter a prompt';
  else if (unclosedTemplate(config.prompt)) issues.prompt = 'Unclosed {{ in the prompt';

  if ('input' in config) {
    if (!isObject(config.input) || Object.values(config.input).some((v) => typeof v !== 'string' || v.trim() === '')) {
      issues.input = 'Each input needs an expression';
    }
  }

  // kawo takes an object too, the editor only edits text
  if (!isObject(config.output_schema)) {
    const schema = outputSchemaIssue(config.output_schema);
    if (schema) issues.output_schema = schema;
  }

  if ('into' in config && (typeof config.into !== 'string' || config.into.trim() === '')) {
    issues.into = 'Output key must be text';
  }
  retryIssues(config, DEFAULT_LLM_RETRY, issues);
  return issues;
};

const unclosedTemplate = (s: string) => {
  let rest = s;
  for (let start = rest.indexOf('{{'); start !== -1; start = rest.indexOf('{{')) {
    const end = rest.indexOf('}}', start + 2);
    if (end === -1) return true;
    rest = rest.slice(end + 2);
  }
  return false;
};

/** Suggested `into` for an HTTP node, from its endpoint name. */
export const suggestInto = (endpoint?: string) => {
  const s = (endpoint ?? '')
    .trim()
    .replace(/[^A-Za-z0-9_]+/g, '_')
    .replace(/^_+|_+$/g, '');
  return s.length > 0 ? s : undefined;
};

const shortUser = (user: string) => `user ${user.slice(0, 8)}${user.length > 8 ? '…' : ''}`;

const approverText = (a: unknown) => {
  if (!isObject(a)) return '?';
  if (typeof a.role === 'string') return a.role;
  if (typeof a.user === 'string') return shortUser(a.user);
  return '?';
};

// One-line summaries for the graph card.

export const approvalSummary = (raw: unknown) => {
  const config = asObject<ApprovalConfig>(raw);
  return config.approver ? `Approval · ${approverText(config.approver)}` : 'Approval · no approver';
};

export const quorumSummary = (raw: unknown) => {
  const config = asObject<QuorumConfig>(raw);
  const seats = Array.isArray(config.approvers) ? config.approvers.length : 0;
  return `Quorum · ${typeof config.required === 'number' ? config.required : '?'} of ${seats}`;
};

export const timerSummary = (raw: unknown) => {
  const config = asObject<TimerConfig>(raw);
  if (typeof config.duration === 'string' && config.duration && !('until' in config)) {
    return `Timer · ${config.duration}`;
  }
  if (typeof config.until === 'string' && config.until && !('duration' in config)) {
    return `Timer · until ${config.until}`;
  }
  return 'Timer · not set';
};

export const httpGetSummary = (raw: unknown) => {
  const config = asObject<HttpGetConfig>(raw);
  const endpoint = config.endpoint || '?';
  const path = typeof config.path === 'string' ? config.path : '';
  const template = path.indexOf('{{');
  let shown = template === -1 ? path : `${path.slice(0, template)}…`;
  if (shown.length > 24) shown = `${shown.slice(0, 23)}…`;
  return `GET ${endpoint} ${shown}`.trim();
};

export const llmSummary = (raw: unknown) => {
  const config = asObject<LlmConfig>(raw);
  const model = config.model || '?';
  let prompt = typeof config.prompt === 'string' ? config.prompt.trim().split('\n')[0] : '';
  if (prompt.length > 28) prompt = `${prompt.slice(0, 27)}…`;
  return `LLM ${model}${prompt ? ` · ${prompt}` : ''}`;
};
