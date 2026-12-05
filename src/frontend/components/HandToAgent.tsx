/**
 * "Hand to an agent": from a follow-up's pressure panel, assign it to an agent Jira offers
 * the viewer, and leave its cure brief on the work item. The agent's work is reviewed as
 * usual. Sore Spot makes no claim for this; other tools do it too.
 */
import React, { useState } from 'react';
import { Button, Inline, LoadingButton, Stack, Text } from '@forge/react';
import type { AgentChoice } from '../../shared/api';
import type { PressurePanel } from '../../shared/views/pressure';
import { call } from '../api';
import { useRun } from '../hooks/useRun';
import { Problem, Quiet } from './basics';
import { Choice } from './Choice';

const NONE =
  'Jira offers you no agent to assign this follow-up to. An agent appears here once it may be assigned work in this project.';

interface Props {
  panel: PressurePanel;
  onChanged: () => void;
}

interface PickerProps {
  agents: AgentChoice[];
  chosen: string;
  busy: boolean;
  error?: string;
  onChoose: (accountId: string) => void;
  onHand: () => void;
  onCancel: () => void;
}

const AgentPicker = ({ agents, chosen, busy, error, onChoose, onHand, onCancel }: PickerProps) => (
  <Stack space="space.100">
    <Quiet>
      Sore Spot assigns the follow-up to the agent and leaves its brief as a comment: the approved
      words, the places it protects, the stopgap, and what healed means. Restricted stories stay out
      of the comment.
    </Quiet>
    {agents.length === 0 ? (
      <Quiet>{NONE}</Quiet>
    ) : (
      <Choice
        id="hand-to-agent"
        label="The agent"
        options={agents.map((agent) => ({ label: agent.name, value: agent.accountId }))}
        value={chosen}
        onChange={onChoose}
      />
    )}
    <Problem message={error} />
    <Inline space="space.100">
      {agents.length ? (
        <LoadingButton isLoading={busy} onClick={onHand} isDisabled={!chosen}>
          Assign it, with its brief
        </LoadingButton>
      ) : null}
      <Button appearance="subtle" onClick={onCancel}>
        Cancel
      </Button>
    </Inline>
  </Stack>
);

export const HandToAgent = ({ panel, onChanged }: Props) => {
  const { busy, error, run } = useRun();
  const [agents, setAgents] = useState<AgentChoice[]>();
  const [chosen, setChosen] = useState('');
  const [said, setSaid] = useState<string>();
  const followUpId = panel.followUp.id;
  const open = () =>
    void run(async () => {
      const found = await call('getAgents', { followUpId });
      setAgents(found);
      setChosen(found[0]?.accountId ?? '');
    });
  const hand = () =>
    void run(async () => {
      setSaid((await call('handToAgent', { followUpId, agentAccountId: chosen })).message);
      setAgents(undefined);
      onChanged();
    });
  if (said) return <Text>{said}</Text>;
  if (!agents)
    return (
      <Stack space="space.050">
        <Inline>
          <LoadingButton appearance="subtle" isLoading={busy} onClick={open}>
            Hand to an agent
          </LoadingButton>
        </Inline>
        <Problem message={error} />
      </Stack>
    );
  return (
    <AgentPicker
      agents={agents}
      chosen={chosen}
      busy={busy}
      error={error}
      onChoose={setChosen}
      onHand={hand}
      onCancel={() => setAgents(undefined)}
    />
  );
};
