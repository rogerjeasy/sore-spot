/**
 * The incidents behind a follow-up's came-back count: their keys and dates, only those the
 * viewer may open in Jira. The rest are counted, never named.
 */
import React from 'react';
import {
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
import { formatDate } from '../../../shared/format';
import { CAME_BACK_ROWS } from '../../../shared/cameBackWords';
import { call } from '../../api';
import { Loading, Problem, Quiet } from '../../components/basics';
import { useLoad } from '../../hooks/useLoad';

export const CameBackDialog = ({
  followUpId,
  onClose,
}: {
  followUpId: string;
  onClose: () => void;
}) => {
  const { data, error, loading } = useLoad(() => call('getCameBackRows', { followUpId }));
  return (
    <ModalTransition>
      <Modal onClose={onClose} width="medium">
        <ModalHeader>
          <ModalTitle>{CAME_BACK_ROWS.title}</ModalTitle>
        </ModalHeader>
        <ModalBody>
          <Stack space="space.150">
            {loading ? <Loading label="Reading the incidents behind this count" /> : null}
            <Problem message={error} />
            {data ? <Text>{CAME_BACK_ROWS.counted(data.episodes, data.alerts)}</Text> : null}
            {data?.rows.map((row) => (
              <Inline key={row.key} space="space.100" alignBlock="baseline">
                <Link href={`/browse/${row.key}`} openNewTab>
                  {row.key}
                </Link>
                <Text color="color.text.subtle">{formatDate(row.at)}</Text>
              </Inline>
            ))}
            {data && data.rows.length === 0 && data.alerts > 0 ? (
              <Quiet>{CAME_BACK_ROWS.none}</Quiet>
            ) : null}
            {data && data.rows.length > 0 && data.notListed > 0 ? (
              <Quiet>{CAME_BACK_ROWS.notListed(data.notListed)}</Quiet>
            ) : null}
            <Quiet>{CAME_BACK_ROWS.lead}</Quiet>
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
