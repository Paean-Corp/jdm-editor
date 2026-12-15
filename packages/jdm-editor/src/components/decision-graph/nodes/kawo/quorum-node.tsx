import { DeleteOutlined, PlusOutlined } from '@ant-design/icons';
import { Button, Form, Input, InputNumber, Typography } from 'antd';
import { UsersIcon } from 'lucide-react';
import React from 'react';

import { ApproverField } from './approval-node';
import type { Approver, QuorumConfig } from './kawo-config';
import { KawoKind, quorumSummary, validateQuorum, withField } from './kawo-config';
import type { KawoFormProps } from './kawo-node';
import { createKawoNode, issueProps } from './kawo-node';

const QuorumForm: React.FC<KawoFormProps<QuorumConfig>> = ({ config, issues, disabled, onChange }) => {
  const seats = Array.isArray(config.approvers) ? config.approvers : [];
  const setSeats = (approvers: Approver[]) => onChange({ ...config, approvers });

  return (
    <>
      <Form.Item
        label='Seats'
        required
        {...issueProps(issues.approvers, 'One approver per seat. Repeat a role to give it more seats.')}
      >
        {seats.map((seat, i) => (
          <Form.Item key={i} style={{ marginBottom: 0 }} {...issueProps(issues[`approvers.${i}`], null)}>
            <div className='grl-kawo-tab__row'>
              <ApproverField
                approver={seat}
                disabled={disabled}
                onChange={(approver) => setSeats(seats.map((s, j) => (j === i ? (approver as Approver) : s)))}
              />
              {!disabled && (
                <Button
                  type='text'
                  icon={<DeleteOutlined />}
                  aria-label='Remove seat'
                  onClick={() => setSeats(seats.filter((_, j) => j !== i))}
                />
              )}
            </div>
          </Form.Item>
        ))}
        {!disabled && (
          <Button
            type='dashed'
            icon={<PlusOutlined />}
            onClick={() => {
              const last = seats[seats.length - 1];
              setSeats([...seats, last && 'role' in last ? { role: last.role } : { role: 'admin' }]);
            }}
          >
            Add seat
          </Button>
        )}
      </Form.Item>
      <Form.Item
        label='Approvals required'
        required
        {...issueProps(issues.required, `Approved once this many seats approve, out of ${seats.length}`)}
      >
        <InputNumber
          value={config.required}
          min={1}
          max={Math.max(seats.length, 1)}
          precision={0}
          onChange={(v) => onChange(withField(config, 'required', typeof v === 'number' ? v : undefined))}
        />
      </Form.Item>
      <Form.Item label='Title' {...issueProps(issues.title)}>
        <Input value={config.title} onChange={(e) => onChange(withField(config, 'title', e.target.value))} />
      </Form.Item>
      <Form.Item label='Description' {...issueProps(issues.description)}>
        <Input.TextArea
          value={config.description}
          autoSize={{ minRows: 2, maxRows: 6 }}
          onChange={(e) => onChange(withField(config, 'description', e.target.value))}
        />
      </Form.Item>
      <Typography.Text type='secondary' style={{ fontSize: 12 }}>
        The evaluation stops as soon as too many seats reject for the quorum to be reached.
      </Typography.Text>
    </>
  );
};

export const quorumNode = createKawoNode<QuorumConfig>({
  kind: KawoKind.Quorum,
  displayName: 'Quorum',
  shortDescription: 'Wait for N of M approvers',
  description: 'Pauses the evaluation until enough of the seats approve.',
  icon: <UsersIcon size='1em' />,
  color: '#c41d7f',
  defaultConfig: { approvers: [], required: 1 },
  summary: quorumSummary,
  validate: validateQuorum,
  Form: QuorumForm,
});
