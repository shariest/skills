# skills

Claude Code·Codex에서 함께 쓰는 스킬과 AI 개발 환경 설치 스크립트입니다.

## 이 저장소의 스킬

### issue-tracker — 프로젝트 이슈 추적

작업 중 발견한 이슈를 그 저장소의 `issues/pending/`에 파일로 남기고, 고치기 시작하면 `issues/in-progress/`, 끝나면 `issues/done/`으로 옮깁니다. 상태는 폴더가 말하고, 파일의 `- 상태:` 줄이 폴더와 같아야 합니다.

수정은 이슈 전용 브랜치와 worktree에서 진행합니다. 수정과 완료 기록을 커밋하고 `develop`(사용자가 지정하면 해당 브랜치)에 머지한 뒤, 검증과 커밋 포함 여부를 확인하고 작업 worktree와 브랜치를 정리합니다. 전용 worktree의 미추적·무시 파일(`.env`, 빌드 산출물 등)도 모두 삭제합니다. 메인·공유 worktree는 삭제하지 않습니다.

생성할 때는 세 상태 폴더 전체에서 같은 파일 이름을 확인합니다. 상태 줄은 코드 블록 밖에 하나만 있어야 하며, 완료에는 `커밋 해시, YYYY-MM-DD` 메모와 비어 있지 않은 `## 검증 방법`, `## 검증 결과`가 필요합니다. `move ... done`과 `check`도 같은 완료 조건을 검사합니다. 기존 완료 파일에 기록이 빠졌다면 근거를 확인해 보완해야 합니다.

설치기가 함께 설치합니다. 따로 넣으려면 `npx skills add shariest/skills -g -y -s issue-tracker`.

| 할 일 | 명령 (`<스킬 폴더>`는 보통 `~/.agents/skills/issue-tracker`) |
|---|---|
| 이슈 만들기 | `node <스킬 폴더>/scripts/issue.mjs new "요약"` |
| 고치기 시작 | `node <스킬 폴더>/scripts/issue.mjs start issues/pending/파일.md` |
| 완료 | `node <스킬 폴더>/scripts/issue.mjs done issues/in-progress/파일.md "커밋 해시, 날짜"` |
| 점검 | `node <스킬 폴더>/scripts/issue.mjs check` (위반이면 종료 코드 1) |

스크립트는 파일 생성·이동·검사를 담당하고, 브랜치 생성·커밋·머지·worktree 정리는 에이전트가 스킬 지침대로 수행합니다. 회귀 테스트는 `node --test skills/issue-tracker/scripts/issue.test.mjs`로 실행합니다.

에이전트가 스킬을 알아서 쓰도록 설치기가 `~/.claude/CLAUDE.md`와 `~/.codex/AGENTS.md`에 마커로 감싼 짧은 규칙 블록을 넣습니다. 블록은 설치기만 고칩니다. 직접 고치면 다음 실행 때 되돌아갑니다. 같은 규칙을 전역 지침에 손으로 적어 두셨다면 중복이니 지우셔도 됩니다.

저장소에서 커밋 전에 강제하려면 `.githooks/pre-commit`에 `node "$HOME/.agents/skills/issue-tracker/scripts/issue.mjs" check`를 넣고 `git config core.hooksPath .githooks`를 켭니다.

## AI 개발 환경 세팅

설치된 AI CLI(`claude`, `codex`)와 OS를 감지해서 필요한 플러그인·스킬·도구만 다룹니다. 몇 번을 실행해도 결과가 같으니(멱등) 안심하고 다시 돌리셔도 됩니다. 없는 것은 설치하고 이미 있는 것은 최신으로 올립니다.
같은 설정 파일을 고치는 작업은 순서대로, 나머지는 병렬로 실행합니다. 레인 구성은 `install.sh` 머리말에 적어 두었습니다.

### 바로 실행 (clone 없이)

macOS / Linux

