import React from 'react';
import {
  Button,
  Inline,
  Lozenge,
  Modal,
  ModalBody,
  ModalFooter,
  ModalHeader,
  ModalTitle,
  ModalTransition,
  Stack,
  Text,
} from '@forge/react';
import type { World } from '../../../shared/domain';
import { formatDate } from '../../../shared/format';
import type { NumberKind } from '../../../shared/views/board';
import type { TouchRow } from '../../../shared/views/pressure';
import { HISTORY_ROW } from '../../../shared/historyWords';
import { ANSWER_WORD, LABEL } from '../../../shared/words';
import { call } from '../../api';
import { EmptyLine, Loading, Problem, Quiet, WorkItemLink } from '../../components/basics';
import { Divider } from '../../components/card/parts';
import { useLoad } from '../../hooks/useLoad';

export interface NumberQuestion {
  kind: NumberKind;
  world: World;
  followUpId?: string;
}

const TITLE: Record<NumberKind, string> = {
  run_into: 'Work that hit this in the last 30 days',
  plans_changed: 'Plans changed in the last 30 days',
};

const TouchLine = ({ row }: { row: TouchRow }) => (
  <Stack space="space.050">
    <Inline space="space.100" alignBlock="baseline" shouldWrap>
      <Text color="color.text.subtle">{formatDate(row.at)}</Text>
      {row.workItem ? <WorkItemLink item={row.workItem} withTitle /> : null}
      {row.fromHistory ? <Text>{HISTORY_ROW}</Text> : null}
      <Lozenge>{row.actorKind === 'agent' ? 'An agent' : 'A person'}</Lozenge>
    </Inline>
    <Quiet>{[row.incidentKey, row.place].filter(Boolean).join(' · ')}</Quiet>
    {row.answer ? (
      <Inline space="space.100" alignBlock="center" shouldWrap>
        <Lozenge appearance="inprogress">{ANSWER_WORD[row.answer.kind]}</Lozenge>
        {row.answer.unconfirmed ? <Lozenge appearance="moved">{LABEL.unconfirmed}</Lozenge> : null}
        <Text>{`“${row.answer.line}”`}</Text>
      </Inline>
    ) : row.fromHistory ? null : (
      <Quiet>No answer yet.</Quiet>
    )}
  </Stack>
);

/** Every number opens the rows behind it: changes and answers, never a list of people. */
export const NumberRowsDialog = ({
  question,
  onClose,
}: {
  question: NumberQuestion;
  onClose: () => void;
}) => {
  const { data, error, loading } = useLoad(() => call('getNumberRows', question));
  return (
    <ModalTransition>
      <Modal onClose={onClose} width="large">
        <ModalHeader>
          <ModalTitle>{TITLE[question.kind]}</ModalTitle>
        </ModalHeader>
        <ModalBody>
          <Stack space="space.150">
            {loading ? <Loading label="Reading the rows behind this number" /> : null}
            <Problem message={error} />
            {data && data.rows.length === 0 ? (
              <EmptyLine>Nothing has been counted here yet.</EmptyLine>
            ) : null}
            {data?.rows.map((row) => (
              <Stack key={row.id} space="space.150">
                <TouchLine row={row} />
                <Divider />
              </Stack>
            ))}
            <Quiet>Counts only. Sore Spot keeps no list of who hit a sore spot.</Quiet>
          </Stack>
        </ModalBody>
        <ModalFooter>
          <Button appearance="subtle" onClick={onClose}>
            Close
          </Button>
        </ModalFooter>
      </Modal>
    </ModalTransition>
  );
};
