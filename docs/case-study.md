# I built a tool that finds what a pull request can break. Then I tested whether it matters.

**In short:** Cortex lists the code that depends on a change. In my first test it had listed 86% to 100% of the files that broke, depending on the language. Then I tried it on 77 real breakages from open source projects. Only 8 of them broke code in a file the change hadn't touched, and Cortex named 2 of those 8.

## The idea

A diff shows the lines that changed. It doesn't show who depends on them. Cortex reads a repository into a graph of which function uses which, and when a pull request opens, it comments with everything up to three steps away from the change.

There's no AI in it. TypeScript, Python, C and C++ are resolved by type, using `ts-morph`, Pyright and clangd, and the graph is stored in PostgreSQL. Your code is read, never run.

## The first test looked great

I renamed functions and classes in 11 public projects, left everything that used them alone, and checked which files broke. Cortex wasn't tuned on any of these projects.

| TypeScript | Python | C | C++ |
|---|---|---|---|
| 93% (120 of 129) | 96% (227 of 237) | 100% (156 of 156, one project) | 86% (124 of 144) |

Those numbers are correct. But they answer "does Cortex find the callers?", not "does that stop bugs?" Anyone can now ask an AI to review a pull request, so the second question decides whether Cortex is worth using.

## The second test

Maintainers often name the change that caused a bug when they fix it: "Regression in 659d242". That makes an honest test set, because the people who know the code made the link.

1. I searched the history of 32 well-known Python projects and found 854 such pairs. Of those, 612 changed a reasonable amount of source code.
2. I picked 77 at random, at most 12 from one project. They come from 24 projects, including Django, mypy, Ansible and Airflow.
3. For each one, I wrote down where it broke **before** running Cortex.
4. I ran Cortex's normal review on the cases it could possibly help with, using the code as it was just before the change. One of those runs didn't finish, but its fault was in a file the change had edited, which Cortex never lists.

I also set a rule beforehand: if fewer than 15 of the 77 broke code in a file the change hadn't touched, the problem is too rare, and I stop there.

## What came out

![Of 77 real breakages, 58 were in the code the change touched, 10 elsewhere in the same files, 8 in another file and 1 was unclear. Cortex named 2 of the 8.](case-study.svg)

Eight is well under 15. Counting every fix that edited another source file, even just to tidy up, gives 13. The same count over all 612 cases gives the same share, 17%, so the sample wasn't unlucky.

Of the 8 that broke another file, Cortex:

- **named the broken code in 2**, at position 6 of 67 and position 10 of 718 in its list;
- **listed the right file but the wrong function in 1**, at position 207 of 616;
- **missed 5.**

## Why it missed them

The five it missed broke through data, not through calls:

- **Django** made the data of an uploaded form read-only. Code in another file still tried to change it, and crashed.
- **Ansible** removed a value from a task's arguments. Another file still looked for it there.
- **pytest** started printing "errors" instead of "error". A helper that reads pytest's own output was looking for the old word.

No function in these chains calls the one that changed, so a graph of calls can't connect them.

## What I learned

- **A good score can measure the wrong thing.** Renames are easy to test, but tests and type checkers usually catch them too. The breakages that get past them are subtler.
- **Most breakages are where the reviewer is already looking.** In 58 of 77 cases the fault was in the changed code itself: an input nobody had thought of, a slowdown, a slip while tidying up. A list of callers doesn't help with that.
- **Long lists hide right answers.** A correct entry among 718 is easy to overlook.
- **One improvement is clear.** Cortex leaves out the files a pull request already changes. Following calls into those as well would have reached at least 4 of the 10 breakages there.
- **Set the stopping rule first.** Afterwards, I'd have been tempted to explain the result away.

## What this doesn't show

- It covers Python only, in mature projects with good tests. Code with few tests may break differently.
- It only includes breakages that got past review and tests. What Cortex or a test would have caught earlier never shows up here.
- I worked on this with an AI assistant, which ran the experiment and read the 77 cases. Nobody has checked its verdicts a second time. [Every case is listed](../server/eval/real-breakages/cases.csv) with links to the change and the fix, so you can.
- I didn't test whether Cortex helps an AI find its way around code faster.

## Where that leaves Cortex

It does what it says: it shows who depends on a change, and it's accurate at that. It's useful for finding your way around unfamiliar code and for planning a change. It isn't a safety net for pull requests, and I'd rather say so here than let someone find out.

[Live site](https://cortex-ten-umber.vercel.app) · [How the accuracy was measured](../server/eval/README.md#rename-test) · [All 77 cases](../server/eval/real-breakages/cases.csv)
