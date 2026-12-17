/**
 * Which files a fix's history may propose: the files the whole repository shares never, an
 * umbrella task nothing, and a key at most its ten most changed files. The rules live with the
 * GitHub Action, in plain JavaScript, so the Action and the Jira app read one list.
 */
export {
  FILES_PER_KEY,
  isRepositoryWide,
  REPOSITORY_WIDE,
  UMBRELLA_COMMITS,
} from '../../github/src/fixFileRules.mjs';
