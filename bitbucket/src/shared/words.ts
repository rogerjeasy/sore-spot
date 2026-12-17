/** What the companion says, in one place. */
export const WORDS = {
  notPaired:
    'Sore Spot is not paired with Jira, so nothing was checked. A workspace admin pairs it under Workspace settings, Forge apps.',
  couldNotCheck:
    'Sore Spot could not be reached, so it does not hold the merge. Nothing here means the code is safe.',
  slowButUp:
    'Sore Spot: not checked. Sore Spot is up but did not finish checking this pull request in time, so it does not pass. Try the merge again.',
  failing:
    'Sore Spot: not checked. Sore Spot was reached but is failing, so this pull request does not pass. Try the merge again in a few minutes.',
  /** After Sore Spot's own reason, when it refused the check. */
  refused: 'The merge is held until the check runs again and passes.',
  unreadableReply:
    'Sore Spot: not checked. Its reply could not be read, so this pull request does not pass. Try again; if it keeps happening, pair again.',
  notRead:
    'Sore Spot: not checked. Bitbucket did not give this pull request’s files, so it does not pass. Try again in a minute.',
  adminOnly: 'Only a workspace admin can pair Sore Spot.',
  tooManyFiles:
    'Sore Spot: not checked. This pull request changes more files than Sore Spot reads from Bitbucket, so it cannot be checked whole and does not pass. Split it into smaller pull requests.',
} as const;
