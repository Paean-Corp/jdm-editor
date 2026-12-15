import type { Meta, StoryObj } from '@storybook/react';
import React, { useState } from 'react';

import { DecisionGraph } from '../../dg';
import type { DecisionGraphType } from '../../dg-types';

const meta: Meta<typeof DecisionGraph> = {
  title: 'Decision Graph/kawo nodes',
  component: DecisionGraph,
};

export default meta;

type Story = StoryObj<typeof DecisionGraph>;

const node = (id: string, name: string, x: number, content: object, type = 'customNode', y = 100) => ({
  id,
  name,
  type,
  position: { x, y },
  content,
});

const kawoGraph: DecisionGraphType = {
  nodes: [
    node('input', 'request', 0, {}, 'inputNode'),
    node('http', 'coverage', 260, {
      kind: 'httpGetNode',
      config: {
        endpoint: 'coverage_api',
        path: '/members/{{ member.id }}/coverage',
        query: { date: '{{ claim.date }}' },
        into: 'coverage',
        retry: { max_attempts: 4, initial_delay_ms: 500, max_delay_ms: 30000 },
      },
    }),
    node(
      'llm',
      'claim review',
      260,
      {
        kind: 'llmNode',
        config: {
          model: 'fast',
          prompt: 'You review insurance claims for {{ organization }}. Flag anything unusual.',
          input: { amount: 'lump_sum', codes: 'map(items, #.treatment.code)' },
          output_schema: JSON.stringify(
            {
              type: 'object',
              properties: { verdict: { type: 'string', enum: ['pay', 'review'] }, reason: { type: 'string' } },
              required: ['verdict', 'reason'],
              additionalProperties: false,
            },
            null,
            2,
          ),
          into: 'review',
        },
      },
      'customNode',
      260,
    ),
    node('approval', 'officer approval', 520, {
      kind: 'approvalNode',
      config: { approver: { role: 'claims_officer' }, title: 'Approve claim payout' },
    }),
    node('quorum', 'board', 780, {
      kind: 'quorumNode',
      config: {
        approvers: [{ role: 'admin' }, { role: 'admin' }, { user: '7f3c9a52-1b2d-4e8f-9a6b-0c1d2e3f4a5b' }],
        required: 2,
      },
    }),
    node('timer', 'cooling off', 1040, { kind: 'timerNode', config: { duration: '14d' } }),
    node('other', 'someone elses', 1040, { kind: 'someOtherNode', config: {} }, 'customNode', 260),
    node('output', 'response', 1300, {}, 'outputNode'),
  ],
  edges: [
    ['input', 'http'],
    ['input', 'llm'],
    ['http', 'approval'],
    ['approval', 'quorum'],
    ['quorum', 'timer'],
    ['timer', 'output'],
  ].map(([sourceId, targetId]) => ({ id: `${sourceId}-${targetId}`, sourceId, targetId, type: 'edge' })),
};

// used like super-duper-garbanzo does: a fixed value, changes kept on the side
const WithJson: React.FC<{ disabled?: boolean }> = ({ disabled }) => {
  const [value, setValue] = useState<DecisionGraphType>(kawoGraph);

  return (
    <div style={{ height: '100%', display: 'grid', gridTemplateRows: '1fr 220px' }}>
      <DecisionGraph value={kawoGraph} disabled={disabled} onChange={setValue} />
      <pre data-testid='graph-json' style={{ overflow: 'auto', margin: 0, fontSize: 11, borderTop: '1px solid #ddd' }}>
        {JSON.stringify(
          value.nodes
            .filter((n) => n.type === 'customNode')
            .map(({ id, name, type, content }) => ({ id, name, type, content })),
          null,
          2,
        )}
      </pre>
    </div>
  );
};

export const Editable: Story = {
  render: () => <WithJson />,
};

export const ReadOnly: Story = {
  render: () => <WithJson disabled />,
};
