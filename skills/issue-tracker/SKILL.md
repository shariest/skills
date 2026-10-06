---
name: issue-tracker
description: 프로젝트에서 발견한 이슈(버그·보안 구멍·명세 불일치·UX 결함)를 그 저장소의 issues/pending/ 에 기록하고, 수정을 시작하면 in-progress/, 끝나면 done/ 으로 옮긴다. 작업 중 결함을 발견했을 때, 사용자가 이슈를 기록·정리하라고 할 때, 이슈를 고치기 시작하거나 완료 처리할 때, 이슈 폴더 상태를 점검할 때 쓴다. Use when a defect is found while working, or when asked to record, start, finish, or check an issue.
---

# 이슈 추적

이슈는 코드를 소유한 저장소 안에 파일로 남긴다. 상태는 폴더가 말한다.

| 폴더 | 뜻 | 상태 줄 |
|---|---|---|
| `issues/pending/` | 대기 — 발견했고 아직 손대지 않음 | `- 상태: pending` |
| `issues/in-progress/` | 진행중 — 고치기 시작함 | `- 상태: in-progress` |
| `issues/done/` | 완료 — 수정이 끝나고 검증됨 | `- 상태: done (커밋 해시, 날짜)` |

폴더 세 개는 각각 `.gitkeep` 을 둔다. 없는 폴더는 스크립트가 만든다.

## 스크립트

이 스킬 폴더의 `scripts/issue.mjs` (Node 18 이상, 의존성 없음). 전역 설치 위치는 보통
`~/.agents/skills/issue-tracker/scripts/issue.mjs` (Windows: `%USERPROFILE%\.agents\skills\issue-tracker\scripts\issue.mjs`).

```
node <스킬 폴더>/scripts/issue.mjs new "<요약>"                                 # issues/pending/{오늘}_{요약}.md 템플릿 생성
node <스킬 폴더>/scripts/issue.mjs start issues/pending/X.md                     # in-progress 로 옮기고 상태 줄 갱신
node <스킬 폴더>/scripts/issue.mjs done issues/in-progress/X.md "abc1234, 2026-10-06"   # 검증 기록을 확인하고 done 으로 이동
node <스킬 폴더>/scripts/issue.mjs move issues/done/X.md pending                 # 임의 상태로
node <스킬 폴더>/scripts/issue.mjs check                                         # 폴더·상태 줄·중복·완료 기록 점검, 위반이면 종료 코드 1
```

## 1. 이슈를 발견했을 때

1. 저장소 루트를 정한다(`git rev-parse --show-toplevel`). 이슈는 **그 코드를 소유한 저장소**의 `issues/` 에 쓴다.
   다른 프로젝트 코드의 문제를 지금 저장소에 쓰지 않는다. 사용자가 쓰지 말라고 한 경로에는 만들지 않는다.
2. `new "<요약>"` 으로 `issues/pending/{YYYY-MM-DD}_{요약}.md` 를 만든다. 요약은 짧게, 공백은 `-` 로 바뀐다. 날짜는 발견한 날이다. 같은 이름이 세 상태 폴더 중 어디에든 있으면 생성이 거부된다. 기존 이슈를 이어서 쓰거나, 별개 이슈라면 요약을 구체화한다.
3. 내용을 채운다. 한 파일에 이슈 하나.
   - 제목(H1), 코드 블록 밖의 `- 상태:` 줄 하나, 발견 날짜·경로, 영역
   - 요약 · 재현 절차 · 근거(로그 ID, 실행 ID, 요청 ID) · 원인(`파일:줄`) · 영향 · 현재 우회 · 수정안 · 검증 방법 · 검증 결과
   - 재현 스크립트는 파일 안에 넣는다. 스크래치 파일은 남지 않는다.
   - 다른 사람이 읽는 글이다. 평문으로, 사실만 쓴다.
4. 이슈를 적는 것과 고치는 것은 별개다. 고치라는 지시가 없으면 `pending` 에 두고 보고한다.

## 2. 고치기 시작할 때

1. 머지 대상은 기본 `develop`, 사용자가 지정했다면 그 브랜치다. 로컬에 없고 원격 추적 브랜치가 있으면 그것을 추적하는 로컬 브랜치를 만든다. 둘 다 없으면 기준을 추측해 만들거나 다른 브랜치로 대체하지 말고 보고한다.
2. 이슈 전용 브랜치와 worktree 를 만든다: `git worktree add -b <이슈-브랜치> <작업 경로> <대상 브랜치>`. 이슈 파일이 대상 브랜치에 없으면 해당 이슈 파일만 가져온다. 이미 전용 worktree 가 있으면 재사용하되, detached HEAD 라면 **커밋 전에** `git -C <작업 경로> switch -c <이슈-브랜치>` 로 현재 HEAD 에 브랜치를 붙인다.
3. 작업 worktree 에서 `start <파일>`. 상태 폴더 사이에서는 복사하지 말고 옮긴다. 진행 중 알게 된 사실은 그 파일에 덧붙인다.

