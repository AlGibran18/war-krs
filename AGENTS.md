# War KRS: working instructions

A course registration simulator that proves, with measurements, that seats stay correct under a rush of 10,000 simulated students. The owner is Al Gibran (GitHub `AlGibran18`), an informatics student. This is a portfolio project without a deadline.

## Start of every session

1. Read `docs/PROGRESS.md`.
2. Read the current phase in `docs/ROADMAP.md`.
3. Read the parts of `docs/PRD.md` and `docs/DESIGN.md` that the phase needs.
4. Run `git status` and `git log --oneline -5`, then tell the owner in two sentences where the project stands.

## How the owner works

- Speak Indonesian with the owner, in simple words. Explain a new technical term when it first appears.
- Code, comments, documents, commits, and PRs are in English.
- Give one clear recommendation, not a list of options without direction.
- End a plan or a report with exactly one approval question.

Each phase follows these steps. Every permission is separate:

| Step | Who | What the owner writes |
| --- | --- | --- |
| Present the plan | Assistant | `Paparkan Fase X` |
| Approve the plan | Owner | `Setuju, mulai Fase X` |
| Build and test on a local branch, then report | Assistant | |
| Allow the push | Owner | `Push Fase X` |
| Push, and prepare a PR link with the text filled in | Assistant | |
| Open the PR | Owner | `PR sudah dibuat, cek CI` |
| Watch CI and report | Assistant | |
| Allow the merge | Owner | `Merge PR N` |
| Merge, check `main`, and propose the next step | Assistant | |

- Approval to build is not approval to push. Approval to push is not approval to merge.
- If the owner allows a merge while CI is running, wait for CI and merge only when everything passes.
- **A plan contains:** goal, what is built, what is not included, tasks of the owner and the assistant, risks and cost, recommendation.
- **A report contains:** what was built, a table of results, branch and commit status, limitations, and the owner's interview question for this phase with a short answer.
- Ask before any change outside the approved phase. New ideas go to `docs/IDEAS.md`.

## Rules for this project

- PostgreSQL alone decides seats. Never keep a seat count in Redis or in memory.
- Follow the transaction order in `docs/DESIGN.md`: student, stored answer, permit, term, rules, seat, insert, stored answer, commit.
- A refusal is a returned result, not an exception. An exception would roll back the stored answer.
- Send a response only after the commit.
- Use `JdbcTemplate` with visible SQL. No JPA.
- Never weaken a rule, target, or test to make something pass. Find the cause.
- Never make the naive engine worse on purpose.
- Never turn off `fsync` or `synchronous_commit`.
- If the documents disagree, or a test disproves the design, stop and ask the owner. Then correct the documents in the same PR.

## Tests and numbers

- Every business rule has a test that fails when its protection is removed.
- Integration tests use real PostgreSQL and Redis through Testcontainers.
- Concurrent tests use a barrier, not `sleep`. A flaky test is a bug.
- Every published number comes from a saved report with the computer, versions, seed, and commit.
- Say openly what failed, was skipped, or was not tested.
- Check the demo page in a real browser, also at phone size, and look at the screenshots.

## Git

- The author is `Al Gibran <fanigibran18@gmail.com>`. Check `git config user.name` and `user.email` before the first commit.
- Commits, PRs, and release notes contain no assistant names, no `Co-Authored-By` lines, and no generated footers.
- Branch: `phase-<number>/<short-topic>`, for example `phase-3a/safe-engine`. Never commit to `main`.
- Commit subjects are short and start with `feat:`, `fix:`, `test:`, `docs:`, or `chore:`.
- PR text: Summary, Changes, Validation, Limitations.
- Update the documents and `docs/PROGRESS.md` in the same PR as the code.
- Never force push to `main`, bypass branch protection, or skip a failing check.
- Before every push, run `git log origin/main..HEAD --format=full` and check the author, the committer, and the messages.

## Safety

- The budget is zero. Do not use a service that asks for a payment card.
- Never ask for tokens, passwords, or keys in the chat, and never write them to code or documents.
- Do not delete data or Docker volumes without permission. Look at the content first.
- `prototype/` drops the `public` schema of its database. Use it only with a throwaway database, and do not change its files.
- Do not commit `.env`, build output, or raw load test output.
