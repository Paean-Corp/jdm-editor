import { DeleteOutlined, PlusOutlined } from '@ant-design/icons';
import { Button, Collapse, Form, Input, InputNumber, Switch, Typography } from 'antd';
import equal from 'fast-deep-equal/es6/react';
import { GlobeIcon } from 'lucide-react';
import React, { useEffect, useRef, useState } from 'react';

import { useNodeType } from '../../../../helpers/node-type';
import { CodeEditor, type CodeEditorProps } from '../../../code-editor';
import { useDecisionGraphState } from '../../context/dg-store.context';
import type { HttpGetConfig, RetryPolicy } from './kawo-config';
import {
  DEFAULT_INTO,
  DEFAULT_RETRY,
  KawoKind,
  MAX_ATTEMPTS_LIMIT,
  httpGetSummary,
  suggestInto,
  validateHttpGet,
  withField,
} from './kawo-config';
import type { KawoFormProps } from './kawo-node';
import { createKawoNode, issueProps } from './kawo-node';

type QueryRow = { key: string; value: string };

const toRows = (query: unknown): QueryRow[] =>
  query && typeof query === 'object'
    ? Object.entries(query as Record<string, unknown>).map(([key, value]) => ({ key, value: String(value ?? '') }))
    : [];

// rows without a key aren't saved yet, a repeated key keeps its first value
const toQuery = (rows: QueryRow[]) => {
  const query: Record<string, string> = {};
  rows.forEach(({ key, value }) => {
    if (key !== '' && !(key in query)) query[key] = value;
  });
  return Object.keys(query).length > 0 ? query : undefined;
};

/**
 * CodeEditor replaces its text whenever `value` differs from it. The store re-renders synchronously
 * while state set from CodeMirror's listener lags behind, so a render can carry a value a keystroke
 * old. This keeps the text in a ref and ignores values it emitted itself, taking only outside changes.
 */
