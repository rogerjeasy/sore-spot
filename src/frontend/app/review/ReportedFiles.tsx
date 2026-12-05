/** Files an agent reported as changed by the fix. They wait here for the owner to decide. */
import React from 'react';
import { SectionMessage, Stack, Text } from '@forge/react';
import { formatDate, personName } from '../../../shared/format';
import type { ReviewPlace, ReviewView } from '../../../shared/views/review';

const isReported = (place: ReviewPlace): boolean =>
  place.source === 'agent' && place.status === 'proposed';

const line = (place: ReviewPlace): string => {
  const by = place.addedBy ? `, for ${personName(place.addedBy)}` : '';
  return `${place.path ?? ''} · reported by an agent${by}, ${formatDate(place.addedAt)}`;
};

export const ReportedFiles = ({ view }: { view: ReviewView }) => {
  const reported = view.places.filter(isReported);
  if (reported.length === 0) return null;
  return (
    <SectionMessage appearance="discovery" title="Reported by an agent, waiting for you">
      <Stack space="space.075">
        {reported.map((place) => (
          <Text key={place.id}>{line(place)}</Text>
        ))}
        <Text>
          They are in the list below and warn nobody yet. Save the review to approve them, or remove
          a file to turn it down.
        </Text>
      </Stack>
    </SectionMessage>
  );
};
