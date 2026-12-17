import React from 'react';
import { Heading, Stack, Tag, TagGroup, Text } from '@forge/react';
import type { Audience } from '../../../shared/domain';
import type { ReviewInput, ReviewView } from '../../../shared/views/review';
import { AGENT_LINE_MEANING } from '../../../shared/words';
import { Quiet } from '../../components/basics';
import type { Option } from '../../components/Choice';
import { Choice, TextInput } from '../../components/Choice';
import type { Change } from './draft';
import { replaceAt } from './draft';
import { PlacesEditor } from './Places';
import { ReportedFiles } from './ReportedFiles';
import { Roles } from './Roles';

const AUDIENCES: ReadonlyArray<Option<Audience>> = [
  { label: 'Everyone who works on the code', value: 'shared' },
  { label: 'Only people who may see the incident', value: 'limited' },
];

/**
 * A healed or retired sore spot is read, not edited: an optional field nobody filled in says
 * nothing, so it is left out.
 */
const isSettled = (view: ReviewView): boolean =>
  view.state === 'healed' || view.state === 'retired';

interface Props {
  view: ReviewView;
  draft: ReviewInput;
  isDisabled: boolean;
  change: Change;
}

const Part = ({
  title,
  lead,
  children,
}: {
  title: string;
  lead?: string;
  children: React.ReactNode;
}) => (
  <Stack space="space.100">
    <Heading size="xsmall" as="h3">
      {title}
    </Heading>
    {lead ? <Quiet>{lead}</Quiet> : null}
    {children}
  </Stack>
);

const Words = ({ view, draft, isDisabled, change }: Props) => (
  <Part
    title="The words on the card"
    lead="These are shown to everyone who touches this code. They are yours: nothing is shown until you approve it."
  >
    <TextInput
      id="what-happened"
      label="What happened, in two or three sentences"
      placeholder="What broke, for whom, and why. Plain words, no blame."
      long
      value={draft.whatHappened}
      isDisabled={isDisabled}
      onChange={(whatHappened) => change({ whatHappened })}
    />
    <TextInput
      id="watch-for"
      label="What to watch for, in one or two sentences"
      placeholder="What someone changing this code must not do until the follow-up ships."
      long
      value={draft.watchFor}
      isDisabled={isDisabled}
      onChange={(watchFor) => change({ watchFor })}
    />
    {isSettled(view) && !draft.stopgap ? null : (
      <TextInput
        id="stopgap"
        label="The stopgap the fix left, if any"
        placeholder="What keeps this safe until the follow-up ships"
        value={draft.stopgap ?? ''}
        isDisabled={isDisabled}
        onChange={(stopgap) => change({ stopgap })}
      />
    )}
  </Part>
);

const Services = ({ view }: { view: ReviewView }) => {
  const services = view.places.filter((place) => place.kind === 'service');
  if (services.length === 0)
    return <Quiet>The incident names no service. Name the files below.</Quiet>;
  return (
    <TagGroup>
      {services.map((service) => (
        <Tag key={service.id} text={service.serviceName ?? ''} />
      ))}
    </TagGroup>
  );
};

const askLine = (view: ReviewView): string =>
  view.answerAsked
    ? `At this incident’s severity an answer is asked for. For agents: ${AGENT_LINE_MEANING[view.agentLine]}`
    : 'At this incident’s severity the card is a note: no answer is asked for.';

const Rhymes = ({ draft, isDisabled, change }: Omit<Props, 'view'>) => (
  <>
    <Text weight="semibold">Other files where the same cause lives</Text>
    <Quiet>
      No incident has happened in these files, and their card says so. The next incident often comes
      from one of them.
    </Quiet>
    <PlacesEditor
      kind="rhyme"
      places={draft.rhymes}
      isDisabled={isDisabled}
      onChange={(rhymes) => change({ rhymes })}
    />
  </>
);

const Footprint = ({ view, draft, isDisabled, change }: Props) => (
  <Part
    title="Where it sits"
    lead="Jira cannot see which files a fix changed, so you name them. A card appears when a change touches one."
  >
    <Text weight="semibold">Services, from the incident’s own records</Text>
    <Services view={view} />
    <Text weight="semibold">Files the fix changed</Text>
    <ReportedFiles view={view} />
    <PlacesEditor
      kind="file"
      places={draft.files}
      isDisabled={isDisabled}
      onChange={(files) => change({ files })}
    />
    {isSettled(view) && draft.rhymes.length === 0 ? null : (
      <Rhymes draft={draft} isDisabled={isDisabled} change={change} />
    )}
  </Part>
);

const Readers = ({ view, draft, isDisabled, change }: Props) => (
  <Part title="Who to ask, and who may read it">
    <TextInput
      id="team"
      label="The team to ask"
      value={draft.team}
      isDisabled={isDisabled}
      onChange={(team) => change({ team })}
    />
    <Choice
      id="audience"
      label="Who may read the card"
      options={AUDIENCES}
      value={draft.audience}
      isDisabled={isDisabled}
      onChange={(audience) => change({ audience })}
    />
    <Quiet>
      Anyone outside the audience sees only that a sore spot exists here, and whom to ask.
    </Quiet>
    <Quiet>{askLine(view)}</Quiet>
  </Part>
);

/** Everything the incident owner decides, on one page. About two minutes. */
export const ReviewForm = (props: Props) => {
  const { view, draft, isDisabled, change } = props;
  return (
    <Stack space="space.300">
      <Words {...props} />
      <Part
        title="The fix and the follow-ups"
        lead="The sore spot stays open until every follow-up is done, and deployed to production if it has code."
      >
        <Roles
          extras={view.extras}
          roles={view.roles}
          draft={draft.roles}
          isDisabled={isDisabled}
          onChange={(index, changes) => change({ roles: replaceAt(draft.roles, index, changes) })}
        />
      </Part>
      <Footprint {...props} />
      <Readers {...props} />
      {view.state === 'proposed' || isSettled(view) ? null : (
        <TextInput
          id="change-reason"
          label="Why these changes (needed to change which work counts as a follow-up, or to remove a file)"
          value={draft.changeReason ?? ''}
          long
          isDisabled={isDisabled}
          onChange={(changeReason) => change({ changeReason })}
        />
      )}
    </Stack>
  );
};
