import { WarningOutlined } from '@ant-design/icons';
import { Alert, Avatar, Button, Form, Select, Tooltip, Typography } from 'antd';
import React from 'react';

import { useDecisionGraphActions, useDecisionGraphState } from '../../context/dg-store.context';
import type { CustomNodeSpecification } from '../custom-node';
import { GraphNode } from '../graph-node';
import type { ConfigIssues, KawoKind } from './kawo-config';
import { EMPLOYEE_ROLES } from './kawo-config';
import './kawo.scss';

export type KawoFormProps<T> = {
  id: string;
  config: T;
  issues: ConfigIssues;
  disabled: boolean;
  onChange: (config: T) => void;
};

type KawoNodeDefinition<T extends object> = {
  kind: KawoKind;
  displayName: string;
  shortDescription: string;
  description: string;
  icon: React.ReactNode;
  color: string;
  defaultConfig: T;
  summary: (config: unknown) => string;
  validate: (config: unknown) => ConfigIssues;
  Form: React.FC<KawoFormProps<T>>;
};

const useNodeConfig = (id: string) =>
  useDecisionGraphState(({ decisionGraph, disabled }) => {
    const node = (decisionGraph?.nodes ?? []).find((n) => n.id === id);
    return { config: node?.content?.config as unknown, disabled: !!disabled };
  });

/** A kawo node as a `customNode` specification, with a card summary and its own tab. */
export const createKawoNode = <T extends object>(def: KawoNodeDefinition<T>): CustomNodeSpecification<T, KawoKind> => ({
  kind: def.kind,
  icon: def.icon,
  color: def.color,
  displayName: def.displayName,
  shortDescription: def.shortDescription,
  // shown with the built-in nodes in the Components list
  group: 'core',
  generateNode: ({ index }) => ({
    name: `${def.displayName.toLowerCase().replace(/\s+/g, '')}${index}`,
    config: def.defaultConfig,
  }),
  renderNode: ({ id, data, selected, specification }) => {
    const graphActions = useDecisionGraphActions();
    const { config, disabled } = useNodeConfig(id);
    const firstIssue = Object.values(def.validate(config))[0];

    return (
      <GraphNode
        id={id}
        specification={specification}
        name={data.name}
        isSelected={selected}
        helper={[
          firstIssue && (
            <Tooltip title={firstIssue}>
              <WarningOutlined style={{ color: 'var(--grl-color-warning)' }} />
            </Tooltip>
          ),
        ]}
        actions={[
          <Button key='edit' type='text' onClick={() => graphActions.openTab(id)}>
            {disabled ? 'View' : 'Edit'} {def.displayName}
          </Button>,
        ]}
      >
        <Typography.Text className='grl-kawo-node__summary' ellipsis={{ tooltip: true }}>
          {def.summary(config)}
        </Typography.Text>
      </GraphNode>
    );
  },
  renderTab: ({ id }) => <KawoTab id={id} def={def} />,
});

const KawoTab = <T extends object>({ id, def }: { id: string; def: KawoNodeDefinition<T> }) => {
  const graphActions = useDecisionGraphActions();
  const { config, disabled } = useNodeConfig(id);
  const issues = def.validate(config);
  const FormBody = def.Form;

  return (
    <div className='grl-kawo-tab'>
      <div className='grl-kawo-tab__inner'>
        <div className='grl-kawo-tab__header'>
          <Avatar shape='square' size='small' style={{ background: def.color }} icon={def.icon} />
          <div>
            <Typography.Title level={5} style={{ margin: 0 }}>
              {def.displayName}
            </Typography.Title>
            <Typography.Text type='secondary'>{def.description}</Typography.Text>
          </div>
        </div>
        {issues._ && <Alert type='warning' showIcon message={issues._} style={{ marginBottom: 16 }} />}
        <Form layout='vertical' disabled={disabled} component='div' requiredMark={!disabled}>
          <FormBody
            id={id}
            config={(config && typeof config === 'object' && !Array.isArray(config) ? config : {}) as T}
            issues={issues}
            disabled={disabled}
            onChange={(next) =>
              graphActions.updateNode(id, (draft) => {
                draft.content.config = next;
                return draft;
              })
            }
          />
        </Form>
      </div>
    </div>
  );
};

/** Validation props for a Form.Item. */
export const issueProps = (issue?: string, help?: React.ReactNode) => ({
  validateStatus: issue ? ('error' as const) : undefined,
  help: issue ?? help,
});

export const RoleSelect: React.FC<{ value?: string; onChange: (role: string) => void; placeholder?: string }> = ({
  value,
  onChange,
  placeholder = 'Select a role',
}) => (
  <Select
    value={value}
    placeholder={placeholder}
    onChange={onChange}
    options={EMPLOYEE_ROLES.map((r) => ({ value: r.value, label: r.label }))}
    style={{ width: '100%' }}
  />
);