const TemplateEditor: React.FC<CodeEditorProps> = ({ value = '', onChange, ...props }) => {
  const emitted = useRef<string[]>([]);
  const text = useRef(value);
  if (!emitted.current.includes(value)) {
    emitted.current = [];
    text.current = value;
  }

  return (
    <div className='grl-kawo-tab__code'>
      <CodeEditor
        type='template'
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

const QueryEditor: React.FC<{
  query: HttpGetConfig['query'];
  variableType: unknown;
  disabled: boolean;
  onChange: (query: HttpGetConfig['query']) => void;
}> = ({ query, variableType, disabled, onChange }) => {
  // local rows keep half-typed and duplicate keys, which an object can't hold. Rendered from the
  // ref for the same reason as TemplateEditor, the state only triggers re-renders.
  const rowsRef = useRef<QueryRow[]>(toRows(query));
  const [, setRows] = useState(rowsRef.current);
  const rows = rowsRef.current;
  const lastQuery = useRef(query);

  useEffect(() => {
    if (!equal(query, lastQuery.current)) {
      lastQuery.current = query;
      rowsRef.current = toRows(query);
      setRows(rowsRef.current);
    }
  }, [query]);

  const update = (change: (rows: QueryRow[]) => QueryRow[], save = true) => {
    rowsRef.current = change(rowsRef.current);
    setRows(rowsRef.current);
    if (save) {
      lastQuery.current = toQuery(rowsRef.current);
      onChange(lastQuery.current);
    }
  };
  const updateRow = (i: number, row: Partial<QueryRow>) =>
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
              row.key === '' ? 'Enter a parameter name' : duplicate ? `"${row.key}" is already set above` : undefined,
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
                disabled={disabled}
                variableType={variableType}
                value={row.value}
                placeholder='{{ claim.date }}'
                onChange={(value) => updateRow(i, { value })}
              />
              {!disabled && (
                <Button
                  type='text'
                  icon={<DeleteOutlined />}
                  aria-label='Remove parameter'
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
          Add parameter
        </Button>
      )}
    </>
  );
};

const HttpGetForm: React.FC<KawoFormProps<HttpGetConfig>> = ({ id, config, issues, disabled, onChange }) => {
  const variableType = useNodeType(id, { disabled });
  // `into` of the other HTTP nodes, to warn about two writing the same key
  const otherIntos = useDecisionGraphState(({ decisionGraph }) =>
    (decisionGraph?.nodes ?? [])
      .filter((n) => n.id !== id && n.type === 'customNode' && n.content?.kind === KawoKind.HttpGet)
      .map((n) => n.content?.config?.into || DEFAULT_INTO),
  );
  const into = config.into || DEFAULT_INTO;
  const suggestion = suggestInto(config.endpoint);
  const retry = config.retry && typeof config.retry === 'object' ? config.retry : undefined;

  const setRetry = (key: keyof RetryPolicy, value: number | null) =>
    onChange({ ...config, retry: withField(retry ?? {}, key, value) });

  return (
    <>
      <Form.Item
        label='Endpoint'
        required
        {...issueProps(
          issues.endpoint,
          'Name of an endpoint configured in kawo (KAWO_HTTP_ENDPOINTS). The editor cannot check that it exists.',
        )}
      >
        <Input
          value={config.endpoint}
          placeholder='coverage_api'
          onChange={(e) => onChange({ ...config, endpoint: e.target.value })}
        />
      </Form.Item>
      <Form.Item
        label='Path'
        required
        {...issueProps(issues.path, <>Starts with /. Use {'{{ … }}'} for expressions over the node input.</>)}
      >
        <TemplateEditor
          disabled={disabled}
          variableType={variableType}
          value={config.path ?? ''}
          placeholder='/members/{{ member.id }}/coverage'
          onChange={(path) => onChange({ ...config, path })}
        />
      </Form.Item>
      <Form.Item label='Query parameters' {...issueProps(issues.query, 'Values may contain {{ … }}')}>
        <QueryEditor
          query={config.query}
          variableType={variableType}
          disabled={disabled}
          onChange={(query) => onChange(withField(config, 'query', query))}
        />
      </Form.Item>
      <Form.Item
        label='Output key'
        {...issueProps(
          issues.into,
          otherIntos.includes(into) ? (
            <Typography.Text type='warning'>
              Another HTTP node also writes to <code>{into}</code>, the later one overwrites it.
            </Typography.Text>
          ) : (
            `The response is added to the input under this key, "${DEFAULT_INTO}" if empty.`
          ),
        )}
      >
        <div className='grl-kawo-tab__row' style={{ marginBottom: 0 }}>
          <Input
            value={config.into}
            placeholder={DEFAULT_INTO}
            onChange={(e) => onChange(withField(config, 'into', e.target.value))}
          />
          {!disabled && suggestion && config.into !== suggestion && (
            <Button onClick={() => onChange({ ...config, into: suggestion })}>
              Use <code>{suggestion}</code>
            </Button>
          )}
        </div>
      </Form.Item>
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
                  help={retry ? undefined : 'Default: 4 attempts, 500 ms doubling up to 30 s'}
                >
                  <Switch
                    size='small'
                    checked={!!retry}
                    onChange={(on) => onChange(withField(config, 'retry', on ? { ...DEFAULT_RETRY } : undefined))}
                  />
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
    </>
  );
};

export const httpGetNode = createKawoNode<HttpGetConfig>({
  kind: KawoKind.HttpGet,
  displayName: 'HTTP GET',
  shortDescription: 'Fetch from an outside API',
  description:
    'GETs a configured endpoint and adds the response to the input. Network errors, timeouts, 5xx and 429 are retried.',
  icon: <GlobeIcon size='1em' />,
  color: '#389e0d',
  defaultConfig: { endpoint: '', path: '/' },
  summary: httpGetSummary,
  validate: validateHttpGet,
  Form: HttpGetForm,
});
