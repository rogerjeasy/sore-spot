import React, { useState } from 'react';
import { Text } from '@forge/react';
import { useLocation, useNavigate } from '@forge/react/router';
import type { ChangeInput, CheckScreenResult } from '../../../shared/api';
import type { CheckExample } from '../../../shared/views/start';
import { SENTENCE } from '../../../shared/words';
import { call } from '../../api';
import { Problem, SampleTag } from '../../components/basics';
import { Divider } from '../../components/card/parts';
import { Section } from '../../components/Section';
import { useLoad } from '../../hooks/useLoad';
import { useRun } from '../../hooks/useRun';
import type { CheckPrefill } from '../../links';
import { readPrefill, ROUTE } from '../../links';
import { CheckForm } from './CheckForm';
import { CheckResultView } from './CheckResultView';
import { Examples, examplesIn } from './Examples';

/** Sample and real records never mix: the tag follows what the check actually found. */
const isSample = (result?: CheckScreenResult): boolean =>
  result?.you.cards.some((card) => card.world === 'sample') ?? false;

const toPrefill = (example: CheckExample): CheckPrefill => ({
  workItem: example.workItem?.key,
  path: example.path,
  repository: example.repository,
});

/** The same check a coding agent makes, on a screen. */
export const CheckPage = () => {
  const navigate = useNavigate();
  const [prefill, setPrefill] = useState(readPrefill(useLocation().search));
  const options = useLoad(() => call('getCheckOptions'));
  const start = useLoad(() => call('getStart'));
  const { busy, error, run } = useRun();
  const [change, setChange] = useState<ChangeInput>();
  const [result, setResult] = useState<CheckScreenResult>();
  const check = (input: ChangeInput) => {
    setChange(input);
    void run(async () => setResult(await call('checkChange', input)));
  };
  const tryExample = (example: CheckExample) => {
    setPrefill(toPrefill(example));
    check({
      workItemKey: example.workItem?.key,
      paths: [example.path],
      repository: example.repository || undefined,
    });
  };
  return (
    <Section
      title="Check a change: what would a coding agent be told?"
      lead="Name the files a change will touch. Before any code is written, you see the card an agent gets."
      aside={isSample(result) ? <SampleTag world="sample" /> : undefined}
    >
      <Text>{SENTENCE.checkFraming}</Text>
      <Examples examples={examplesIn(start.data?.sample)} busy={busy} onTry={tryExample} />
      <CheckForm
        key={`${prefill.workItem ?? ''}|${prefill.path ?? ''}`}
        options={options.data}
        prefill={prefill}
        busy={busy}
        onCheck={check}
      />
      <Problem message={error ?? options.error} />
      {result ? (
        <>
          <Divider />
          <CheckResultView
            result={result}
            onChanged={() => change && check(change)}
            onOpenReview={(id) => navigate(ROUTE.review(id))}
          />
        </>
      ) : null}
    </Section>
  );
};
