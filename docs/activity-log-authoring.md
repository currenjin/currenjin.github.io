# Activity log authoring

`_data/activity_log.yml`에 완료한 활동과 공개를 승인한 예정 활동을 한두 문장으로 남긴다. 상세 페이지는 필요하지 않다. 날짜, 결과, 프로젝트 링크는 사용자가 확인한 내용만 쓰고 감상이나 사진을 추측해서 추가하지 않는다.

```yaml
- id: completed-project
  date: "2026-10-18"
  public: false
  title: 행사명 - 프로젝트 이름
  # summary: 제목만으로 부족한 확인된 설명이 있을 때만 추가
  # result: 확인된 결과가 있을 때만 비어 있지 않은 문자열로 추가
  # project_url: 실제로 확인한 HTTPS 프로젝트 URL이 있을 때만 추가
```

- `id`는 소문자 영문, 숫자, 하이픈으로 만든 고유 식별자다. 검색 결과가 `/log/#<id>`로 연결되므로 공개 후 바꾸지 않는다.
- `date`는 출처가 확인해 주는 정밀도 그대로 따옴표로 감싼 `YYYY`, `YYYY-MM`, `YYYY-MM-DD`를 사용한다. 연도만 알면 연도만, 월까지 알면 월까지만 기록하며 임의의 1월이나 1일을 추가하지 않는다. 시각이나 느슨한 날짜 형식, 0년, 잘못된 월·달력 날짜는 받지 않는다.
- 공개 뷰가 `date_precision`(`year`, `month`, `day`)과 `date_label`을 계산한다. 표시는 각각 `2018`, `24-01`, `26-10-18`처럼 원래 정밀도를 유지한다. 연도만 있는 날짜는 `<span>`, 월·일 날짜는 해당 정밀도의 유효한 `datetime`을 가진 `<time>`으로 출력한다. 검색의 `updated`와 행의 `data-date`도 원래 날짜 문자열 그대로다.
- 정렬은 ISO 날짜 문자열 역순이다. 미래 활동도 같은 정렬을 따른다. 연도만 아는 기록은 같은 연도의 더 정확한 기록 뒤에, 월까지만 아는 기록은 같은 월의 일자 기록 뒤에 묶는다. 이는 불명확한 시기를 위한 정렬 규칙이며 실제 연도 내·월 내 선후관계를 뜻하지 않는다. 달력 유효성 검사에만 내부 기간 시작점을 사용하고 그 시작점을 실제 날짜로 공개하지 않는다.
- `title`은 필수인 비어 있지 않은 일반 텍스트다. 프로젝트가 있는 활동은 `행사명 - 프로젝트 이름` 순서로 한 줄에 적고 좁은 화면에서는 자연스럽게 줄바꿈한다. 프로젝트가 없는 활동도 완전한 제목 하나로 기록할 수 있다.
- `summary`는 선택 사항이다. 제목에 없는 설명이 필요할 때만 문자열로 적는다. 없거나 비어 있거나 유효하지 않으면 요약 줄을 만들지 않는다. 제목·요약·결과는 HTML이나 Markdown으로 해석하지 않고 escape해서 표시한다.
- 새 초안은 `public: false`로 둔다. 공개 승인을 받은 기록만 YAML 불리언 `public: true`로 바꾼다. 문자열 `"true"`는 공개하지 않는다.
- `draft: true`, `published: false`, 유효하지 않은 날짜·월·연도는 공개를 막는다. 미래 날짜는 공개를 막지 않으며 Home, `/log/`, 검색에 동일하게 표시한다. 이 예외는 Log에만 적용하고 Post·Wiki의 출판 기준은 바꾸지 않는다.
- 예정 활동은 `result: Upcoming`으로 완료한 활동과 구분한다. 여러 날 행사라면 `date`에는 시작일을 쓰며 설명은 필수가 아니다. 날짜가 지나도 `Participant`나 수상 결과로 자동 전환하지 않으며 실제 참여·결과가 확인된 뒤 수정한다.
- `project_url`은 선택 사항이다. 사용자 정보가 없는 HTTPS URL이 있으면 날짜, 제목, 결과, 요약을 포함한 행을 클릭해 이동한다. 링크가 없으면 일반 텍스트로 남는다. 이미지를 임의로 추가하지 않는다.
- 행사명과 프로젝트명을 따로 연결하는 행은 `event_url`, `project_name`, `project_url`을 적는다. 두 URL은 사용자 정보가 없는 HTTPS여야 하고 `title`은 `행사명 - 프로젝트 이름`으로 끝부분의 프로젝트명이 `project_name`과 일치해야 한다. 조건에 맞는 행은 제목 안에 두 링크를 표시하고 기존 행 전체 링크를 사용하지 않는다.
- `result`는 선택 사항인 비어 있지 않은 일반 텍스트 문자열이다. 없거나 유효하지 않으면 결과 영역을 만들지 않는다. HTML은 escape해서 표시한다.
- 확인된 등수와 참가 표기는 `1st Place`, `Top 6 Finalist`, `Participant`로 기록한다. 확인된 기능경기대회 수상은 `Encouragement Award`, `Gold Medal`, `Silver Medal`로 표시한다. `title`에 행사명과 프로젝트를 함께 적으며 `summary`에 행사명·프로젝트·결과를 중복하지 않는다.
- Home과 `/log/`에서 결과는 완전한 제목 옆에 표시한다. `Upcoming`, `Participant`, `Certification`은 일반 굵기로 두고, 회사 포지션과 확인된 수상·결선 결과는 중간 굵기로 표시한다. `Participant`의 흐린 색은 유지하고 배지·테두리·아이콘은 추가하지 않는다.
- 강조할 수상·결선 결과는 `1st Place`, `Top 6 Finalist`, `Tech Innovator Recognition`, `Encouragement Award`, `Gold Medal`, `Silver Medal`이며 회사 포지션은 `Software Engineer`, `CEO & Co-Founder`, `Tech Lead, Freelancer`, `Network Engineer`다. 새 성과·포지션 표기는 확인 후 강조 목록에 명시하며 알 수 없는 결과를 자동으로 굵게 표시하지 않는다.
- `_plugins/activity_log.rb`가 공개 항목만 골라 최신순 `site.activity_log`를 만든다. Home, `/log/`, 검색은 이 뷰만 사용한다. `site.data.activity_log`를 직접 출력하지 않는다. 새 출력 필드는 플러그인의 허용 목록에도 명시한다.
- 회사는 시작 시점과 회사 이름을 한 행으로 남기고, 수상 결과와 같은 `result` 위치에 이력서에서 확인한 대표 포지션명을 표시한다. 내부 직책 변경·성과·종료 시점을 별도 이력으로 늘리지 않는다. 자격은 확인된 취득 월과 원문 명칭만 기록하고 현재 유효·갱신 상태를 주장하지 않는다. 이력서 원문·연락처·급여·지원 내용·로컬 출처 경로는 데이터나 공개 출력에 복사하지 않는다.
- 자격증은 `Certification`을 표시하되 링크를 넣지 않는다. 회사는 실제로 열리고 해당 회사임을 확인한 공식 홈페이지만 연결하고, 확인되지 않은 회사는 링크 없이 둔다. 이력서를 대체 링크로 일괄 연결하거나 Google Docs 공개 권한을 변경하지 않는다.
- 기존 date/type/title 행과 요약 스타일을 재사용한다. 별도 카드, 배지, 통계, 그래프 노드는 만들지 않는다.

## 검증

```sh
ruby tests/activity_log_test.rb
npm test
bundle exec ruby tests/activity_log_fixture_test.rb
bundle exec jekyll build
python3 tests/verify_archive.py _site
python3 tests/verify_seo.py _site
```

일반 Jekyll 빌드를 사용한다. `--safe` 빌드는 출판 필터를 실행하지 않으므로 지원하지 않는다. 빌드 후 Home의 all/log 필터, 전체 개수, 최신순 정렬, 검색 결과의 앵커, `/log/`의 현재 탐색 표시를 확인한다. 작은 모바일 폭에서도 헤더와 필터가 넘치지 않는지 확인한다. 이 문서는 기존 `docs` 제외 규칙으로 공개 출력에 복사되지 않는다.