```bash
curl -fsSL https://raw.githubusercontent.com/shariest/skills/main/install.sh | bash

# 인자는 bash -s -- 뒤에 붙입니다
curl -fsSL https://raw.githubusercontent.com/shariest/skills/main/install.sh | bash -s -- --skip test
```

Windows (명령 프롬프트)

```bat
curl.exe -fsSL -o "%TEMP%\install.bat" https://raw.githubusercontent.com/shariest/skills/main/install.bat && "%TEMP%\install.bat"
```

Windows (PowerShell)

```powershell
curl.exe -fsSL -o "$env:TEMP\install.bat" https://raw.githubusercontent.com/shariest/skills/main/install.bat; & "$env:TEMP\install.bat"
```

- 주소는 `github.com/...`이 아니라 파일 원본을 내려주는 `raw.githubusercontent.com/<계정>/<저장소>/<브랜치>/<파일>`입니다.
- Windows에서는 임시 폴더에 받은 뒤 실행합니다. `cmd`는 표준 입력으로 받은 배치 파일의 `goto`와 `call`을 처리하지 못해서 파이프로 바로 실행할 수 없습니다.
- `curl.exe`는 Windows 10 1803 이상에 기본으로 들어 있습니다. PowerShell 5.1에서는 `curl`이 `Invoke-WebRequest`의 별칭이라 `.exe`까지 적어야 합니다.
- `curl | bash`로 실행해도 sudo 비밀번호와 ecc 대화형 설치는 터미널에서 직접 입력받습니다.

### clone 해서 실행

```bash
git clone https://github.com/shariest/skills.git && cd skills
./install.sh                           # 설치와 갱신 (주기적으로 다시 실행하면 됩니다)
./install.sh --dry-run                 # 실행할 명령만 확인 (선택)
./install.sh --skip test --skip codex  # 섹션 제외
```

Windows에서는 `install.bat`을 같은 인자로 실행합니다.

### 설치 원칙

| 대상 | 설치 방식 | 다시 실행할 때 |
|---|---|---|
| node (npm, npx 포함) | 없을 때만 설치할지 먼저 묻습니다. 설치하겠다고 하시면 nvm 최신 릴리스를 받고 node 최신 버전을 default로 설치합니다. 새로 설치한 node는 새 터미널부터 잡힙니다. 거절하시거나 물어볼 터미널이 없으면 node가 필요한 작업(스킬, 전역 CLI, issue-tracker 규칙 블록, ecc)만 건너뛰고 나머지는 계속 설치합니다. | node가 있으면 건드리지 않습니다 |
| 스킬 | 원본은 Claude의 `~/.claude/skills`에 둡니다. `~/.agents/skills`는 그 폴더로 가는 링크(Windows는 junction)입니다. 그래서 `npx skills add`가 쓰는 파일은 `~/.claude/skills`에 생기고 Codex는 링크를 따라 같은 폴더를 읽습니다. Claude에서 직접 만든 스킬도 Codex에 보입니다. | `npx skills add`가 최신 내용을 다시 받습니다 |
| 전역 규칙 블록 (issue-tracker) | `issue-tracker` 스킬의 `scripts/issue.mjs install-rule`이 `~/.claude/CLAUDE.md`, `~/.codex/AGENTS.md`에 `<!-- skills:issue-tracker:start -->` … `<!-- skills:issue-tracker:end -->`로 감싼 블록을 넣습니다. 마커 밖은 건드리지 않습니다. | 블록 내용이 바뀌었을 때만 마커 사이를 교체합니다. 같으면 건너뜁니다 |
| 전역 CLI (playwright-cli, omx, context-mode) | nvm의 node 버전별 폴더 대신 `~/.skills`에 한 번만 설치하고 `~/.local/bin`에 링크합니다. node 버전을 바꿔도 사라지지 않습니다. | `@latest`로 다시 설치해 최신으로 올립니다 |
| im-not-ai | `~/.local/share/im-not-ai`에 클론한 뒤 upstream `install.sh`가 에이전트마다 링크를 겁니다. | `git pull` 후 `install.sh`를 다시 실행합니다 |
| 플러그인 (omc, ponytail, i-have-adhd, ecc, ouroboros) | hooks와 MCP까지 담고 있어 에이전트마다 형식이 다릅니다. 각 에이전트의 플러그인 매니저로 설치합니다. | 마켓플레이스를 갱신한 뒤 Claude는 `plugin update`, Codex는 `plugin add`로 다시 설치합니다 |

