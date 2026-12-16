# Notice

The files under `modules/` are an excerpt of Wikimedia's `operations/puppet` repository,
copied unchanged, at their own paths, for a Sore Spot demo. They are not Sore Spot's code,
and this excerpt is not made or endorsed by Wikimedia.

- Source: https://github.com/wikimedia/operations-puppet, the public GitHub mirror of
  https://gerrit.wikimedia.org/r/plugins/gitiles/operations/puppet/
- Branch `production`, fetched on 16 December 2026 from
  `https://raw.githubusercontent.com/wikimedia/operations-puppet/production/<path>`. The
  branch's head at that time was commit `e22648ba9bae4c53d1bdf6b8d7c609a00a91da1a`.
- Copyright: the contributors to Wikimedia's operations/puppet, as recorded in its history.

## Licence

`LICENSE` is the repository's own licence statement, copied unchanged. It says that most of
the code is under the Apache License 2.0, that licences are marked file by file with SPDX
headers added over time, and that files without a header carry no explicit licence yet.
`LICENSE-Apache-2.0.txt` is the text of that licence, from
https://www.apache.org/licenses/LICENSE-2.0.txt.

File by file, as fetched:

| File | Licence marked in the file |
| --- | --- |
| `modules/varnish/templates/upload-frontend.inc.vcl.erb` | `SPDX-License-Identifier: Apache-2.0` |
| `modules/profile/manifests/trafficserver/backend.pp` | `SPDX-License-Identifier: Apache-2.0` |
| `modules/varnish/manifests/instance.pp` | None. Covered only by the repository's `LICENSE` statement |
| `modules/varnish/manifests/wikimedia_vcl.pp` | None. Covered only by the repository's `LICENSE` statement |
| `modules/gerrit/templates/gerrit.config.erb` | None. Covered only by the repository's `LICENSE` statement |

The three files with no header have no explicit licence. Before this folder is published
anywhere, either confirm their licence with Wikimedia or publish only the two Apache-2.0
files.
