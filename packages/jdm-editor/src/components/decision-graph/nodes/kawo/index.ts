import { approvalNode } from './approval-node';
import { httpGetNode } from './http-get-node';
import { llmNode } from './llm-node';
import { quorumNode } from './quorum-node';
import { timerNode } from './timer-node';

export { EMPLOYEE_ROLES, KawoKind } from './kawo-config';

/** kawo's node types, always available as `customNode`s next to the ones passed in `customNodes`. */
export const kawoNodes = [approvalNode, quorumNode, timerNode, httpGetNode, llmNode];
