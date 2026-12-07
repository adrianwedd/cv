# Cross-property consent (adrianwedd.com and cv.adrianwedd.com)

One documented consent model covers both properties. The main site owns the
banner, the category wording and the migration; the CV reads the same state and
applies only the categories it actually uses.

## State model

| Item | Value |
| --- | --- |
| Cookie | `adrianwedd_consent` |
| Value | `v1.a{0|1}.d{0|1}.p{0|1}.t{unix seconds}` — analytics, advertising, personalisation, decision time |
| Domain | `.adrianwedd.com` |
| Path | `/` |
| Expiry | 180 days (`max-age=15552000`), refreshed only on a new decision |
| Attributes | `SameSite=Lax`, `Secure` over HTTPS |
| Legacy values | `a`, `d`, `p` letter combinations written by earlier main-site builds are still accepted |

Absent, malformed, expired or unrecognised state means **denied**. A denial is
written and kept, so a visitor is asked once, not once per visit.

One host can see the same decision twice: the shared `.adrianwedd.com` cookie,
and a host-only fallback the CV writes only when the shared cookie cannot be
set. Both copies are read and the **newest** wins, so an older local copy can
never shadow a fresher shared decision. Undated legacy letter values always
lose to a dated decision.

## Behaviour per property

- `adrianwedd.com` — Google Analytics 4, AdSense and the LinkedIn Insight tag are
  all gated by the corresponding category. The banner is the only prompt.
- `cv.adrianwedd.com` — analytics only. The CV never loads AdSense or the
  LinkedIn Insight tag; advertising tracking was removed rather than gated
  because no current purpose justified it. Nothing third-party loads before
  analytics is granted: no `gtag.js`, no measurement requests, no pixels.

Consent mode signals are not treated as prevention. The CV does not load the GA
library at all until consent exists, so there is no tag to suppress.

## Prompting and withdrawal

- The CV shows its banner only when no valid decision exists; a decision made on
  either property suppresses the other property's prompt.
- Both properties expose withdrawal: the main site through its banner, the CV
  through the footer `Cookie settings` control.
- Withdrawal on the CV clears the cookie and reloads the page, so an
  already-initialised tag cannot keep measuring after the choice is reversed.

## Failure behaviour

If consent state cannot be read (storage or cookies blocked), the CV behaves as
denied and remains fully usable. Consent failures never block navigation,
rendering or downloads.

## Coupling

The CV depends on the main site continuing to write `adrianwedd_consent` on
`.adrianwedd.com` with the value format above. Changing the format, the domain
scope or the expiry is a cross-repository change: update both sites and this
document in the same release, and keep accepting the previous format for the
length of one expiry window.
