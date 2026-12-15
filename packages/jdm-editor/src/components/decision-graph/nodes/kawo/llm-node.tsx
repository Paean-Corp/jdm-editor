import { Button, Form, Input, Typography } from 'antd';
import { SparklesIcon } from 'lucide-react';
import React from 'react';

import { useNodeType } from '../../../../helpers/node-type';
import type { LlmConfig } from './kawo-config';
import {
  DEFAULT_LLM_INTO,
  DEFAULT_LLM_RETRY,
  KawoKind,
  LLM_SCHEMA_EXAMPLE,
  llmSummary,
  outputSchemaIssue,
  validateLlm,
  withField,
} from './kawo-config';
import { NamedValuesEditor, RetrySection, TemplateEditor } from './kawo-fields';
import type { KawoFormProps } from './kawo-node';
import { createKawoNode, issueProps } from './kawo-node';

/** The answer's top-level fields and their types, from a schema that parses, for the help text. */
const answerFields = (schema: unknown): string[] => {
  if (typeof schema !== 'string' || outputSchemaIssue(schema)) return [];
  const properties = JSON.parse(schema).properties as Record<string, { type?: unknown }>;
  return Object.entries(properties).map(([name, p]) => (typeof p?.type === 'string' ? `${name} (${p.type})` : name));
};

const LlmForm: React.FC<KawoFormProps<LlmConfig>> = ({ id, config, issues, disabled, onChange }) => {
  const variableType = useNodeType(id, { disabled });
  const into = config.into || DEFAULT_LLM_INTO;
  const fields = answerFields(config.output_schema);

  return (
    <>
      <Form.Item
        label='Model'
        required
        {...issueProps(
          issues.model,
          "Name of a model configured for kawo's LLM endpoint (LLM_MODELS of http-node-testbed). The editor cannot check that it exists.",
        )}
      >
        <Input
          value={config.model}
          placeholder='fast'
          onChange={(e) => onChange({ ...config, model: e.target.value })}
        />
      </Form.Item>
      <Form.Item
        label='Prompt'
        required
        {...issueProps(
          issues.prompt,
          <>
            The instructions for the model. Use {'{{ … }}'} for expressions over the node input, objects are inserted as
            JSON.
          </>,
        )}
      >
        <TemplateEditor
          disabled={disabled}
          variableType={variableType}
          value={config.prompt ?? ''}
          placeholder='You review insurance claims for {{ organization }}. Flag anything unusual.'
          onChange={(prompt) => onChange({ ...config, prompt })}
        />
      </Form.Item>
      <Form.Item
        label='Input'
        {...issueProps(
          issues.input,
          'What the model is asked about, by name. Each value is an expression. Without any, the whole node input is sent.',
        )}
      >
        <NamedValuesEditor
          values={config.input}
          variableType={variableType}
          disabled={disabled}
          type='standard'
          placeholder='lump_sum'
          addLabel='Add input'
          onChange={(input) => onChange(withField(config, 'input', input))}
        />
      </Form.Item>
      <Form.Item
        label='Output schema'
        required
        {...issueProps(
          issues.output_schema,
          fields.length > 0 ? (
            <>The answer will have {fields.join(', ')}. Answers that don&apos;t follow the schema are retried.</>
          ) : (
            "A JSON schema of the answer, an object. Answers that don't follow it are retried."
          ),
        )}
      >
        <Input.TextArea
          className='grl-kawo-tab__json'
          value={config.output_schema}
          placeholder={LLM_SCHEMA_EXAMPLE}
          autoSize={{ minRows: 6, maxRows: 20 }}
          spellCheck={false}
          onChange={(e) => onChange(withField(config, 'output_schema', e.target.value))}
        />
      </Form.Item>
      {!disabled && !config.output_schema && (
        <Button style={{ marginBottom: 16 }} onClick={() => onChange({ ...config, output_schema: LLM_SCHEMA_EXAMPLE })}>
          Start from an example
        </Button>
      )}
      <Form.Item
        label='Output key'
        {...issueProps(
          issues.into,
          fields.length > 0 ? (
            <>
              Later nodes read the answer as <code>{`${into}.${fields[0].split(' ')[0]}`}</code>.
            </>
          ) : (
            `The answer is added to the input under this key, "${DEFAULT_LLM_INTO}" if empty.`
          ),
        )}
      >
        <Input
          value={config.into}
          placeholder={DEFAULT_LLM_INTO}
          onChange={(e) => onChange(withField(config, 'into', e.target.value))}
        />
      </Form.Item>
      <RetrySection
        retry={config.retry}
        issues={issues}
        defaults={DEFAULT_LLM_RETRY}
        onChange={(retry) => onChange(withField(config, 'retry', retry))}
      />
      <Typography.Paragraph type='secondary' style={{ marginTop: 16, fontSize: 12 }}>
        The model&apos;s provider and API key are configured with its name, never in the rules.
      </Typography.Paragraph>
    </>
  );
};

export const llmNode = createKawoNode<LlmConfig>({
  kind: KawoKind.Llm,
  displayName: 'LLM',
  shortDescription: 'Ask a language model',
  description:
    'Sends a prompt and the input to a configured model and adds its answer, checked against the output schema, to the input.',
  icon: <SparklesIcon size='1em' />,
  color: '#722ed1',
  defaultConfig: { model: '', prompt: '' },
  summary: llmSummary,
  validate: validateLlm,
  Form: LlmForm,
});
