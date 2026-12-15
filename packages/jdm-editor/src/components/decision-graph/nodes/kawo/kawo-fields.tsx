// Form pieces shared by the kawo nodes that call out (HTTP GET, LLM).
import { DeleteOutlined, PlusOutlined } from '@ant-design/icons';
import { Button, Collapse, Form, Input, InputNumber, Switch } from 'antd';
import equal from 'fast-deep-equal/es6/react';
import React, { useEffect, useRef, useState } from 'react';

import { CodeEditor, type CodeEditorProps } from '../../../code-editor';
import type { ConfigIssues, RetryPolicy } from './kawo-config';
import { MAX_ATTEMPTS_LIMIT, withField } from './kawo-config';
import { issueProps } from './kawo-node';

type Row = { key: string; value: string };

const toRows = (values: unknown): Row[] =>
  values && typeof values === 'object'
    ? Object.entries(values as Record<string, unknown>).map(([key, value]) => ({ key, value: String(value ?? '') }))
    : [];

// rows without a key aren't saved yet, a repeated key keeps its first value
const toValues = (rows: Row[]) => {
  const values: Record<string, string> = {};
  rows.forEach(({ key, value }) => {
    if (key !== '' && !(key in values)) values[key] = value;
  });
  return Object.keys(values).length > 0 ? values : undefined;
};

/**
 * CodeEditor replaces its text whenever `value` differs from it. The store re-renders synchronously
 * while state set from CodeMirror's listener lags behind, so a render can carry a value a keystroke
 * old. This keeps the text in a ref and ignores values it emitted itself, taking only outside changes.
 */
export const TemplateEditor: React.FC<CodeEditorProps> = ({ value = '', onChange, type = 'template', ...props }) => {
  const emitted = useRef<string[]>([]);
  const text = useRef(value);
  if (!emitted.current.includes(value)) {
    emitted.current = [];
    text.current = value;
  }

  return (
    <div className='grl-kawo-tab__code'>
      <CodeEditor
        type={type}
        noStyle
        {...props}
        value={text.current}
        onChange={(v) => {
          emitted.current = [...emitted.current.slice(-50), v];
          text.current = v;
          onChange?.(v);
        }}
      />
    </div>
  );
};

/** Rows of name → template or expression, saved as an object. */
export const NamedValuesEditor: React.FC<{
  values: Record<string, string> | undefined;
  variableType: unknown;
  disabled: boolean;
  type: CodeEditorProps['type'];
  placeholder: string;
  addLabel: string;
  onChange: (values: Record<string, string> | undefined) => void;
}> = ({ values, variableType, disabled, type, placeholder, addLabel, onChange }) => {
  // local rows keep half-typed and duplicate keys, which an object can't hold. Rendered from the
  // ref for the same reason as TemplateEditor, the state only triggers re-renders.
  const rowsRef = useRef<Row[]>(toRows(values));
  const [, setRows] = useState(rowsRef.current);
  const rows = rowsRef.current;
  const lastValues = useRef(values);

  useEffect(() => {
    if (!equal(values, lastValues.current)) {
      lastValues.current = values;
      rowsRef.current = toRows(values);
      setRows(rowsRef.current);
    }
  }, [values]);

  const update = (change: (rows: Row[]) => Row[], save = true) => {
    rowsRef.current = change(rowsRef.current);
    setRows(rowsRef.current);
    if (save) {
      lastValues.current = toValues(rowsRef.current);
      onChange(lastValues.current);
    }
  };
  const updateRow = (i: number, row: Partial<Row>) =>
    update((rows) => rows.map((r, j) => (j === i ? { ...r, ...row } : r)));

  return (
    <>
      {rows.map((row, i) => {
        const duplicate = row.key !== '' && rows.findIndex((r) => r.key === row.key) < i;
        return (
          <Form.Item
            key={i}
            style={{ marginBottom: 0 }}
            {...issueProps(
              row.key === '' ? 'Enter a name' : duplicate ? `"${row.key}" is already set above` : undefined,
              null,
            )}
          >
            <div className='grl-kawo-tab__row'>
              <Input
                value={row.key}
                placeholder='name'
                style={{ flex: '0 0 30%' }}
                onChange={(e) => updateRow(i, { key: e.target.value })}
              />
              <TemplateEditor
                type={type}
                disabled={disabled}
                variableType={variableType}
                value={row.value}
                placeholder={placeholder}
                onChange={(value) => updateRow(i, { value })}
              />
              {!disabled && (
                <Button
                  type='text'
                  icon={<DeleteOutlined />}
                  aria-label={`Remove ${row.key || 'row'}`}
                  onClick={() => update((rows) => rows.filter((_, j) => j !== i))}
                />
              )}
            </div>
          </Form.Item>
        );
      })}
      {!disabled && (
        <Button
          type='dashed'
          icon={<PlusOutlined />}
          onClick={() => update((rows) => [...rows, { key: '', value: '' }], false)}
        >
          {addLabel}
        </Button>
      )}
    </>
  );
};

/** The Advanced section with an optional custom retry policy. */
export const RetrySection: React.FC<{
  retry: RetryPolicy | undefined;
  issues: ConfigIssues;
  defaults: Required<RetryPolicy>;
  onChange: (retry: RetryPolicy | undefined) => void;
}> = ({ retry: raw, issues, defaults, onChange }) => {
  const retry = raw && typeof raw === 'object' ? raw : undefined;
  const setRetry = (key: keyof RetryPolicy, value: number | null) => onChange(withField(retry ?? {}, key, value));
  const seconds = (ms: number) => (ms >= 1000 ? `${ms / 1000} s` : `${ms} ms`);

  return (
    <Collapse
      size='small'
      defaultActiveKey={retry ? ['advanced'] : []}
      items={[
        {
          key: 'advanced',
          label: 'Advanced',
          children: (
            <>
              <Form.Item
                label='Custom retry policy'
                help={
                  retry
                    ? undefined
                    : `Default: ${defaults.max_attempts} attempts, ${seconds(defaults.initial_delay_ms)} doubling up to ${seconds(defaults.max_delay_ms)}`
                }
              >
                <Switch size='small' checked={!!retry} onChange={(on) => onChange(on ? { ...defaults } : undefined)} />
              </Form.Item>
              {retry && (
                <>
                  <Form.Item
                    label='Max attempts'
                    {...issueProps(issues['retry.max_attempts'], `Calls in total, 1 to ${MAX_ATTEMPTS_LIMIT}`)}
                  >
                    <InputNumber
                      value={retry.max_attempts}
                      min={1}
                      max={MAX_ATTEMPTS_LIMIT}
                      precision={0}
                      onChange={(v) => setRetry('max_attempts', v)}
                    />
                  </Form.Item>
                  <Form.Item
                    label='Initial delay (ms)'
                    {...issueProps(issues['retry.initial_delay_ms'], 'Doubles after each retry')}
                  >
                    <InputNumber
                      value={retry.initial_delay_ms}
                      min={0}
                      precision={0}
                      onChange={(v) => setRetry('initial_delay_ms', v)}
                    />
                  </Form.Item>
                  <Form.Item label='Max delay (ms)' {...issueProps(issues['retry.max_delay_ms'])}>
                    <InputNumber
                      value={retry.max_delay_ms}
                      min={0}
                      precision={0}
                      onChange={(v) => setRetry('max_delay_ms', v)}
                    />
                  </Form.Item>
                </>
              )}
            </>
          ),
        },
      ]}
    />
  );
};
