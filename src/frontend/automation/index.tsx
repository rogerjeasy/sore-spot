import React from 'react';
import ForgeReconciler, { Text, useProductContext } from '@forge/react';
import { HintForm } from './HintForm';

interface ActionExtension {
  data?: { inputs?: { workItemKey?: string } };
  errors?: { invalidInputs?: Record<string, unknown> };
}

const App = () => {
  const context = useProductContext();
  if (!context) return <Text>Loading…</Text>;
  const extension = context.extension as ActionExtension;
  const invalid = Object.keys(extension.errors?.invalidInputs ?? {}).length > 0;
  return <HintForm inputs={extension.data?.inputs} invalid={invalid} />;
};

ForgeReconciler.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
