/**
 * The card is the product. It is the same in every place, in one of two sizes: compact for
 * the narrow panel on a work item, and full in a dialog and on a page.
 */
import React, { useState } from 'react';
import {
  Box,
  Button,
  Inline,
  Link,
  Modal,
  ModalBody,
  ModalFooter,
  ModalHeader,
  ModalTitle,
  ModalTransition,
  Stack,
  Text,
} from '@forge/react';
import { formatDate, incidentDate, incidentTitle } from '../../../shared/format';
import type { CardStory, CardView } from '../../../shared/views/card';
import { acceptedLine } from '../../../shared/pressureWords';
import { LABEL, WORD_TIP } from '../../../shared/words';
import { Quiet, Row } from '../basics';
import { surface } from '../styles';
import type { AnswerProps } from './Answer';
import { AnswerSection } from './Answer';
import { HealedBeforeRow } from './HealedBefore';
import {
  CardHead,
  CardHeader,
  Divider,
  DoneFollowUp,
  IncidentLine,
  Matched,
  OpenFollowUp,
  RestrictedBody,
  TopStillOpen,
  ServicesOnly,
  WhyHere,
} from './parts';
import { hiddenFollowUpsLine } from '../../../shared/cardWords';

export interface CardProps extends AnswerProps {
  /**
   * The work item is this sore spot's own follow-up: the card says what to watch for, and
   * neither asks it for an answer nor lists it as still open.
   */
  isCure?: boolean;
  /** Opens the review of this sore spot, where the screen can. */
  onOpenReview?: (soreSpotId: string) => void;
  /** Said beside news that matters more, such as this work's follow-up shipping: a grey mark. */
  calm?: boolean;
}

const StillOpen = ({ story }: { story: CardStory }) =>
  story.stillOpen.length || story.hiddenFollowUps ? (
    <Row label={LABEL.stillOpen} tip={WORD_TIP.followUp}>
      {story.stillOpen.map((line) => (
        <OpenFollowUp key={line.id} line={line} />
      ))}
      {story.hiddenFollowUps ? <Quiet>{hiddenFollowUpsLine(story.hiddenFollowUps)}</Quiet> : null}
    </Row>
  ) : null;

/** At the panel's width a long warning stops at a word, and the full card says the rest. */
const SHORT = 150;
const shortened = (line: string): string =>
  line.length <= SHORT ? line : `${line.slice(0, line.lastIndexOf(' ', SHORT)).trimEnd()}…`;

const Words = ({ story, compact = false }: { story: CardStory; compact?: boolean }) => (
  <>
    {!compact && story.whatHappened ? (
      <Row label={LABEL.whatHappened}>
        <Text>{story.whatHappened}</Text>
      </Row>
    ) : null}
    {story.watchFor ? (
      <Row label={LABEL.watchFor} narrow={compact}>
        <Text>{compact ? shortened(story.watchFor) : story.watchFor}</Text>
      </Row>
    ) : null}
  </>
);

const FullRows = ({ card, story }: { card: CardView; story: CardStory }) => (
  <>
    {story.healedBefore ? <HealedBeforeRow before={story.healedBefore} /> : null}
    {story.accepted ? (
      <Row label={LABEL.accepted}>
        <Text>{acceptedLine(story.accepted)}</Text>
      </Row>
    ) : null}
    {story.stopgap ? (
      <Row label={LABEL.stopgap} tip={WORD_TIP.stopgap}>
        <Text>{story.stopgap}</Text>
      </Row>
    ) : null}
    <StillOpen story={story} />
    {story.done.length ? (
      <Row label={LABEL.done}>
        {story.done.map((line) => (
          <DoneFollowUp key={line.id} line={line} />
        ))}
      </Row>
    ) : null}
    {story.also.length ? (
      <Row label={LABEL.also}>
        {story.also.map((incident) => (
          <Text
            key={incident.key}
          >{`${incident.key} (${incidentDate(incident, true)}): ${incidentTitle(incident)}`}</Text>
        ))}
      </Row>
    ) : null}
    <Row label={LABEL.ask}>
      <Text>
        {story.owner?.name ? `${card.team} · ${story.owner.name} ran this incident` : card.team}
      </Text>
    </Row>
  </>
);