### 섹션

| 섹션 | 조건 | 내용 |
|---|---|---|
| `claude` | `claude` 있음 | 플러그인 oh-my-claudecode, ponytail, i-have-adhd (마켓플레이스 4개) |
| `codex` | `codex` 있음 | 플러그인 i-have-adhd, ponytail, oh-my-codex |
| `common` | 둘 중 하나라도 있음 | 이 저장소의 스킬(issue-tracker)과 전역 규칙 블록, 스킬(docx, pdf, pptx, xlsx, unlazy, archify, hand-drawn-diagrams, orca), context-mode, ouroboros, im-not-ai, ecc(Claude 전용) |
| `test` | 항상 | 스킬(playwright-cli, hyperframes), playwright-cli 브라우저, LibreOffice와 한글 폰트 |

### OS별 차이

| 항목 | macOS | Linux | Windows |
|---|---|---|---|
| node가 없을 때 | nvm 최신 릴리스 설치기 | macOS와 같음 | nvm-windows 최신 릴리스를 GitHub에서 받아 조용히 설치합니다. winget 패키지는 아직 v1이라 쓰지 않습니다 |
| 전역 CLI 노출 | `~/.local/bin` 링크 | macOS와 같음 | `%USERPROFILE%\.skills`를 사용자 PATH에 등록 |
| LibreOffice, 폰트 | brew cask (Nanum, Noto CJK KR) | apt, Debian/Ubuntu 계열만 (sudo) | winget, LibreOffice만 |
| im-not-ai | 클론 + 링크 | macOS와 같음 | Claude 플러그인 마켓플레이스, Codex용은 건너뜀 |
| ouroboros | `install.sh` | `install.sh` | `install.ps1`, claude가 있을 때만 |

### 알아두실 점

- 전역 CLI를 쓰려면 `~/.local/bin`이 PATH에 있어야 합니다. 없으면 실행할 때 경고가 나옵니다.
- 전역 CLI는 그때 활성화된 node로 실행됩니다. context-mode에는 node 22.5 이상이 필요합니다.
- `ecc setup`은 설치 범위와 hook 수준을 묻는 대화형 설치기입니다. 그래서 처음 한 번만, 다른 설치가 모두 끝난 뒤 터미널에서 띄웁니다. 그다음부터는 플러그인 업데이트로 갱신합니다.
- LibreOffice와 폰트도 이미 있으면 최신으로 올립니다(brew upgrade, apt install, winget upgrade).
- 예전 방식(원본이 `~/.agents/skills`)으로 설치한 머신이라면 `install.sh`가 원본을 `~/.claude/skills`로 옮기고 링크로 바꿉니다. 같은 이름의 실제 폴더가 양쪽에 있으면 아무것도 지우지 않고 멈춥니다. `install.bat`은 자동으로 옮기지 않고 건너뜁니다.
- 에이전트 폴더에 같은 이름의 스킬이 실제 폴더로 있으면 `npx skills`가 그 폴더를 지우고 링크로 바꿉니다. 이미 쓰던 머신에서 돌리기 전에 직접 고친 스킬이 없는지 확인해 주세요.
- 새로 설치한 플러그인과 스킬은 Claude Code / Codex를 다시 시작해야 적용됩니다.
- issue-tracker 규칙 블록은 감지된 CLI의 전역 지침 파일에만 들어갑니다. Gemini CLI·Cursor는 아직 대상이 아닙니다.
