import { Form, Input, Typography } from 'antd';
import { UserCheckIcon } from 'lucide-react';
import React from 'react';

import type { ApprovalConfig } from './kawo-config';
import { KawoKind, approvalSummary, validateApproval, withField } from './kawo-config';
import type { KawoFormProps } from './kawo-node';
import { RoleSelect, createKawoNode, issueProps } from './kawo-node';

/** Approver picker shared with the quorum node: roles only, a loaded user is shown read-only. */
export const ApproverField: React.FC<{
  approver?: ApprovalConfig['approver'];
  disabled?: boolean;
  onChange: (approver: { role: string }) => void;
}> = ({ approver, disabled, onChange }) => {
  if (approver && 'user' in approver) {
    return (
      <div>
        <Input readOnly disabled value={`User ${approver.user}`} style={{ marginBottom: 4 }} />
        <Typography.Text type='secondary' style={{ fontSize: 12 }}>
          Set to a specific user outside the editor.{!disabled && ' Pick a role to replace it.'}
        </Typography.Text>
        {!disabled && <RoleSelect placeholder='Replace with a role' onChange={(role) => onChange({ role })} />}
      </div>
    );
  }

  return <RoleSelect value={approver?.role} onChange={(role) => onChange({ role })} />;
};

const ApprovalForm: React.FC<KawoFormProps<ApprovalConfig>> = ({ config, issues, disabled, onChange }) => (
  <>
    <Form.Item label='Approver' required {...issueProps(issues.approver, 'Anyone with this role at the insurer')}>
      <ApproverField
        approver={config.approver}
        disabled={disabled}
        onChange={(approver) => onChange(withField(config, 'approver', approver))}
      />
    </Form.Item>
    <Form.Item label='Title' {...issueProps(issues.title)}>
      <Input
        value={config.title}
        placeholder='Approve claim payout'
        onChange={(e) => onChange(withField(config, 'title', e.target.value))}
      />
    </Form.Item>
    <Form.Item label='Description' {...issueProps(issues.description)}>
      <Input.TextArea
        value={config.description}
        autoSize={{ minRows: 2, maxRows: 6 }}
        onChange={(e) => onChange(withField(config, 'description', e.target.value))}
      />
    </Form.Item>
  </>
);

export const approvalNode = createKawoNode<ApprovalConfig>({
  kind: KawoKind.Approval,
  displayName: 'Approval',
  shortDescription: 'Wait for an approver',
  description: 'Pauses the evaluation until someone with the role approves. A rejection stops the evaluation.',
  icon: <UserCheckIcon size='1em' />,
  color: '#08979c',
  defaultConfig: {},
  summary: approvalSummary,
  validate: validateApproval,
  Form: ApprovalForm,
});
