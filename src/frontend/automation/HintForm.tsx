/**
 * The configuration form of the Automation action. One field: which work item the flow
 * reports a deployment for. The smart value for the rule's work item is the default.
 */
import React, { useEffect } from 'react';
import { view } from '@forge/bridge';
import { ErrorMessage, Form, Label, Stack, Text, Textfield, useForm } from '@forge/react';

const DEFAULT_KEY = '{{issue.key}}';

interface Inputs {
  workItemKey: string;
}

interface Props {
  inputs?: Partial<Inputs>;
  invalid: boolean;
}

export const HintForm = ({ inputs, invalid }: Props) => {
  const form = useForm<Inputs>({
    defaultValues: { workItemKey: inputs?.workItemKey || DEFAULT_KEY },
  });
  const { handleSubmit, register, getValues, formState } = form;
  // The Next button stays off until the form is submitted once; the default is a valid value.
  useEffect(() => {
    void view.submit(getValues());
    if (invalid) void form.trigger();
  }, []);
  const { onChange, ...field } = register('workItemKey', {
    required: { value: true, message: 'Name the work item, or keep {{issue.key}}.' },
  });
  return (
    <Form onSubmit={handleSubmit((data) => view.submit(data))}>
      <Stack space="space.100">
        <Text>
          Use this after a deployment succeeds. Sore Spot then searches Jira for that work item’s
          production deployment at once, instead of at its next regular check. The flow is only a
          hint: what heals a sore spot is what Jira’s own records show.
        </Text>
        <Label labelFor={field.id ?? 'workItemKey'}>Work item</Label>
        <Textfield
          {...field}
          onChange={(event) => {
            onChange(event);
            void view.submit({ ...getValues(), workItemKey: event.target.value });
          }}
        />
        {formState.errors.workItemKey?.message ? (
          <ErrorMessage>{formState.errors.workItemKey.message}</ErrorMessage>
        ) : null}
      </Stack>
    </Form>
  );
};
