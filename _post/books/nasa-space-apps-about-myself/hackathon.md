---
layout: post
title: 해커톤에 대하여
book: nasa-space-apps-about-myself
chapter_id: hackathon
date: 2026-12-17 13:45:48 +0900
updated: 2026-12-17 13:45:48 +0900
public: true
---

감사하게도 11월 참가한 **NASA Space Apps Seoul**에서 상을 받았다.
**Tech Innovator Recognition**. 기술 혁신상. 상상하지도 못한 부문에서 받게 되어 얼떨떨했다.

이번 글은 **2부작으로 구성했다. 1부에서는 해커톤의 후기, 2부에서는 이후 계속 남아있는 여운에 대해 주로 다룰 것이다.**

[해당 링크](https://github.com/team-navis/Areographic)에서 프로젝트를 확인할 수 있다.

### 참여

나는 우주에 대한 동경이 있다.
고개를 들어 시꺼먼 밤하늘을 바라볼 때면, 저 너머엔 분명 무수히 많은, 그리고 말도 안 되게 빛나는 별들이 있겠지 싶다.

관측 가능한 우주는 반지름만 해도 **465억 광년**이다. 계속 팽창하고 있는 우주에서 우리의 존재란 얼마나 덧없는가? 그러면서도 그 아득한 우주에 만약 우리밖에 없다면, 서로를 좀 더 아껴야 하지 않을까 싶다.

<figure style="margin: 0 0 1em;">
  <img src="https://github.com/user-attachments/assets/6f565df0-9cf7-4726-b092-884ee614089f" alt="지름 약 930억 광년인 관측 가능한 우주의 모의 그림" width="768" height="768" loading="eager" style="width: 50%;">
  <figcaption style="font-size: 0.75em; line-height: 1.5;">출처: Andrew Z. Colvin, <a href="https://commons.wikimedia.org/wiki/File:Observable_Universe_with_Measurements_01.png">Observable Universe with Measurements 01</a>, <a href="https://creativecommons.org/licenses/by-sa/3.0/">CC BY-SA 3.0</a>.</figcaption>
</figure>

최근 나는 해커톤을 즐긴다. 짧은 시간 동안 몰입해 무언가를 만드는 게 좋다.

요즘은 AI를 쓰며 컨텍스트 스위칭이 잦다 보니, 일할 때 한 가지에 깊이 몰입하는 즐거움을 느낀 지 오래다. 해커톤에 가면 그 즐거움을 다시 느낀다. 매번 새로 배우는 것도 있고.

**그러던 중 우주를 주제로 한 해커톤 모집 공고를 봤다. 놓칠 수 없었다.**

원래 혼자 참가하려 했지만, 팀을 구성해야 한다고 하여 급하게 팀을 찾기 시작했다.
운이 좋게도 우주 분야를 아는 사람과 기획, 데이터 경험이 있는 팀에 합류하게 되었다. (어쩌다 보니 팀장이 되었지만..)

### 결정

[NASA Space Apps Challenge 2026 챌린지 목록](https://www.spaceappschallenge.org/2026/challenges/)

해커톤을 시작하기 2주 전부터 어떤 챌린지를 할지 고민했다. 각자 주제를 발표한 뒤 투표했다.

나는 개인적으로 관측 분야에 관심이 있어 Planet X and SPHEREx를 제안했다. 아쉽게도 내가 제안한 주제는 선택되지 않았다.
우리가 고른 건 화성 탐사에 쓸 지도를 만드는 **Interplanetary Survival Guide: Martian Map**이었다.

나도 화성 지도에 한 표를 줬다. 화성의 네이버 지도라는 컨셉으로 접근을 해서 그런지 꽤 재밌을 것 같았다.

챌린지는 정해졌지만 챌린지에 사용할 데이터는 전날 공개돼 우리는 해커톤을 시작하는 날에 맞춰 구체적인 아이데이션을 시작했다.

### 구현

처음에는 15분 동안 각자 조사하고, 5분 동안 이야기를 나눴다. 그러고 또 15분 동안 조사하고, 다시 모여서 이야기하는 걸 반복했다.

어느 정도 아이디어가 모이고 나서는 구현할 차례였다. 그때 한 분이 3D 시뮬레이터를 만들자고 제안했다. **나는 처음에 반대했다.**

그 많은 데이터를 가지고 화성 지형을 실사처럼 보여줄 수 있을지, 브라우저에서 제대로 돌아갈지 걱정됐다. 몇 차례 이야기를 나눈 끝에 기획자 한 분께서 일단 각자 만들어보고 결정하자고 했다.

한 시간쯤 지났을까. **결과물이 나왔는데, 생각보다 괜찮은 것이다.** 이대로 가도 괜찮겠다는 생각이 들었다.

#### 풀려는 문제

화성 탐사 로봇 **Perseverance Rover**는 Jezero 분화구를 탐사하다가 **Cheyava Falls**라는 암석을 발견했다. 어디서 무엇을 봤는지 기록하고 시료도 채취했다. 그 시료에는 오래전 생명 활동의 흔적일 수 있는 특징이 있었다.

우리는 언젠가 사람이 화성에 가서 로버가 남긴 기록을 바탕으로 그런 곳을 직접 다시 살펴본다고 가정했다. 지도를 펼쳐 목적지를 정했다고 바로 출발할 수는 없다. 가는 길이 너무 가파르진 않은지, 현장에서 암석을 살펴보고 시료를 채취한 뒤에도 기지로 돌아올 시간과 산소가 남는지 따져야 한다.

로버가 먼저 보고 온 곳에 어떻게 갈지, 도착하면 무엇을 확인할지, 시료를 챙겨 어떻게 돌아올지까지 계획할 수 있는 서비스를 만들고 싶었다. 그렇게 만든 서비스가 **Areographic**이다.


#### 관제사와 탐사대원

관제사는 여러 후보지를 비교하고, 오갈 경로와 현장에서 할 일을 정한다. 탐사대원은 계획대로 가고 있는지, 산소가 얼마나 남았는지, 중간에 문제가 생기진 않았는지 확인한다.

**그래서 화면을 두 개로 나눴다.** 관제사는 지도에서 계획을 짜서 보내고, 탐사대원은 HUD에서 그 계획을 확인한 뒤 밖으로 나간다. 두 화면에 보여주는 정보는 달라도 임무 ID와 계획 버전은 같아야 했다.

![Areographic에서 관제사와 탐사대원을 고르는 화면](https://github.com/user-attachments/assets/3aeb58ce-0b72-4212-a432-c49e9b6c02d1){: width="1600" height="1066" loading="lazy"}

#### 데이터 활용

Jezero 분화구에 도착했다고 해서 아무 데나 가볼 수는 없다. 한 번 밖에 나간다면 어디를 먼저 살펴보는 게 좋을까? 우리는 분화구 일대를 한 변 160m인 격자 약 3,000개로 나눠, 각 칸에 탐사 점수를 매기기로 했다.

- 물을 머금은 광물이나 점토 광물이 있는가
- 호수나 삼각주에 쌓인 퇴적층이 있는가
- 물이 흐른 흔적이 있는가
- 흔적을 보존할 수 있는 염류 광물이 있는가
- 로버가 가까이서 찍은 사진에서 확인할 만한 특징이 있는가

시연용 지도에서 따로 점수를 매길 수 있었던 건 두 가지였다.
광물은 CRISM의 분광 관측 자료를 보고, 퇴적층은 미국 지질조사국(USGS)의 지질도(SIM 3464)를 보고 점수를 줬다.
나머지 세 기준에는 0점을 주지 않았다. 자료가 없다는 것과 자료를 살펴봤는데 해당 특징이 없다는 건 다른 얘기니까.

예를 들어 삼각주 전면부는 광물 항목에서 4점 만점에 3점, 퇴적층 항목에서는 4점을 받았다.
두 항목에 각각 45.7%와 25.7%의 가중치를 곱해 더한 뒤, 두 가중치의 합인 71.4%로 나눴다. 이 값을 100점 만점으로 환산하니 약 84점이었다.
기본 설정에서 우리가 비교한 탐사 후보지 중 가장 높은 점수였다.

**84점은 생명의 흔적을 발견할 확률이 아니라, 우리가 정한 기준으로 먼저 살펴볼 만하다는 뜻이다.**
관제사가 어느 기준을 더 중요하게 볼지 순서를 바꾸면 지도 전체의 점수도 다시 계산된다.

![관측 자료에서 탐사 점수를 계산하는 과정](https://github.com/user-attachments/assets/8a594f9e-2a2a-44ab-b41d-7e106aa529da){: width="1024" height="455" loading="lazy"}


### 시연

제출 페이지에서는 관제사가 계획을 짜는 순간부터 탐사대원이 현장 기록을 보내는 순간까지, Cheyava Falls를 한 번 다녀오는 과정을 보여줬다. 로버가 찍은 사진은 실제 관측 자료를 썼고, 통신 상태와 시료 채취는 시뮬레이션했다.

먼저 관제사가 지도에서 Cheyava Falls까지 가는 길을 확인하고, 현장에서 할 일을 고른다.

![관제사가 현장에서 할 일을 정하는 화면](https://github.com/user-attachments/assets/1baffaf3-b9ce-4551-a6b6-02003e162cc8){: width="1024" height="853" loading="lazy"}

관제사가 계획을 보내면 대원은 헬멧 화면(HUD)에서 확인할 수 있다.
관제사가 보낸 시점과 헬멧에 도착한 시점, 대원이 확인한 시점은 따로 기록했다. 시뮬레이션에서 통신이 끊기면 관제사가 보냈어도 대원은 아직 계획을 못 받았을 수 있으니까.

![같은 계획이 뜬 헬멧 화면](https://github.com/user-attachments/assets/e84a2197-2b4f-402f-b7a0-dcd815295abe){: width="1024" height="609" loading="lazy"}

암석 앞에 도착하면 헬멧에 로버가 찍은 사진의 윤곽선이 뜬다.
딥러닝에서 이미지의 윤곽선을 추출하는 과정을 떠올렸다. 로버가 찍은 사진에서 윤곽선만 따서 헬멧에 띄우면, 대원이 눈앞의 지형과 직접 맞춰볼 수 있지 않을까 싶었다.

그다음에는 근접 사진을 보면서 암석의 층이나 알갱이, 반점 등을 비교한다. 항목마다 **‘일치’, ‘불일치’, ‘판단 불가’**를 고를 수 있다.

![헬멧에서 참고 사진과 암석을 비교하는 장면](https://github.com/user-attachments/assets/05014724-1698-46bf-a37c-ddefd1b95f2f){: width="500" height="604" loading="lazy"}

시료 채취까지 마치고 종료 보고를 보내면, 관제 화면에 대원의 답과 시료 채취 기록이 전송된다.

![현장 기록이 돌아온 관제 화면](https://github.com/user-attachments/assets/19a6ca5a-4a18-45e4-b9b9-7733302ada9a){: width="1024" height="853" loading="lazy"}

### 제출

이틀 동안 잠을 거의 못 자면서 구현을 거의 마쳤다. 제출 버튼까지 눌러서 이제 끝난 줄 알았는데, 뒤늦게 사진도 첨부할 수 있다는 걸 알았다.

그래서 다시 시연 화면을 골랐다. 관제사가 계획을 짜는 장면부터 탐사대원의 기록이 관제 화면으로 돌아오는 장면까지, 시연 순서대로 붙였다.

**이틀을 정말 꽉꽉 채워 썼다.**

### 현장

완주식 날에는 다른 일이 있어서 행사가 한참 진행 중일 때 도착했다. 들어가 보니 다들 한창 서로의 프로젝트 얘기를 하고 있었다.

나도 조금 뻘쭘하게 한 분씩 대화를 했다. 그러다 같이 진행한 동료가 와 있는 걸 보고 꽤 반가웠다.

해커톤 때 얘기를 하다가 CanSat 이야기도 들었다. 그날 일기에 ‘cansat은 언젠가 꼭 해보고 싶다.’고 적어뒀는데, 이 얘기는 2부에서 다시 하려고 한다.

다른 팀이 만든 것도 둘러봤다. 잘 만든 팀이 생각보다 많았다. 하나씩 보다 보니, **우리가 과연 상을 받을 수 있을까** 싶었다.

![NASA Space Apps Seoul 완주식 단체 사진](https://github.com/user-attachments/assets/c46aff39-32ef-445f-b880-d03217114d53){: width="2294" height="1720" loading="lazy"}

### 수상

상을 받는다면 데이터 활용 부문이 아닐까 생각했다. 그런데 Tech Innovator Recognition을 발표하는 순서에 team navis가 불렸다.

**이게 무슨! 듣자마자 소리를 질렀다.** 동료와 나는 이게 무슨 일이냐며 바로 단톡방에 소식을 보냈다. 팀원들도 믿기지 않는다는 반응이었다.

![Areographic Tech Innovator Recognition 수상 사진](https://github.com/user-attachments/assets/2413f8e3-5afe-4332-ab47-6ae590c6ccde){: width="720" height="1280" loading="lazy" style="width: 66.67%;"}

상장을 받고도 한동안 실감이 나지 않았다. 글로벌 진출을 못 한 건 아쉬웠지만, 그날은 동료와 상 받은 기쁨을 실컷 나눴다.

처음엔 혼자 나가려고 했는데, 결국 팀으로 상을 받았다. 이틀 동안 같이 고민하고 끝까지 만들어준 동료들에게 고맙다.

### 영감

이번 해커톤에서 인상깊게 봤던 프로젝트다.

- HEIMDALLR - [HEIMDALLR – Sky Explorer Community for SPHEREx](https://nasaspaceappskr.org/2026/ko/hall-of-fame/#:~:text=Sky%20Explorer%20Community%20for%20SPHEREx)
- 🐱 - [Blue Vinyl](https://nasaspaceappskr.org/2026/ko/hall-of-fame/#:~:text=Blue%20Vinyl)
- JM & Students - [The Way to the Moon](https://jmstudents.netlify.app/)
- SNHS Alpha - [Planet X · SPHEREx Observation Lab](https://nasaspaceappskr.org/2026/ko/hall-of-fame/recognitions/#:~:text=SPHEREx%20Observation%20Lab)

### 끝

해커톤 얘기는 여기까지다. 2부에서는 이번 해커톤을 진행하며 남는 개인적인 여운에 대해서 작성한다.