const Footer = ({
  card,
  story,
  onOpenReview,
}: {
  card: CardView;
  story: CardStory;
  onOpenReview?: CardProps['onOpenReview'];
}) => {
  const approved =
    story.approvedBy?.name && story.approvedAt
      ? `Words approved by ${story.approvedBy.name}, ${formatDate(story.approvedAt)}`
      : 'Not yet reviewed by the incident’s owner. This is the incident’s own title.';
  return (
    <Inline space="space.150" alignBlock="baseline" shouldWrap>
      <Quiet>{approved}</Quiet>
      {onOpenReview ? (
        <Button appearance="subtle" spacing="compact" onClick={() => onOpenReview(card.soreSpotId)}>
          Open the review
        </Button>
      ) : null}
      {story.fix ? (
        <Link href={`/browse/${story.fix.key}`} openNewTab>
          {`Open the fix (${story.fix.key})`}
        </Link>
      ) : null}
    </Inline>
  );
};

/** Everything a card says, on one screen. */
export const FullCard = (props: CardProps) => {
  const { card, onOpenReview } = props;
  const { story } = card;
  return (
    <Box xcss={surface}>
      <Stack space="space.150">
        <CardHeader card={card} calm={props.calm} />
        {story ? (
          <>
            <IncidentLine story={story} />
            <Matched card={card} />
            <ServicesOnly story={story} />
            <WhyHere story={story} />
            <Words story={story} />
            <FullRows card={card} story={story} />
            <Divider />
            <AnswerSection {...props} />
            <Footer card={card} story={story} onOpenReview={onOpenReview} />
          </>
        ) : (
          <>
            <RestrictedBody card={card} />
            <AnswerSection {...props} />
          </>
        )}
      </Stack>
    </Box>
  );
};

const FullCardDialog = ({ onClose, ...props }: CardProps & { onClose: () => void }) => (
  <ModalTransition>
    <Modal onClose={onClose} width="large">
      <ModalHeader>
        <ModalTitle>Sore spot</ModalTitle>
      </ModalHeader>
      <ModalBody>
        <FullCard {...props} />
      </ModalBody>
      <ModalFooter>
        <Button appearance="subtle" onClick={onClose}>
          Close
        </Button>
      </ModalFooter>
    </Modal>
  </ModalTransition>
);

/** The card at the width of the panel: the mark, the incident, what to watch for, what is open. */
export const CompactCard = (props: CardProps) => {
  const { card } = props;
  // On the follow-up's own work item, the card neither lists it as open nor names it again.
  const story = card.story && {
    ...card.story,
    stillOpen: props.isCure
      ? card.story.stillOpen.filter((line) => line.key !== props.workItemKey)
      : card.story.stillOpen,
  };
  const [open, setOpen] = useState(false);
  return (
    <Box xcss={surface}>
      <Stack space="space.100">
        <CardHeader card={card} calm={props.calm} />
        {story ? (
          <>
            <CardHead story={story} openKeys={story.stillOpen.map((line) => line.key)} />
            <ServicesOnly story={story} />
            <Words story={story} compact />
            <TopStillOpen story={story} />
            {/* The follow-up's own change is asked too, wherever its level asks: there the card offers
                "The follow-up's fix" first (answerChoices). */}
            <AnswerSection {...props} />
            <Inline>
              <Button spacing="compact" onClick={() => setOpen(true)}>
                Open the full card
              </Button>
            </Inline>
          </>
        ) : (
          <>
            <RestrictedBody card={card} />
            <AnswerSection {...props} />
          </>
        )}
      </Stack>
      {open ? <FullCardDialog {...props} onClose={() => setOpen(false)} /> : null}
    </Box>
  );
};
