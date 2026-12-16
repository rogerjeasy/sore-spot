# Demo: a GitHub pull request on Wikimedia's real Puppet files

This folder is meant to become a small demo repository on GitHub. A pull request there that
changes one of these files should run into the sore spots of Sore Spot's
"Wikimedia public record, replayed" sample world, and Sore Spot's pull request check should
say so. Nothing here has been pushed or published.

The files are real: an unchanged excerpt of `wikimedia/operations-puppet`, branch
`production`, as of 16 December 2026, at the paths the sample world names. Where they come
from and under which licence: [NOTICE.md](NOTICE.md). They are Puppet code for Wikimedia's
servers; there is nothing to build or run here.

## Which file speaks

The sample world's repository is `wikimedia/operations-puppet`, so a check matches these
paths. As of the replay day, 12 February 2020:

| File | Sore spots | Open follow-ups |
| --- | --- | --- |
| `modules/varnish/manifests/wikimedia_vcl.pp` | 2019-02-11 varnish | T216140 (Low, still open today) |
| `modules/varnish/manifests/instance.pp` | 2019-02-11 varnish, 2020-01-08 mw-api | T216140; T183146, T217924, T242620, T243009 |
| `modules/profile/manifests/trafficserver/backend.pp` | 2020-01-08 mw-api | T183146, T217924, T242620, T243009 |
| `modules/varnish/templates/upload-frontend.inc.vcl.erb` | 2020-02-04 maps (the 2019-06-03 port saturation one healed on 5 February 2020) | T228497 |
| `modules/gerrit/templates/gerrit.config.erb` | 2019-03-27 gerrit | T184086 (still open today) |

`wikimedia_vcl.pp` is the clearest: one incident, one follow-up, and T216140 has been open
since February 2019. It is also the file the sample world's first check uses.

The world names five more files that are no longer in the repository, so they are not here:
`modules/cacheproxy/manifests/instance_pair.pp`, `modules/profile/manifests/cache/text.pp`,
`modules/varnish/templates/vcl/wikimedia-common.inc.vcl.erb`,
`modules/monitoring/manifests/alerts/http_availability.pp` and
`modules/gerrit/files/homedir/.gitconfig`.

## Before using it

- Load the Wikimedia world from Apps → Sore Spot → Start here.
- The repository's name must match `wikimedia/operations-puppet` the way the pull request
  check matches repositories. A copy under another owner may match only by its name,
  `operations-puppet`.
- Read the licence table in [NOTICE.md](NOTICE.md) first: three of the five files carry no
  explicit licence.
