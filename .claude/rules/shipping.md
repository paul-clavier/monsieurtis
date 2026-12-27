# Shipping

The user doesn't read code. So don't ask them to review a pull request, or whether to merge or
deploy it: finished work goes online by itself, and what they get is the result.

A question, a plan or an idea to discuss isn't a request to build: answer it. "Don't merge",
"not yet" or "show me first" wins over this page.

## The way

1. Work on a branch, and try the change for real: in a browser for a page, not with tests only.
2. As nobody else reads the code, read the whole diff again as a reviewer would, before the pull
   request: bugs, security, data, what the rules here say.
3. Open the pull request to `main`. Merge it when every check of its last commit is green. A red
   check is repaired, never skipped, and a test is never weakened to pass.
4. Look at what the deploy would ship: `git log origin/<target>..origin/main`. Merging `main` into
   `app_<app>_main` or `infra_<root>_main` ships all of it, the work of others too. If some of it
   isn't yours and isn't known to be ready, ask.
5. Open the pull request from `main` to that branch, `deploy(<app>): …`, and merge it. Never push to
   it. Deploy only the apps that changed. If a root of `infra/` changed, it goes before the app.
6. Follow the deploy to its end, then check the live site: the change itself, not only that it
   answers. If it is broken, repair it, or revert it the same way, at once, and say so.

## Stop and ask first

- Data would be deleted, replaced or rewritten: a plan that destroys a database or a bucket, a
  migration that drops or rewrites something.
- It costs money, or could go over a free limit.
- Who can sign in or see something changes, or a protection gets weaker, and the user didn't ask
  for exactly that.
- Something goes out to other people: a message, or a new version of the Kuma app or of the CLI (a
  merge into `app_kuma_main` or `app_tis_main` publishes it).
- It needs a secret, an account or a console: that is the user's to do.
- It isn't what was asked, or two readings of the request give different results.

`infra/bootstrap` stays applied by hand, by the user. No `tofu apply` from a laptop.

## What to tell the user

In plain words, no code: what they can do now and where (the link), what was checked on the live
site, what wasn't, and what is left for them. Links to the pull requests at the end.
