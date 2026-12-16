/**
 * The gadget's one setting: whose records it ranks. By default the site's own, falling back to
 * the loaded public sample when the site has none yet; a dashboard can also pin either one.
 */
import React from 'react';
import { view } from '@forge/bridge';
import {
  Button,
  Form,
  FormFooter,
  Label,
  RadioGroup,
  Stack,
  Text,
  useForm,
  useProductContext,
} from '@forge/react';
import { gadgetWorld, WORLD_CHOICES } from '../../shared/gadgetConfig';

interface Inputs {
  world: string;
}

export const GadgetEdit = () => {
  const context = useProductContext();
  const saved = gadgetWorld(context);
  const { handleSubmit, register } = useForm<Inputs>();
  if (!context) return null;
  return (
    <Form onSubmit={handleSubmit((data) => view.submit({ world: data.world }))}>
      <Stack space="space.150">
        <Label labelFor="world">Which records</Label>
        <RadioGroup
          {...register('world')}
          name="world"
          defaultValue={saved ?? 'auto'}
          options={WORLD_CHOICES}
        />
        <Text>
          The ranking rule is the same either way: work that hits a follow-up&apos;s code most comes
          first.
        </Text>
        <FormFooter>
          <Button appearance="primary" type="submit">
            Save
          </Button>
        </FormFooter>
      </Stack>
    </Form>
  );
};
