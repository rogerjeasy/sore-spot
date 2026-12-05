/**
 * The end of the loop, said once: which sore spots healed, which work was told to go ahead,
 * and which stopgaps can go. Shown on a follow-up that counts.
 */
import React from 'react';
import { Inline, SectionMessage, Stack, Text } from '@forge/react';
import { formatDayMonth, plural } from '../../shared/format';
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
  `${incident.key} (${formatDayMonth(incident.occurredAt)}) · ${incident.title}`;

const Incidents = ({ items, state }: { items: RelatedIncident[]; state: 'healed' | 'open' }) => (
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

export const HealedOutcome = ({ outcome, onChanged, narrow = false }: Props) => (
  <SectionMessage appearance="success" title={SENTENCE.healedHeading}>
    <Stack space="space.150">
      {summaryOf(outcome) ? <Text>{summaryOf(outcome)}</Text> : null}
      {outcome.healed.length ? (
        <Row label={LABEL.healed} narrow={narrow}>
          <Incidents items={outcome.healed} state="healed" />
        </Row>
      ) : null}
      {outcome.stillOpen.length ? (
        <Row label={LABEL.stillOpenElsewhere} narrow={narrow}>
          <Incidents items={outcome.stillOpen} state="open" />
          <Quiet>{SENTENCE.stillOpenWhy}</Quiet>
        </Row>
      ) : null}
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
