import { Button, Form, Input, Typography } from 'antd';
import { GlobeIcon } from 'lucide-react';
import React from 'react';

import { useNodeType } from '../../../../helpers/node-type';
import { useDecisionGraphState } from '../../context/dg-store.context';
import type { HttpGetConfig } from './kawo-config';
import {
  DEFAULT_INTO,
  DEFAULT_RETRY,
  KawoKind,
  httpGetSummary,
  suggestInto,
  validateHttpGet,
  withField,
} from './kawo-config';
import { NamedValuesEditor, RetrySection, TemplateEditor } from './kawo-fields';
import type { KawoFormProps } from './kawo-node';
import { createKawoNode, issueProps } from './kawo-node';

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
        <NamedValuesEditor
          values={config.query}
          variableType={variableType}
          disabled={disabled}
          type='template'
          placeholder='{{ claim.date }}'
          addLabel='Add parameter'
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
      <RetrySection
        retry={config.retry}
        issues={issues}
        defaults={DEFAULT_RETRY}
        onChange={(retry) => onChange(withField(config, 'retry', retry))}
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
