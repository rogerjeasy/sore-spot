import React, { useEffect, useState } from 'react';
import { Button, Heading, Inline, LoadingButton, Text } from '@forge/react';
import { useNavigate, useParams } from '@forge/react/router';
import { incidentDate, incidentTitle } from '../../../shared/format';
import { APPROVE, savedLine, TO_REVIEW } from '../../../shared/reviewWords';
import type { ReviewInput, ReviewView } from '../../../shared/views/review';
import { call } from '../../api';
import { Loading, Notice, Problem, Quiet, SampleTag, WorkItemLink } from '../../components/basics';
import { Divider } from '../../components/card/parts';
import { Lifecycle } from '../../components/Lifecycle';
import { Mark } from '../../components/Mark';
import { Receipt } from '../../components/Receipt';
import { Section } from '../../components/Section';
import { useLoad } from '../../hooks/useLoad';
import { useRun } from '../../hooks/useRun';
import { ROUTE } from '../../links';
import { Chain } from './Chain';
import { Decisions } from './Decisions';
import { ModelDraft } from './ModelDraft';
import { toDraft } from './draft';
import { History } from './History';
import { Renames } from './Renames';
import { RepositoryPlaces } from './RepositoryPlaces';
import { ReviewForm } from './ReviewForm';

const Header = ({ view }: { view: ReviewView }) => (
  <Inline space="space.100" alignBlock="center" shouldWrap>
    <Mark state={view.state} />
    <Text color="color.text.subtle">{incidentDate(view.incident)}</Text>
    <WorkItemLink item={{ ...view.incident, title: incidentTitle(view.incident) }} withTitle />
    {view.priorityName ? <Quiet>{`Priority ${view.priorityName}`}</Quiet> : null}
    {view.owner?.name ? <Quiet>{`· ${view.owner.name} ran this incident`}</Quiet> : null}
  </Inline>
);

/** What the page says about the state the sore spot is in, in one calm line. */
function stateLine(view: ReviewView): string {
  if (view.state === 'retired')
    return 'This sore spot is retired. The code it named is gone, so it is silent and stays in the history.';
  if (view.state === 'accepted')
    return 'A named person accepted this sore spot’s risk until a review date. Its card asks for nothing until then.';
  if (view.state === 'healed')
    return 'This sore spot has healed. Its card no longer appears, and agents no longer need to ask.';
  if (view.state === 'open')
    return 'This sore spot is open. Its card appears wherever a change touches it.';
  return 'To review: records proposed this sore spot. It stays a quiet note until its incident’s owner approves it here.';
}

/** Whether the cure held: known once it held long enough, or once it was hurt again. */
function heldOf(view: ReviewView): boolean | undefined {
  if (view.receipt?.reinjured) return false;
  return view.receipt?.heldDays !== undefined ? true : undefined;
}

const approveLabel = (view: ReviewView): string =>
  view.words.approved ? APPROVE.again : APPROVE.first;

/** The review being read and edited: what is stored, the draft, and the act of approving. */
function useReview(soreSpotId: string) {
  const { data, error, loading, setData, reload } = useLoad(
    () => call('getReview', { soreSpotId }),
    soreSpotId,
  );
  const [draft, setDraft] = useState<ReviewInput>();
  const [saved, setSaved] = useState<string>();
  const { busy, error: failed, run } = useRun();
  useEffect(() => {
    if (data) setDraft(toDraft(data));
  }, [data]);
  const approve = () =>
    void run(async () => {
      if (!draft) return;
      const view = await call('approveReview', draft);
      setData(view);
      setDraft(toDraft(view));
      setSaved(savedLine(view.state));
    });
  return {
    view: data,
    draft,
    setDraft,
    saved,
    busy,
    loading,
    problem: failed ?? error,
    approve,
    reload: () => void reload(),
  };
}

interface ActionsProps {
  view: ReviewView;
  busy: boolean;
  readOnly: boolean;
  onApprove: () => void;
  /** Just approved: the way back is to the others that wait. */
  saved: boolean;
}

const Actions = ({ view, busy, readOnly, onApprove, saved }: ActionsProps) => {
  const navigate = useNavigate();
  return (
    <Inline space="space.100" shouldWrap>
      {readOnly ? null : (
        <LoadingButton appearance="primary" isLoading={busy} onClick={onApprove}>
          {approveLabel(view)}
        </LoadingButton>
      )}
      {/* While it waits for review, or just after, the way back is to the others that wait. */}
      {view.state === 'proposed' || saved ? (
        <Button
          appearance="subtle"
          onClick={() => navigate(`${ROUTE.board}?world=${view.world}&tab=review`)}
        >
          {TO_REVIEW.back}
        </Button>
      ) : (
        <Button appearance="subtle" onClick={() => navigate(ROUTE.board)}>
          Back to Follow-ups
        </Button>
      )}
    </Inline>
  );
};

const Said = ({ line }: { line?: string }) =>
  line ? (
    <Notice>
      <Text>{line}</Text>
    </Notice>
  ) : null;

/** The extras, where a Jira admin turned them on: renames reported by merged pull requests. */
const ExtraParts = ({ view, onChanged }: { view: ReviewView; onChanged: () => void }) =>
  view.extras ? <Renames view={view} onChanged={onChanged} /> : null;

/** The incident owner's review: the only work Sore Spot asks of anyone. */
export const ReviewPage = () => {
  const { soreSpotId = '' } = useParams();
  const review = useReview(soreSpotId);
  const { view, draft, busy } = review;
  // Adopting the model's draft refills the fields, which are uncontrolled: they remount.
  const [adopted, setAdopted] = useState(0);
  if (review.loading && !view) return <Loading label="Reading the sore spot" />;
  if (!view || !draft) return <Problem message={review.problem} />;
  const readOnly = !view.canDecide || view.state === 'healed' || view.state === 'retired';
  return (
    <Section
      title="Review a sore spot"
      lead="About two minutes. Records proposed everything here; you decide."
      aside={<SampleTag world={view.world} />}
    >
      <Header view={view} />
      <Lifecycle state={view.state} held={heldOf(view)} />
      <Said line={stateLine(view)} />
      {view.receipt ? <Receipt receipt={view.receipt} /> : null}
      {view.canDecide ? null : (
        <Quiet>
          Reviewing a sore spot needs the right to edit its incident. You can read it here.
        </Quiet>
      )}
      <ModelDraft
        view={view}
        editable={!readOnly}
        reload={review.reload}
        onUse={({ whatHappened, watchFor }) => {
          review.setDraft({ ...draft, whatHappened, watchFor });
          setAdopted(adopted + 1);
        }}
      />
      <ReviewForm
        key={`${view.words.version}:${adopted}`}
        view={view}
        draft={draft}
        isDisabled={readOnly || busy}
        change={(changes) => review.setDraft({ ...draft, ...changes })}
      />
      <Problem message={review.problem} />
      <Said line={review.saved} />
      <RepositoryPlaces view={view} onChanged={review.reload} />
      <Actions
        view={view}
        busy={busy}
        readOnly={readOnly}
        onApprove={review.approve}
        saved={Boolean(review.saved)}
      />
      <Chain soreSpotId={view.soreSpotId} onEvidence={review.reload} />
      <ExtraParts view={view} onChanged={review.reload} />
      <Decisions view={view} onChanged={review.reload} />
      <Divider />
      <Heading size="xsmall" as="h3">
        History
      </Heading>
      <History entries={view.history} />
    </Section>
  );
};
