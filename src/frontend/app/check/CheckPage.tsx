import React, { useState } from 'react';
import { useLocation, useNavigate } from '@forge/react/router';
import type { ChangeInput, CheckScreenResult } from '../../../shared/api';
import { call } from '../../api';
import { Problem, SampleTag } from '../../components/basics';
import { Divider } from '../../components/card/parts';
import { Section } from '../../components/Section';
import { useLoad } from '../../hooks/useLoad';
import { useRun } from '../../hooks/useRun';
import { readPrefill, ROUTE } from '../../links';
import { CheckForm } from './CheckForm';
import { CheckResultView } from './CheckResultView';

/** Sample and real records never mix: the tag follows what the check actually found. */
const isSample = (result?: CheckScreenResult): boolean =>
  result?.you.cards.some((card) => card.world === 'sample') ?? false;

/** The same check a coding agent makes, on a screen. */
export const CheckPage = () => {
  const navigate = useNavigate();
  const prefill = readPrefill(useLocation().search);
  const options = useLoad(() => call('getCheckOptions'));
  const { busy, error, run } = useRun();
  const [change, setChange] = useState<ChangeInput>();
  const [result, setResult] = useState<CheckScreenResult>();
  const check = (input: ChangeInput) => {
    setChange(input);
    void run(async () => setResult(await call('checkChange', input)));
  };
  return (
    <Section
      title="Check a change"
      lead="Name the files you are about to change. You see what a coding agent would be told, before any code is written."
      aside={isSample(result) ? <SampleTag world="sample" /> : undefined}
    >
      <CheckForm options={options.data} prefill={prefill} busy={busy} onCheck={check} />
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
