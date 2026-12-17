/** What the companion says, in one place. */
export const WORDS = {
  notPaired:
    'Sore Spot is not paired with Jira, so nothing was checked. A workspace admin pairs it under Workspace settings, Forge apps.',
  couldNotCheck:
    'Sore Spot could not check this pull request, so it does not hold the merge. Nothing here means the code is safe.',
  adminOnly: 'Only a workspace admin can pair Sore Spot.',
  tooManyFiles:
    'Sore Spot: not checked. This pull request changes more files than Sore Spot reads from Bitbucket, so it cannot be checked whole and does not pass. Split it into smaller pull requests.',
} as const;
