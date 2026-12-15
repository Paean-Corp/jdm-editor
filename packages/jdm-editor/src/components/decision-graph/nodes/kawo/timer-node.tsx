import { Form, Input, Radio, Typography } from 'antd';
import { TimerIcon } from 'lucide-react';
import React, { useRef } from 'react';

import type { TimerConfig } from './kawo-config';
import { KawoKind, timerSummary, validateTimer } from './kawo-config';
import type { KawoFormProps } from './kawo-node';
import { createKawoNode, issueProps } from './kawo-node';

type Mode = 'duration' | 'until';

const DURATION_EXAMPLES = ['90s', '30m', '2h 30m', '14d', '14days'];

const TimerForm: React.FC<KawoFormProps<TimerConfig>> = ({ config, issues, onChange }) => {
  const mode: Mode = 'duration' in config ? 'duration' : 'until' in config ? 'until' : 'duration';
  // what the other mode had, so switching back and forth doesn't lose it
  const previous = useRef<Partial<Record<Mode, string>>>({});
  const value = typeof config[mode] === 'string' ? config[mode] : '';

  // always exactly one of the two keys
  const set = (m: Mode, v: string) => onChange(m === 'duration' ? { duration: v } : { until: v });

  return (
    <>
      <Form.Item label='Wait'>
        <Radio.Group
          value={mode}
          onChange={(e) => {
            const next = e.target.value as Mode;
            previous.current[mode] = value;
            set(next, previous.current[next] ?? '');
          }}
          options={[
            { value: 'duration', label: 'For a duration' },
            { value: 'until', label: 'Until a date from the input' },
          ]}
        />
      </Form.Item>
      {mode === 'duration' ? (
        <Form.Item
          label='Duration'
          required
          {...issueProps(
            issues.duration,
            <span className='grl-kawo-tab__examples'>
              Examples:{' '}
              {DURATION_EXAMPLES.map((e) => (
                <Typography.Text key={e} code>
                  {e}
                </Typography.Text>
              ))}
            </span>,
          )}
        >
          <Input value={value} placeholder='14d' onChange={(e) => set('duration', e.target.value)} />
        </Form.Item>
      ) : (
        <Form.Item
          label='Date field'
          required
          {...issueProps(
            issues.until,
            'Dot path into the node input, to an RFC 3339 timestamp or a YYYY-MM-DD date (midnight UTC)',
          )}
        >
          <Input value={value} placeholder='policy.start_date' onChange={(e) => set('until', e.target.value)} />
        </Form.Item>
      )}
      <Typography.Text type='secondary' style={{ fontSize: 12 }}>
        If the time has already passed when the node is reached, it continues right away.
      </Typography.Text>
    </>
  );
};

export const timerNode = createKawoNode<TimerConfig>({
  kind: KawoKind.Timer,
  displayName: 'Timer',
  shortDescription: 'Wait for a time',
  description: 'Pauses the evaluation for a duration, or until a date taken from the input.',
  icon: <TimerIcon size='1em' />,
  color: '#d48806',
  defaultConfig: { duration: '1d' },
  summary: timerSummary,
  validate: validateTimer,
  Form: TimerForm,
});
