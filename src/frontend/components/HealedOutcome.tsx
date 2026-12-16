/**
 * The end of the loop, said once: which sore spots healed, which work was told to go ahead,
 * and which stopgaps can go. Shown on a follow-up that counts.
 */
import React from 'react';
import { Inline, SectionMessage, Stack, Text } from '@forge/react';
import { incidentDate, incidentTitle, plural } from '../../shared/format';
import type { RelatedIncident } from '../../shared/views/card';
import type { HealingOutcome } from '../../shared/views/healing';
import { LABEL, SENTENCE } from '../../shared/words';
import { Quiet, Row, WorkItemLink } from './basics';
import { Mark } from './Mark';
import { StopgapNoteView } from './StopgapNote';

interface Props {
  outcome: HealingOutcome;
  onChanged: () => void;
  narrow?: boolean;
}

const incidentLine = (incident: RelatedIncident): string =>
  `${incident.key} (${incidentDate(incident, true)}) · ${incidentTitle(incident)}`;

type ListedState = 'healed' | 'open' | 'proposed';

const Incidents = ({ items, state }: { items: RelatedIncident[]; state: ListedState }) => (
  <Stack space="space.050">
    {items.map((incident) => (
      <Inline key={incident.key} space="space.075" alignBlock="center" shouldWrap>
        <Mark state={state} />
        <Text>{incidentLine(incident)}</Text>
      </Inline>
    ))}
  </Stack>
);

const summaryOf = (outcome: HealingOutcome): string => {
  const healed = outcome.healed.length;
  const released = outcome.toldToGoAhead.length;
  const parts = [
    healed > 0 ? `${plural(healed, 'sore spot')} healed` : '',
    released > 0 ? `${plural(released, 'waiting work item')} told to go ahead` : '',
  ].filter(Boolean);
  return parts.length ? `${parts.join(', ')}. The card stops wherever it appeared.` : '';
};

interface GroupProps {
  items: RelatedIncident[];
  state: ListedState;
  label: string;
  why?: string;
  narrow: boolean;
}

/** One group of sore spots in one state, said only when there is one. */
const Group = ({ items, state, label, why, narrow }: GroupProps) =>
  items.length ? (
    <Row label={label} narrow={narrow}>
      <Incidents items={items} state={state} />
      {why ? <Quiet>{why}</Quiet> : null}
    </Row>
  ) : null;

/** Success only when something actually changed; otherwise a plain note. */
const changedAnything = (outcome: HealingOutcome): boolean =>
  outcome.healed.length + outcome.toldToGoAhead.length + outcome.stopgaps.length > 0;

export const HealedOutcome = ({ outcome, onChanged, narrow = false }: Props) => (
  <SectionMessage
    appearance={changedAnything(outcome) ? 'success' : 'information'}
    title={SENTENCE.healedHeading}
  >
    <Stack space="space.150">
      {summaryOf(outcome) ? <Text>{summaryOf(outcome)}</Text> : null}
      {changedAnything(outcome) ? null : <Text>{SENTENCE.nothingChangedYet}</Text>}
      <Group items={outcome.healed} state="healed" label={LABEL.healed} narrow={narrow} />
      <Group
        items={outcome.stillOpen}
        state="open"
        label={LABEL.stillOpenElsewhere}
        why={SENTENCE.stillOpenWhy}
        narrow={narrow}
      />
      <Group
        items={outcome.notYetReviewed}
        state="proposed"
        label={LABEL.notYetReviewed}
        why={SENTENCE.notYetReviewedWhy}
        narrow={narrow}
      />
      {outcome.toldToGoAhead.length ? (
        <Row label={LABEL.toldToGoAhead} narrow={narrow}>
          {outcome.toldToGoAhead.map((item) => (
            <WorkItemLink key={item.id} item={item} withTitle />
          ))}
        </Row>
      ) : null}
      {outcome.stopgaps.map((note) => (
        <StopgapNoteView key={note.soreSpotId} note={note} onChanged={onChanged} narrow={narrow} />
      ))}
    </Stack>
  </SectionMessage>
);
