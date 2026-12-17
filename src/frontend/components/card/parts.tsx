/** The parts every card is made of. One card, two sizes: both are built from these. */
import React from 'react';
import { Box, Inline, Lozenge, Stack, Text, xcss } from '@forge/react';
import {
  asOpeningSentence,
  followUpAge,
  formatDate,
  incidentDate,
  incidentTitle,
} from '../../../shared/format';
import { matchedLine } from '../../../shared/placeWords';
import {
  compactStillOpen,
  followUpCounts,
  hiddenFollowUpsLine,
  moreOpenLine,
} from '../../../shared/cardWords';
import { openFollowUpsLine } from '../../../shared/verdictWords';
import type { CardStory, CardView, FollowUpLine } from '../../../shared/views/card';
import { LABEL, SENTENCE, WORD_TIP } from '../../../shared/words';
import { Mark } from '../Mark';
import { Person, Quiet, Row, SampleTag, WorkItemLink } from '../basics';

/**
 * The card's state, and whether it is sample data. The panel and the page around it are already
 * titled Sore Spot, so the card does not say the name again.
 */
export const CardHeader = ({ card, calm = false }: { card: CardView; calm?: boolean }) => (
  <Inline spread="space-between" alignBlock="center" shouldWrap>
    <Inline space="space.100" alignBlock="center" shouldWrap>
      <Mark state={card.state} calm={calm} />
      {card.sameCause ? <Lozenge appearance="default">{LABEL.sameCause}</Lozenge> : null}
    </Inline>
    <SampleTag world={card.world} />
  </Inline>
);

/**
 * The incident, as a title with its date and key under it. Two lines rather than one, so a
 * long title never wraps into the middle of "date · key · title".
 */
export const IncidentLine = ({ story, short = false }: { story: CardStory; short?: boolean }) => {
  const { incident } = story;
  const date = incidentDate(incident, short);
  return (
    <Stack space="space.025">
      <Text weight="semibold">{incidentTitle(incident)}</Text>
      <Inline space="space.075" alignBlock="baseline" shouldWrap>
        <Text size="small" color="color.text.subtle">{`${date} ·`}</Text>
        <WorkItemLink item={incident} />
      </Inline>
    </Stack>
  );
};

/**
 * At the panel's width, before any fact: the incident's title in full, then its key and its open
 * follow-ups on a small line that may wrap between them, never inside a key.
 * "Varnish redirected every upload and maps request" / "WMR-1 · follow-up WMR-6".
 */
export const CardHead = ({ story, openKeys }: { story: CardStory; openKeys: string[] }) => {
  const followUps = openFollowUpsLine(openKeys);
  return (
    <Stack space="space.025">
      <Text weight="semibold">{incidentTitle(story.incident)}</Text>
      <Inline space="space.075" alignBlock="baseline" shouldWrap>
        <WorkItemLink item={story.incident} />
        {followUps ? <Text size="small">{`· ${followUps}`}</Text> : null}
      </Inline>
    </Stack>
  );
};

/** An owner that can be said in words. A real account is drawn by Jira's own component. */
const ownerInWords = ({ owner }: FollowUpLine): string | undefined =>
  owner?.name ?? (owner?.accountId ? undefined : LABEL.noOwner);

/** "Open 173 days · no owner", on one line of one size. */
const AgeAndOwner = ({ line }: { line: FollowUpLine }) => {
  const age = `${followUpAge(line)} ·`;
  const owner = ownerInWords(line);
  if (owner) return <Text size="small">{`${age} ${owner}`}</Text>;
  return (
    <>
      <Text size="small">{age}</Text>
      <Person person={line.owner} />
    </>
  );
};

/** A follow-up that is still open: its age, its owner or "no owner", and its pressure. */
export const OpenFollowUp = ({
  line,
  compact = false,
}: {
  line: FollowUpLine;
  compact?: boolean;
}) => (
  <Stack space="space.025">
    <WorkItemLink item={line} withTitle={!compact} />
    <Inline space="space.075" alignBlock="center" shouldWrap>
      <AgeAndOwner line={line} />
      {line.declined ? <Lozenge appearance="default">Closed without being done</Lozenge> : null}
    </Inline>
    <Quiet>{followUpCounts(line)}</Quiet>
  </Stack>
);

/** At the panel's width: the open follow-up that matters most, and how many more there are. */
export const TopStillOpen = ({ story }: { story: CardStory }) => {
  const { top, more } = compactStillOpen(story.stillOpen);
  const hidden = story.hiddenFollowUps ?? 0;
  if (!top && !hidden) return null;
  return (
    <Row label={LABEL.stillOpen} narrow tip={WORD_TIP.followUp}>
      {top ? <OpenFollowUp line={top} compact /> : null}
      {more > 0 ? <Quiet>{moreOpenLine(more)}</Quiet> : null}
      {hidden > 0 ? <Quiet>{hiddenFollowUpsLine(hidden)}</Quiet> : null}
    </Row>
  );
};

export const DoneFollowUp = ({ line }: { line: FollowUpLine }) => (
  <Inline space="space.075" alignBlock="baseline" shouldWrap>
    <WorkItemLink item={line} withTitle />
    {line.evidenceLine ? <Quiet>{`· ${line.evidenceLine}`}</Quiet> : null}
  </Inline>
);

/** A long path may wrap after any slash, so it never runs out of a narrow card. */
export const breakablePaths = (line: string): string => line.replace(/\//g, '/\u200b');

/** Which part of the change touched this sore spot. */
export const Matched = ({ card, narrow = false }: { card: CardView; narrow?: boolean }) =>
  card.places.length ? (
    <Row label={LABEL.matched} narrow={narrow}>
      <Text>{breakablePaths(asOpeningSentence(matchedLine(card.places)))}</Text>
    </Row>
  ) : null;

/** Shown on a same-cause place: no incident happened here, and the card says so first. */
export const WhyHere = ({ story }: { story: CardStory }) => {
  const why = story.whyHere;
  if (!why) return null;
  const by = why.addedBy.name ? `Added by ${why.addedBy.name}, ${formatDate(why.addedAt)}.` : '';
  return (
    <Row label={LABEL.whyHere}>
      <Text>{`${SENTENCE.noIncidentHere} It carries this sore spot because the same cause lives here: ${why.reason}`}</Text>
      {by ? <Quiet>{by}</Quiet> : null}
    </Row>
  );
};

/** A sore spot on services only, said plainly: why the card is coarse, and why it is a note. */
export const ServicesOnly = ({ story }: { story: CardStory }) =>
  story.servicesOnly ? (
    <Quiet>
      {story.fix
        ? 'No file was named for this fix, so this sore spot sits on the affected services only. It is a note, and asks for no answer.'
        : 'This incident has no linked fix and no file was named, so this sore spot sits on the affected services only. It is a note, and asks for no answer.'}
    </Quiet>
  ) : null;

/** What a person outside the audience sees: that a sore spot exists, and whom to ask. */
export const RestrictedBody = ({ card }: { card: CardView }) => (
  <Stack space="space.100">
    <Text>{LABEL.restrictedTitle}</Text>
    <Row label={LABEL.ask}>
      <Text>{card.team}</Text>
    </Row>
    {card.world === 'sample' ? (
      <Quiet>Sample data: this card is shown as someone outside its audience sees it.</Quiet>
    ) : null}
  </Stack>
);

const dividerStyle = xcss({
  borderTopColor: 'color.border',
  borderTopWidth: 'border.width',
  borderTopStyle: 'solid',
});

export const Divider = () => <Box xcss={dividerStyle} />;