## 3. 끝났을 때

1. 수정을 검증하고 이슈 파일의 `## 검증 방법` 에 실행한 명령·절차, `## 검증 결과` 에 실제 결과를 적는다. 이슈 브랜치에 수정 내용을 먼저 커밋한다.
2. 그 수정 커밋의 해시로 `done <파일> "<커밋 해시>, <YYYY-MM-DD>"` 를 실행한다. 커밋 해시·유효한 날짜·비어 있지 않은 검증 방법과 결과가 필수다. `move <파일> done` 도 같은 검사를 받는다. `check` 를 통과한 뒤 `done` 이동과 완료 기록도 커밋한다. 완료 파일은 대상 브랜치에 계속 보존한다.
3. `git worktree list --porcelain` 으로 **대상 브랜치가 체크아웃된 worktree** 를 찾는다. 없으면 깨끗한 메인 worktree 에서 대상 브랜치로 전환하거나 대상 브랜치용 임시 worktree 를 만든다. 기존 변경을 덮어쓰지 않는다. 첫 번째 worktree 가 대상 브랜치라고 가정하지 않는다.
4. 대상 worktree 에서 `git merge --no-edit <이슈-브랜치>` 로 머지하고, `check` 와 수정에 필요한 검증을 다시 실행한다. 머지나 검증에 실패하면 해결 전까지 작업 worktree 와 브랜치를 보존한다.
5. `git merge-base --is-ancestor <이슈-브랜치> <대상 브랜치>` 가 성공해야 정리한다. 완료 기록을 포함한 이슈 브랜치의 마지막 커밋까지 대상에 들어갔다는 확인이다. squash 머지만으로 이 조건을 대신하지 않는다.
6. `git -C <작업 경로> status --short --ignored --untracked-files=all` 로 삭제될 파일을 빠짐없이 확인한다. 남길 작업 결과는 커밋·머지하고 4~5번을 다시 확인한다. 추적 파일의 미커밋 변경이 남아 있으면 정리하지 않는다. **이슈 전용 worktree 의 나머지 미추적·무시 파일(`.env`, 빌드 산출물, 의존성 포함)은 모두 삭제 대상**이다.
7. 작업 worktree 밖으로 나온 뒤 대상 worktree 에서 `git worktree remove --force -- <작업 경로>` 로 디렉터리와 내부 파일 전체를 삭제하고 `git branch -d -- <이슈-브랜치>` 로 머지된 작업 브랜치를 지운다. 에이전트 도구로 들어갔다면 먼저 그 도구로 나온다(Claude Code: `ExitWorktree` 의 `keep`). 메인 worktree 와 다른 작업과 함께 쓰는 worktree 는 삭제하지 않는다. `--force` 는 위 검증을 마친 전용 worktree 의 잔여 파일 정리에만 쓴다.
8. 작업 경로가 사라지고 `git worktree list --porcelain` 에서도 빠졌는지 확인한다. 머지용 임시 worktree 를 만들었다면 밖으로 나와 그것도 정리한다. 삭제 실패 시 경로와 원인을 보고한다.

## 4. 점검

`check` 가 보는 것: 파일 이름 `YYYY-MM-DD_요약.md` 와 실제 날짜, 코드 블록 밖의 `- 상태:` 줄이 정확히 하나인지, 그 값과 폴더 일치(옛 표기 대기·진행중·완료도 인정), 같은 파일이 두 폴더에 있는지, 완료 메모와 검증 방법·결과가 있는지.
코드 블록 안의 상태 줄·제목은 메타데이터로 세지 않는다. 검증 내용의 진위나 테스트 성공 여부를 스크립트가 판단하지는 않으므로, 에이전트가 실제로 실행하고 기록한다. 기존 완료 파일에 기록이 빠졌다면 확인 가능한 근거로 보완한다.
상태를 바꾼 뒤와 커밋 전에 한 번 돌린다.

## node 가 없을 때

같은 조건을 손으로 확인한다. 생성 전에 세 폴더의 중복을 확인하고, `git mv` 로 옮기고(추적되지 않는 파일은 `mv`), 코드 블록 밖의 유일한 `- 상태:` 줄을 갱신한다. 완료에는 커밋·날짜·검증 방법·결과가 필요하다. 원래 폴더에 사본이 남지 않았는지 확인하고, 위의 머지·정리 절차도 따른다.
