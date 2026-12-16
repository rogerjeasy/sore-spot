/** A button that removes something: it first says exactly what goes, and asks. */
import React, { useState } from 'react';
import {
  Button,
  LoadingButton,
  Modal,
  ModalBody,
  ModalFooter,
  ModalHeader,
  ModalTitle,
  ModalTransition,
  Text,
} from '@forge/react';

export interface ConfirmWords {
  /** The button on the page. */
  button: string;
  /** The question at the top of the dialog. */
  title: string;
  /** The button in the dialog that does it. */
  confirm: string;
  /** The button in the dialog that leaves everything as it is. */
  cancel: string;
}

interface Props {
  words: ConfirmWords;
  /** Exactly what goes, in plain words. */
  what: string;
  appearance?: 'primary' | 'subtle';
  isLoading: boolean;
  onConfirm: () => void;
}

export const ConfirmButton = ({ words, what, appearance, isLoading, onConfirm }: Props) => {
  const [asking, setAsking] = useState(false);
  const close = () => setAsking(false);
  return (
    <>
      <LoadingButton appearance={appearance} isLoading={isLoading} onClick={() => setAsking(true)}>
        {words.button}
      </LoadingButton>
      <ModalTransition>
        {asking ? (
          <Modal onClose={close}>
            <ModalHeader>
              <ModalTitle>{words.title}</ModalTitle>
            </ModalHeader>
            <ModalBody>
              <Text>{what}</Text>
            </ModalBody>
            <ModalFooter>
              <Button appearance="subtle" onClick={close}>
                {words.cancel}
              </Button>
              <Button
                appearance="danger"
                onClick={() => {
                  close();
                  onConfirm();
                }}
              >
                {words.confirm}
              </Button>
            </ModalFooter>
          </Modal>
        ) : null}
      </ModalTransition>
    </>
  );
};
