---
layout : wiki
title  : PostgreSQL 논리 복제
date   : 2026-11-26 17:25:00 +0900
updated: 2026-11-26 17:25:00 +0900
tags   : [database, engineering]
parent : [[index]]
summary: PostgreSQL 17의 논리 복제가 WAL의 변경을 다른 서버의 테이블에 반영하는 과정과 보장 범위, slot 운영과 진단을 재고 테이블 예제로 설명한다.
public : true
toc    : true
latex  : false
ai:
  level: generated
  reviewed: false
---
* TOC
{:toc}

PostgreSQL 논리 복제(logical replication)는 한 서버의 테이블에서 commit된 행 변경을 다른 서버의 같은 이름 테이블에 다시 적용한다. 서버 전체를 복사하지 않고 필요한 테이블만 골라 보낼 수 있고, 메이저 버전이 다른 서버 사이에서도 동작하도록 설계됐다. 다만 DDL과 sequence는 복제되지 않으며, 수신 측이 멈추면 송신 측에 WAL이 쌓인다.

이 문서는 SQL과 트랜잭션에 익숙하지만 복제는 처음인 백엔드 개발자를 독자로 한다. 설명에는 가상의 재고 테이블 `public.inventory (sku text PRIMARY KEY, qty integer)` 하나를 계속 사용한다. 기준은 PostgreSQL 17 공식 문서이고, 8장의 실습은 `postgres:17.6-alpine` 이미지를 대상으로 작성했다. 그 밖의 릴리스에서의 동작은 다루지 않는다.

## 1장. 복제 방식과 논리 복제의 위치
{:#ch1-replication-kinds}

### 세 가지 방식
{:#ch1-three-ways}

재고 서비스의 데이터베이스에서 `A` 상품의 수량이 10에서 12로 바뀌었다고 하자. 이 변경을 다른 시스템에 전달하는 방법은 무엇을 옮기는지에 따라 셋으로 나뉜다.

| 방식 | 옮기는 대상 | 수신 측의 모습 | 고를 수 있는 범위 |
| --- | --- | --- | --- |
| 물리 복제 | 디스크 블록 주소와 바이트 단위 변경 | 송신 서버와 같은 내용의 standby | 서버 전체 |
| 논리 복제 | "`sku='A'` 행의 `qty`가 12가 됐다"는 행 단위 변경 | 독립적으로 쓰기도 가능한 일반 PostgreSQL | 테이블, 행, 컬럼 |
| 애플리케이션 CDC | 애플리케이션이 직접 만든 이벤트 | 이벤트를 해석하는 임의의 시스템 | 코드가 발행하는 범위 |

물리 복제는 블록 주소를 그대로 따르므로 standby가 같은 메이저 버전과 같은 물리 구조를 가져야 한다. 논리 복제는 변경을 행 식별자(보통 primary key) 기준으로 표현하므로 수신 측이 다른 메이저 버전이거나 다른 인덱스와 추가 테이블을 가질 수 있다.<sup><a href="#source-1.1">[1.1]</a></sup>

애플리케이션 CDC는 코드가 변경 이벤트를 별도로 기록하거나 발행하는 방식이다. 데이터베이스에 직접 접속해 실행한 `UPDATE`처럼 그 코드를 거치지 않은 변경은 전달되지 않는다. 물리 복제와 논리 복제는 둘 다 데이터베이스가 남긴 WAL을 원본으로 사용하므로 어떤 경로로 실행된 변경이든 대상에 포함된다.

### Kafka Connect 기반 CDC와의 구분
{:#ch1-kafka-distinction}

PostgreSQL이 WAL을 행 단위 변경으로 해석하는 기능을 logical decoding이라 한다. 내장 논리 복제와 외부 CDC 도구는 모두 이 기능 위에서 동작하지만 변경의 도착지가 다르다.<sup><a href="#source-1.2">[1.2]</a></sup>

- 내장 논리 복제: PostgreSQL 서버끼리 직접 연결한다. 수신 서버의 worker가 `public.inventory`의 변경을 자기 서버의 `public.inventory`에 SQL 변경과 같은 효과로 적용한다.
- Kafka Connect 기반 CDC: connector 프로세스가 logical decoding의 출력을 읽어 Kafka topic의 이벤트로 만든다. 그 이벤트를 어느 저장소에 어떤 형태로 반영할지는 consumer가 정한다.

이 문서는 첫 번째 경로만 다룬다. 이벤트 로그로 내보내는 경로와 consumer 쪽의 중복 처리는 [Kafka 문서의 CDC 절](/wiki/kafka/#cdc)에서 설명한다.

## 2장. WAL과 LSN
{:#ch2-wal-lsn}

### 변경이 WAL에 먼저 기록되는 이유
{:#ch2-wal}

PostgreSQL은 테이블 파일을 고치기 전에 그 변경을 설명하는 레코드를 WAL(Write-Ahead Log)에 먼저 기록한다. commit 시점에는 WAL만 디스크에 flush하면 되고, 서버가 죽더라도 WAL을 다시 실행해 데이터 파일을 복구할 수 있다.<sup><a href="#source-2.1">[2.1]</a></sup>

WAL은 commit된 모든 변경이 순서대로 들어 있는 유일한 기록이다. 그래서 복제도 테이블을 주기적으로 비교하지 않고 WAL을 읽는다. 논리 복제를 쓰려면 송신 서버의 `wal_level`을 `logical`로 설정해야 한다.<sup><a href="#source-3.4">[3.4]</a></sup>

### LSN은 시간이 아닌 바이트 주소
{:#ch2-lsn}

LSN(Log Sequence Number)은 WAL 안의 바이트 위치다. 새 레코드가 기록될 때마다 단조 증가하며, `0/1A2B3C8`처럼 16진수 두 개를 `/`로 이어 표시한다.<sup><a href="#source-2.2">[2.2]</a></sup><sup><a href="#source-2.3">[2.3]</a></sup>

두 LSN의 차이는 그 사이에 기록된 WAL의 바이트 수다. 한 시간 동안 변경이 거의 없었다면 LSN은 조금만 움직이고, 대량 적재 중에는 몇 초 만에 수 GB만큼 전진한다. 따라서 "LSN 차이가 16MB"라는 관측에서 "몇 초 뒤처졌다"를 계산할 수 없다.

LSN은 서버마다 따로 매겨진다. 수신 서버도 자신의 WAL과 LSN을 가지며 이 값은 송신 서버의 LSN과 무관하다. 6장과 7장에서 여러 위치 값을 비교할 때는 각 값이 어느 서버의 WAL을 가리키는지 먼저 확인한다.

## 3장. 구성 요소와 정상 흐름
{:#ch3-components}

### 누가 무엇을 맡는가
{:#ch3-roles}

변경을 내보내는 서버를 publisher, 받아서 적용하는 서버를 subscriber라고 부른다. 재고 예제에서는 publisher에 `inv_pub`, subscriber에 `inv_sub`를 만든다.

| 이름 | 위치 | 종류 | 역할 |
| --- | --- | --- | --- |
| publication `inv_pub` | publisher | 카탈로그 객체 | 어떤 테이블의 어떤 DML을 내보낼지 정한 목록 |
| replication slot `inv_sub` | publisher | 서버 상태 | 소비자가 어디까지 받았는지와 지우면 안 되는 WAL의 시작 위치 |
| walsender | publisher | 프로세스 | 복제 연결마다 하나씩 실행되어 WAL을 디코딩하고 전송 |
| `pgoutput` | publisher | output plugin | 디코딩된 변경을 논리 복제 프로토콜로 변환하고 publication으로 필터링 |
| subscription `inv_sub` | subscriber | 카탈로그 객체 | 접속 정보와 구독할 publication 목록 |
| apply worker | subscriber | 프로세스 | 받은 변경을 로컬 테이블에 매핑해 적용 |

publication은 테이블 접근 방식에 영향을 주지 않는 선언이다. 한 publication을 여러 subscriber가 구독할 수 있고, 한 테이블을 여러 publication에 넣을 수도 있다.<sup><a href="#source-3.1">[3.1]</a></sup>

subscription을 만들면 subscriber가 publisher에 접속해 기본적으로 subscription과 같은 이름의 slot을 만든다. 연결 방향은 subscriber에서 publisher 쪽이므로 접속 역할과 인증 설정은 publisher에 필요하다. 그 역할은 `REPLICATION`과 `LOGIN` 속성을 가져야 하고, 초기 복사를 위해 대상 테이블의 `SELECT` 권한도 있어야 한다.<sup><a href="#source-3.2">[3.2]</a></sup><sup><a href="#source-3.5">[3.5]</a></sup>

테이블은 schema를 포함한 전체 이름으로 대응되고 컬럼도 이름으로 대응된다. subscriber에 다른 이름의 테이블로 복제할 수는 없다. 컬럼 순서는 달라도 되며 subscriber 테이블에 추가 컬럼이 있으면 그 컬럼은 기본값으로 채워진다.<sup><a href="#source-3.2">[3.2]</a></sup>

### 정상 경로 추적
{:#ch3-normal-trace}

초기 데이터가 이미 맞춰진 상태에서 publisher가 `UPDATE public.inventory SET qty = 12 WHERE sku = 'A'`를 commit하는 경우를 따라간다. 아래 흐름에서 한 줄은 한 단계다.

```text
단계  위치                  동작                                             subscriber의 A
1     publisher backend     UPDATE 실행, 변경 레코드를 WAL에 기록            10
2     publisher backend     COMMIT, commit 레코드를 WAL에 flush              10
3     walsender             slot 위치부터 WAL을 읽어 트랜잭션 단위로 조립    10
4     pgoutput              inv_pub 대상인지 확인, 프로토콜 메시지로 변환    10
5     apply worker          BEGIN, sku='A' 행을 찾아 qty=12 적용, COMMIT     12
6     apply worker          수신·쓰기·flush 위치를 publisher에 보고                   12
7     publisher slot        confirmed_flush_lsn 전진                         12
```

2단계의 commit은 5단계를 기다리지 않는다. publisher의 클라이언트가 commit 응답을 받은 시점에 subscriber의 `A`는 아직 10일 수 있다. 이 간격에서 생기는 결과는 5장에서 다룬다. 여기서는 publisher의 일반적인 로컬 commit과 비동기 복제를 전제로 한다.

7단계는 단순히 subscriber의 쿼리에서 새 값이 보였다고 일어나지 않는다. publisher는 subscriber의 로컬 WAL이 디스크에 flush된 범위에 대응하는 원격 위치까지 확인한다. subscription의 `synchronous_commit` 기본값은 `off`이므로 subscriber에서 행이 먼저 보일 수 있고, flush 전에 유실된 변경은 필요한 WAL이 남아 있으면 다시 받을 수 있다.<sup><a href="#source-3.6">[3.6]</a></sup>

3단계에서 walsender는 변경을 commit 순서로 내보낸다. 이 문서는 commit된 트랜잭션 전체가 한 번에 전달되는 기본 경로만 다루고, 진행 중인 대형 트랜잭션을 미리 보내는 `streaming` 옵션은 범위에서 제외한다. rollback된 트랜잭션은 이 경로에서 subscriber에 적용되지 않는다.<sup><a href="#source-3.3">[3.3]</a></sup>

5단계의 apply worker는 SQL 문장을 재실행하지 않는다. "`sku='A'`인 행의 새 값은 `('A', 12)`"라는 행 단위 변경을 받는다. `WHERE qty < 5`로 100행을 고친 문장은 100개의 행 변경으로 전달된다. 이때 subscriber가 대상 행을 찾는 기준이 4장의 replica identity다.

## 4장. 행 식별과 초기 동기화
{:#ch4-identity-sync}

### replica identity
{:#ch4-replica-identity}

`INSERT`는 새 행 전체를 보내면 끝난다. `UPDATE`와 `DELETE`는 subscriber에서 어느 행을 고치거나 지울지 알려 줄 값이 필요하다. 이 값을 정하는 테이블 속성이 replica identity이며 기본값은 primary key다.<sup><a href="#source-3.1">[3.1]</a></sup>

`inventory`는 `sku`가 primary key이므로 `DELETE ... WHERE sku = 'B'`의 WAL 레코드에 `sku='B'`가 남는다. subscriber는 자신의 primary key 인덱스로 그 행을 찾는다. 설정에 따라 결과는 다음과 같이 달라진다.

| 설정 | WAL에 남는 이전 행 정보 | 결과 |
| --- | --- | --- |
| `DEFAULT` + primary key 있음 | key 컬럼 | 일반적인 경우 |
| `USING INDEX` | 지정한 unique index의 컬럼 | primary key가 없을 때의 대안. 인덱스에 추가 요건이 있음 |
| `FULL` | 모든 컬럼 | 행 전체가 key 역할 |
| identity 없음 | 없음 | `UPDATE`/`DELETE`를 발행하는 publication에 속하면 publisher에서 해당 문장이 오류 |

마지막 행의 오류는 subscriber가 아닌 publisher의 애플리케이션에서 발생한다. primary key와 별도 replica identity가 없는 테이블에서 해당 publication이 `UPDATE`와 `DELETE`를 발행한다면, 두 연산은 publisher에서 실패한다. replica identity가 없다는 이유로 `INSERT`가 거부되지는 않는다.<sup><a href="#source-3.1">[3.1]</a></sup>

`FULL`은 적절한 key가 없을 때의 차선책이다. publisher는 변경마다 이전 행의 모든 컬럼을 WAL에 기록한다.<sup><a href="#source-4.1">[4.1]</a></sup> subscriber는 조건에 맞는 인덱스가 있으면 그것으로 행을 찾고, 없으면 탐색이 매우 비효율적일 수 있다. `point`처럼 B-tree나 Hash 기본 연산자 클래스가 없는 타입의 컬럼이 있으면 `UPDATE`와 `DELETE`를 적용할 수 없다.<sup><a href="#source-4.2">[4.2]</a></sup>

publisher의 replica identity가 `FULL`이 아니면 subscriber 테이블에도 같거나 더 적은 컬럼으로 이루어진 replica identity가 있어야 한다. 실습에서 두 서버에 같은 primary key를 정의하는 이유다.

### 초기 스냅샷과 table sync
{:#ch4-initial-sync}

subscription을 만들 때 publisher에는 이미 `A=10`, `B=20`이 있다. 변경 스트림만 받아서는 이 두 행이 subscriber에 생기지 않으므로 기존 데이터를 먼저 복사한다. 이 작업은 apply worker와 별개인 table sync worker가 테이블마다 수행한다.<sup><a href="#source-3.3">[3.3]</a></sup>

1. table sync worker가 publisher에 테이블 동기화 전용 slot을 만든다. 동기화가 정상 종료되면 삭제되지만 세션이 끊기면 자동 삭제되는 `temporary` slot은 아니다.<sup><a href="#source-3.2">[3.2]</a></sup> slot이 만들어진 시점의 스냅샷은 "이 시점 이후의 변경은 모두 스트림에 포함된다"는 경계가 된다.<sup><a href="#source-1.2">[1.2]</a></sup>
2. 그 스냅샷으로 테이블을 `COPY`와 같은 방식으로 복사한다. 복사가 끝나면 행이 subscriber의 다른 세션에 보인다.
3. 복사하는 동안 publisher에서 commit된 변경을 자신의 slot에서 받아 publisher의 commit 순서대로 적용한다.
4. apply worker의 진행 위치와 맞춰지면 테이블의 제어를 apply worker에 넘기고 동기화용 slot을 삭제한다.

복사 도중에 publisher에서 `A`를 11로 바꾼 경우를 보자. 1단계의 스냅샷은 `A=10`을 담고 있고 변경은 스냅샷 이후의 스트림에 들어 있다. 3단계에서 `A=11`이 적용되므로 변경은 빠지지도 두 번 적용되지도 않는다.

테이블별 진행 상태는 subscriber의 `pg_subscription_rel.srsubstate`에 기록된다.<sup><a href="#source-4.3">[4.3]</a></sup>

| 값 | 의미 |
| --- | --- |
| `i` | 초기화 |
| `d` | 데이터 복사 중 |
| `f` | 테이블 복사 완료 |
| `s` | 동기화됨 |
| `r` | 준비 완료. 이후 변경은 apply worker가 적용 |

### 초기 동기화의 일관성 범위
{:#ch4-sync-scope}

스냅샷은 테이블마다 따로 잡힌다. subscription에 `inventory`와 `orders`(가상의 두 번째 테이블)가 있다면 두 테이블은 서로 다른 시점의 내용으로 복사된 뒤 각자 따라잡는다. 모든 테이블이 `r`이 되기 전에는 두 테이블에 걸친 한 트랜잭션의 결과가 한쪽에만 보일 수 있다.

모든 테이블이 `r`이 되면 apply worker 하나가 subscription 전체의 변경을 publisher의 commit 순서로 적용한다. 이 보장의 범위는 subscription 하나다. `inventory`와 `orders`를 서로 다른 subscription으로 받으면 slot과 apply worker가 각각 따로 진행한다. 두 테이블을 함께 바꾼 publisher의 트랜잭션은 subscriber에서 서로 다른 시점의 두 트랜잭션으로 반영된다.<sup><a href="#source-1.1">[1.1]</a></sup>

publication의 `publish` 옵션으로 `INSERT`만 발행하도록 제한해도 초기 복사는 테이블의 기존 행을 모두 복사한다. 이 옵션은 이후 DML에만 적용된다.<sup><a href="#source-3.3">[3.3]</a></sup>

## 5장. 보장과 한계
{:#ch5-guarantees}

### 비동기 전달과 순서
{:#ch5-async-order}

기본 설정에서 publisher의 commit은 subscriber의 적용을 기다리지 않는다. publisher에서 `A`를 12로 바꾼 직후 subscriber를 조회하면 10이 나올 수 있다. subscriber를 읽는 애플리케이션은 조금 전의 상태를 볼 수 있다는 전제로 작성해야 한다.

subscription을 동기 복제의 standby로 지정하면 commit이 그 응답을 기다리게 된다. 이때 standby 이름의 기본값은 subscription 이름이다.<sup><a href="#source-3.2">[3.2]</a></sup> 그 대가로 subscriber가 멈추면 publisher의 commit도 대기한다.

지연이 있어도 순서와 트랜잭션 경계는 유지된다. 8장 실습의 한 트랜잭션은 `A`를 12로 고치고 `B`를 삭제한다. subscriber에서는 `A=10, B=20` 다음에 `A=12`만 남은 상태가 보이고, `A=12, B=20` 같은 중간 상태는 보이지 않는다. 이 보장도 subscription 하나의 범위에서 성립한다.<sup><a href="#source-3.3">[3.3]</a></sup>

### 복제되지 않는 대상
{:#ch5-not-replicated}

논리 복제는 테이블의 행 변경만 전달한다. 다음 항목은 따로 관리해야 한다.<sup><a href="#source-4.2">[4.2]</a></sup>

- DDL: 스키마 정의와 변경은 복제되지 않는다. publisher의 `inventory`에 `location` 컬럼을 추가하고 값을 쓰기 시작하면 subscriber는 맞지 않는 데이터를 받게 된다. 이후 subscriber의 스키마를 고칠 때까지 복제는 오류 상태다. 컬럼 추가 같은 변경은 subscriber에 먼저 적용하면 이 오류를 피할 수 있는 경우가 많다.
- sequence: sequence가 채운 컬럼 값은 행의 일부로 복제되지만 sequence 객체의 현재 값은 복제되지 않는다. subscriber를 읽기 전용으로 쓰면 문제가 없고, subscriber로 쓰기를 전환할 계획이라면 전환 전에 sequence 값을 올려야 한다.
- large object: 복제되지 않으며 우회 방법은 일반 테이블에 저장하는 방식뿐이다.
- view, materialized view, foreign table: 복제 대상이 될 수 없다.

`TRUNCATE`는 복제된다. 다만 subscriber에서 대상 테이블이 같은 subscription에 속하지 않은 테이블과 foreign key로 연결돼 있으면 적용이 실패한다.

### trigger
{:#ch5-triggers}

apply worker는 항상 `session_replication_role`이 `replica`인 상태로 실행된다. 그래서 subscriber 테이블에 만든 일반 trigger와 rule은 복제로 들어온 변경에는 실행되지 않는다. 실행하려면 `ALTER TABLE ... ENABLE REPLICA TRIGGER` 또는 `ENABLE ALWAYS TRIGGER`로 replica 모드에서 실행하도록 설정한다.<sup><a href="#source-3.3">[3.3]</a></sup>

켠 경우에도 apply는 row trigger만 실행하고 statement trigger는 실행하지 않는다. 초기 table sync는 `COPY`처럼 구현되어 `INSERT`의 row trigger와 statement trigger가 모두 대상이 된다. 초기 복사와 이후 변경에서 trigger 동작이 다르다는 점을 감사 로그나 파생 테이블 설계에 반영해야 한다.

### 쓰기 가능한 subscriber와 conflict
{:#ch5-conflicts}

subscriber는 일반 PostgreSQL 서버라서 복제 대상 테이블에도 로컬 쓰기가 가능하다. 애플리케이션이 subscriber를 읽기 전용으로만 쓰면 단일 subscription에서 conflict는 생기지 않는다.<sup><a href="#source-1.1">[1.1]</a></sup> 로컬 쓰기가 섞이면 세 가지 결과가 나온다.<sup><a href="#source-5.1">[5.1]</a></sup>

| subscriber의 로컬 상태 | 들어온 변경 | 결과 |
| --- | --- | --- |
| 누군가 `C=99`를 직접 삽입 | `INSERT C=7` | primary key 위반. 복제가 멈추고 오류가 서버 로그에 남음 |
| 누군가 `A`를 99로 수정 | `UPDATE A=15` | 오류 없이 15로 덮어씀 |
| 누군가 `A`를 삭제 | `UPDATE A=15` | 대상 행이 없어 오류 없이 건너뜀 |

첫 번째 경우에만 복제가 멈춘다. apply worker는 오류로 종료된 뒤 다시 시작해 같은 트랜잭션을 재시도하고, 원인이 남아 있는 동안 같은 오류가 반복된다. 그동안 뒤따르는 모든 변경이 대기하며 publisher에는 WAL이 쌓인다.

세 번째 경우는 조용히 지나간다. subscriber에 `A`가 없는 상태가 유지되지만 어떤 오류도 발생하지 않는다. 복제가 동작 중이라는 사실만으로 두 서버의 데이터가 같다고 판단할 수 없으며, 로컬 쓰기를 허용하려면 이 차이를 찾을 별도의 비교 절차가 필요하다.

## 6장. 진행 위치와 replication slot
{:#ch6-slots}

### slot의 두 위치
{:#ch6-slot-positions}

replication slot은 publisher에 저장되는 소비자별 진행 기록이다. 연결이 끊겨도 남아 있고 서버 crash 뒤에도 유지된다. slot은 소비자의 상태를 모른 채 필요한 자원이 지워지지 않게만 막는다.<sup><a href="#source-1.2">[1.2]</a></sup> `pg_replication_slots`에서 두 위치를 확인할 수 있다.<sup><a href="#source-6.1">[6.1]</a></sup>

| 컬럼 | 의미 | 결정하는 내용 |
| --- | --- | --- |
| `confirmed_flush_lsn` | 소비자가 받았다고 확인한 위치 | 이 위치 이전에 commit된 트랜잭션은 다시 보내지 않음 |
| `restart_lsn` | 소비자에게 아직 필요할 수 있는 가장 오래된 WAL의 위치 | slot이 필요로 하는 WAL 보존의 하한. `max_slot_wal_keep_size` 설정에 따라 보존이 끊길 수 있음 |

두 값이 따로 있는 이유는 트랜잭션의 시작과 commit 사이에 간격이 있기 때문이다. 아래는 설명을 위한 가상의 LSN이다.

```text
LSN(가상)   WAL 내용
0/5000100   트랜잭션 T1 시작, inventory A 변경
0/5000200   트랜잭션 T2 시작과 commit        <- 소비자가 여기까지 확인
0/5000300   (다른 테이블의 변경들)
0/5000400   T1 commit                        <- 아직 전달 전
```

소비자는 T2까지 확인했으므로 `confirmed_flush_lsn`은 `0/5000200` 부근이다. T1을 전달하려면 walsender가 T1의 첫 변경이 있는 `0/5000100`부터 다시 읽어야 한다. 그래서 `restart_lsn`은 `confirmed_flush_lsn`보다 작은 값에 머물고, 오래 열려 있는 트랜잭션은 그만큼 WAL을 붙잡아 둔다.

### subscriber의 replication origin
{:#ch6-origin}

slot의 현재 위치는 checkpoint 때만 디스크에 저장된다. publisher가 crash하면 slot이 이전 위치로 돌아갈 수 있고, 재시작 뒤 최근 변경이 다시 전송될 수 있다. 같은 메시지를 두 번 처리하지 않을 책임은 소비자에게 있다.<sup><a href="#source-1.2">[1.2]</a></sup>

subscriber는 이 문제를 replication origin으로 해결한다. origin은 "이 원격 서버의 변경을 어디까지 적용했는가"를 subscriber 쪽에 저장하는 기록이다. 이 진행 위치는 crash 뒤에도 유지된다.<sup><a href="#source-6.2">[6.2]</a></sup>

`pg_replication_origin_status`의 `remote_lsn`은 publisher의 LSN이고 `local_lsn`은 subscriber 자신의 LSN이다. apply worker가 다시 연결할 때는 origin에 기록된 위치부터 보내 달라고 요청한다. slot이 뒤로 돌아갔더라도 이미 적용한 트랜잭션은 다시 적용되지 않는다. 진행 위치의 정본은 subscriber의 origin이고, publisher의 slot은 WAL 보존과 전송 재개를 위한 기록이다.

### 멈춘 소비자와 WAL 보존
{:#ch6-retention}

subscription을 `DISABLE`하거나 subscriber가 장애로 멈춰도 slot은 남는다. `restart_lsn`이 전진하지 않으므로 publisher의 `pg_wal` 디렉터리가 계속 커진다. slot은 system catalog의 오래된 행도 `VACUUM`이 지우지 못하게 막는다.<sup><a href="#source-1.2">[1.2]</a></sup>

`max_slot_wal_keep_size`는 slot이 붙잡을 수 있는 WAL의 상한이다. 기본값 `-1`은 무제한이다. 상한은 checkpoint에서 적용된다. `restart_lsn`이 현재 WAL 위치에서 그 한도보다 뒤처지면 slot이 필요한 WAL을 잃을 수 있다.<sup><a href="#source-5.2">[5.2]</a></sup> slot의 `wal_status`가 진행 단계를 보여 준다.<sup><a href="#source-6.1">[6.1]</a></sup>

| `wal_status` | 의미 |
| --- | --- |
| `reserved` | 필요한 WAL이 `max_wal_size` 안에 있음 |
| `extended` | `max_wal_size`를 넘었지만 보존 중 |
| `unreserved` | 더는 보존이 보장되지 않고 다음 checkpoint에서 일부가 지워질 예정. 이전 상태로 돌아갈 수 있음 |
| `lost` | slot을 더 사용할 수 없음 |

상한을 두는 선택은 publisher의 디스크와 subscriber의 연속성을 맞바꾼다. 무제한이면 멈춘 subscriber 하나가 publisher의 디스크를 채워 서비스 전체를 멈출 수 있다. 상한은 slot으로 인한 WAL 누적을 제한하지만 publisher의 디스크 여유를 보장하지 않는다. `lost`가 된 slot으로는 이어 받을 수 없으므로 별도의 재동기화가 필요하다.

### slot과 subscription을 삭제할 때
{:#ch6-drop}

`DROP SUBSCRIPTION`은 기본적으로 publisher의 slot도 함께 삭제한다. subscription을 삭제하고 다시 만들면 동기화 정보가 사라지므로 데이터를 다시 맞춰야 한다.<sup><a href="#source-3.2">[3.2]</a></sup> 이때 subscriber 테이블에 기존 행이 남아 있으면 초기 복사가 같은 key를 다시 넣으려다 5장의 conflict를 일으킨다.

publisher에서 slot만 직접 삭제하면 그 slot에 의한 WAL 보존이 끝난다. 다른 slot이나 설정이 같은 WAL을 보존할 수는 있다. 새로 만든 slot은 생성 시점 이후의 변경만 제공한다. 삭제와 재생성 사이의 변경은 스트림으로 받을 방법이 없고 재동기화로만 메울 수 있다.

반대로 subscriber가 영구히 사라졌는데 slot이 남으면 WAL이 끝없이 쌓인다. publisher에 접속할 수 없는 상태에서 subscription을 삭제해야 한다면 구독을 비활성화한 뒤 `ALTER SUBSCRIPTION ... SET (slot_name = NONE)`으로 main slot과의 연결을 해제한다. publisher에 남은 slot은 사용처를 확인한 뒤 별도로 정리한다.<sup><a href="#source-6.5">[6.5]</a></sup><sup><a href="#source-3.2">[3.2]</a></sup> 판단 절차는 7장에서 다룬다.

### 같은 publisher의 복구와 failover
{:#ch6-failover}

publisher가 같은 데이터 디렉터리에서 재시작하고 slot이 유효한 상태로 남아 있다면 새 slot을 만들지 않는다. 연결 오류 뒤 subscriber의 apply worker는 `wal_retrieve_retry_interval`에 따라 재시도를 조절하고, 재접속하면 origin에 기록한 위치를 사용한다.<sup><a href="#source-5.2">[5.2]</a></sup> 인증과 네트워크가 복구되고 필요한 WAL이 남아 있으면 이어 받을 수 있다.

publisher의 물리 standby를 승격시키는 failover는 다르다. slot은 기본적으로 원래 primary에만 있으므로 새 primary에는 `inv_sub` slot이 없고 subscriber는 이어 받을 위치를 잃는다. PostgreSQL 17은 slot을 standby로 동기화하는 기능을 제공하며 다음 조건이 필요하다.<sup><a href="#source-6.3">[6.3]</a></sup><sup><a href="#source-1.2">[1.2]</a></sup>

- subscription을 `failover = true`로 만든다.
- standby에서 `sync_replication_slots`를 켜고, primary와 standby 사이에 물리 slot(`primary_slot_name`)과 `hot_standby_feedback`을 설정하며, `primary_conninfo`에 `dbname`을 넣는다.
- primary의 `synchronized_standby_slots`에 그 물리 slot을 지정한다. 이렇게 해야 subscriber가 standby보다 앞서 나가지 않는다.

slot 동기화는 비동기로 진행된다. 승격 전에 standby의 `pg_replication_slots`에서 구독의 slot과 복사를 마친(`srsubstate = 'f'`) 테이블에 필요한 동기화 slot이 모두 `synced`이고 `temporary`가 아니며 `invalidation_reason`이 비어 있는지 확인해야 한다. 승격 뒤에는 `ALTER SUBSCRIPTION ... CONNECTION`으로 접속 대상을 새 primary로 바꾼다. 공식 문서는 승격 전에 subscription을 비활성화하고 접속 정보를 바꾼 뒤 다시 활성화하도록 권장한다. 옛 primary가 되살아나 subscriber가 그쪽에서 계속 받는 상황을 막기 위한 절차다.

<details markdown="1">
<summary>확인 질문: publisher가 crash 후 재시작했더니 slot의 confirmed_flush_lsn이 crash 직전보다 작아졌다. subscriber에 같은 변경이 두 번 적용되는가?</summary>

적용되지 않는다. slot 위치는 checkpoint 때만 저장되므로 뒤로 돌아갈 수 있지만, subscriber는 자신의 replication origin에 적용 위치(`remote_lsn`)를 기록해 두고 재연결할 때 그 위치부터 요청한다. 소비자가 자기 위치를 기록하지 않는 구성이라면 같은 변경을 다시 받게 된다.

</details>

## 7장. 진단과 복구
{:#ch7-diagnosis}

### 양쪽 서버에서 재는 값
{:#ch7-measurements}

복제 상태는 한쪽 서버만 봐서는 판단할 수 없다. publisher는 "얼마나 보냈고 무엇을 보존 중인가"를 알고, subscriber는 "얼마나 받아 적용했고 왜 멈췄는가"를 안다.

```sql
-- publisher에서 실행
SELECT slot_name, active, wal_status, restart_lsn, confirmed_flush_lsn,
       pg_wal_lsn_diff(pg_current_wal_lsn(), confirmed_flush_lsn) AS unconfirmed_bytes,
       pg_wal_lsn_diff(pg_current_wal_lsn(), restart_lsn)         AS retained_bytes,
       inactive_since, invalidation_reason
FROM pg_replication_slots
WHERE slot_name = 'inv_sub';
```

```sql
-- subscriber에서 실행
SELECT s.subname, s.subenabled, st.worker_type, st.pid,
       st.received_lsn, st.latest_end_lsn,
       st.last_msg_send_time, st.last_msg_receipt_time, st.latest_end_time
FROM pg_subscription s
LEFT JOIN pg_stat_subscription st ON st.subid = s.oid;

SELECT srrelid::regclass AS tbl, srsubstate, srsublsn FROM pg_subscription_rel;
SELECT external_id, remote_lsn, local_lsn FROM pg_replication_origin_status;
```

`pg_stat_subscription`은 실행 중인 subscription worker마다 한 행을 보여 준다. 비활성화됐거나 worker가 죽은 subscription에는 worker가 없다. 위 쿼리의 `LEFT JOIN`은 이 경우를 `pid`가 `NULL`인 행으로 보여 준다.<sup><a href="#source-7.1">[7.1]</a></sup> publisher 쪽 walsender의 연결 상태는 물리 복제와 같이 `pg_stat_replication`에서 본다. 두 LSN의 차이를 바이트로 계산하는 함수는 `pg_wal_lsn_diff`다.<sup><a href="#source-7.3">[7.3]</a></sup>

`received_lsn`, `latest_end_lsn`, `remote_lsn`은 subscriber에서 조회하지만 모두 publisher의 LSN이다. 이 값들은 publisher의 `pg_current_wal_lsn()`이나 `confirmed_flush_lsn`과 비교할 수 있다. subscriber에서 실행한 `pg_current_wal_lsn()`과 비교하면 2장에서 본 대로 의미 없는 숫자가 나온다.

### 관측에서 원인으로
{:#ch7-reading}

| publisher 관측 | subscriber 관측 | 해석 |
| --- | --- | --- |
| `active = f` | `subenabled = f`, `pid`가 `NULL` | subscription이 비활성화됨. 의도한 조치인지 확인 |
| `active`가 `t`와 `f`를 오감 | `subenabled = t`, worker가 반복해서 사라짐, 로그에 `ERROR` | apply 오류 반복. conflict나 스키마 불일치 |
| `active = t`, `unconfirmed_bytes` 증가 | `received_lsn` 전진 | 수신은 진행하지만 WAL 확인 위치가 뒤처짐. 적용, 로컬 쓰기, 피드백 중 어디가 병목인지는 추가 확인 |
| `wal_status = lost` | 연결 오류 반복 | slot이 무효화됨. 재동기화 필요 |
| 테이블이 오래 `d` 상태 | table sync worker 행 존재 | 초기 복사 진행 중이거나 복사 단계에서 오류 반복 |

`unconfirmed_bytes`는 WAL 전체의 바이트 수다. 복제 대상이 아닌 테이블의 변경도 walsender가 읽고 지나가기 전까지는 이 값에 포함된다. 큰 값이 관측됐다고 해서 `inventory`의 변경이 그만큼 밀려 있다는 뜻은 아니다.

시간 컬럼은 서로 다른 시계에서 나온다. `last_msg_send_time`은 publisher의 시계로 찍힌 송신 시각이고 `last_msg_receipt_time`은 subscriber의 시계로 찍힌 수신 시각이다. 두 값의 차이에는 네트워크 지연과 함께 두 서버의 시계 오차가 들어 있다. 또 복제 대상에 새 commit이 없으면 변경 적용 위치가 움직이지 않아도 이상은 아니다. 행이 보이기까지 걸리는 시간을 확인하려면 테스트용 표식 행을 publisher에 쓰고 같은 관측 시계로 subscriber의 가시화 시각을 재는 방법이 있다. 8장의 polling은 소요 시간 대신 기대한 행이 실제로 나타나는지를 확인한다.

### 불완전한 관측과 되돌릴 수 없는 조치
{:#ch7-no-destructive}

slot 삭제, subscription 삭제, 트랜잭션 건너뛰기는 실행 후 되돌릴 수 없다. publisher에서 `active = f`인 slot을 봤다는 사실만으로는 다음 세 경우를 구분할 수 없다.

- subscriber가 폐기되어 slot만 남았다.
- 누군가 점검을 위해 subscription을 잠시 비활성화했다.
- apply worker가 오류로 재시작하는 사이에 조회했다.

첫 번째 경우에만 slot 삭제가 맞는 조치다. 나머지 경우에 삭제하면 6장에서 본 대로 재동기화가 필요해진다. 삭제 전에 subscriber의 `pg_subscription`에 그 slot을 쓰는 subscription이 있는지, subscriber 로그에 무엇이 남았는지, `inactive_since`가 언제인지 확인한다. subscriber에 접근할 수 없다면 폐기된 것으로 간주하지 말고 삭제를 보류한다. 디스크 소진이 임박했다면 예상 복구 비용과 데이터 연속성 손실을 먼저 확인하고 운영 절차에 따라 결정한다.

### 복구 사례
{:#ch7-recovery}

데이터를 건드리지 않는 조치부터 순서대로 검토한다.

1. **비활성화된 subscription**: `ALTER SUBSCRIPTION inv_sub ENABLE`을 실행한다. slot이 WAL을 보존했다면 멈춘 동안의 변경이 commit 순서대로 적용된다. 8장 5단계가 이 사례다.
2. **스키마 불일치**: subscriber에 빠진 컬럼이나 테이블을 추가한다. apply worker가 다음 재시도에서 같은 트랜잭션을 다시 적용한다.
3. **로컬 행으로 인한 conflict**: subscriber 로그의 오류는 위반한 제약, key 값, 대상 테이블, 원격 트랜잭션의 finish LSN을 알려 준다.<sup><a href="#source-5.1">[5.1]</a></sup> 5장의 `C=99`라면 그 로컬 행이 왜 생겼는지 확인한 뒤 subscriber에서 지우거나 고친다. 다음 재시도에서 `INSERT C=7`이 성공하고 뒤따르던 변경도 이어서 적용된다.
4. **slot 소실**: `lost`가 됐거나 failover로 slot이 없어졌다면 이어 받을 수 없다. 초기 복사로 다시 시작하는 방법이 있다. 운영에서는 먼저 원본과 사본의 역할, 사본에만 있는 데이터의 보존 여부, 재동기화 범위와 전환 절차를 정한다. 별도 사본에 초기 복사한 뒤 결과를 대조하는 방법도 있다. 현재 사본을 비우는 조치를 기본값으로 삼지 않는다.

`ALTER SUBSCRIPTION ... SKIP (lsn = ...)`은 로그에 나온 finish LSN의 트랜잭션 전체를 건너뛴다.<sup><a href="#source-7.2">[7.2]</a></sup> 문제를 일으킨 행 하나만 빼는 기능이 아니다. 8장 5단계에서 `A=15`와 `C=7`이 한 트랜잭션에 있었다면 SKIP 뒤 subscriber의 `A`는 12로 남고, 이후 어떤 오류도 이 차이를 알려 주지 않는다. 공식 문서도 이 방법이 subscriber를 쉽게 불일치 상태로 만든다고 경고한다.<sup><a href="#source-5.1">[5.1]</a></sup> 건너뛸 트랜잭션에 든 모든 변경을 확인하고 빠지는 변경을 직접 보정할 계획이 있을 때만 사용한다.

<details markdown="1">
<summary>확인 질문: subscriber에서 A 행을 실수로 삭제했다. 이후 publisher가 A를 15로 수정하면 진단 쿼리에 무엇이 보이는가?</summary>

이상 징후가 보이지 않는다. 대상 행이 없는 `UPDATE`는 conflict가 아니므로 건너뛰고 지나간다. slot은 `active = t`이고 `unconfirmed_bytes`도 정상적으로 줄어든다. 7장의 측정값은 전달과 적용의 진행만 보여 주고 두 테이블의 내용이 같은지는 알려 주지 않으므로, 이 차이는 행을 직접 비교해야 찾을 수 있다.

</details>

## 8장. 실습
{:#ch8-lab}

일회용 Docker 컨테이너 두 개로 3장부터 7장까지의 흐름을 재현한다. 아래 `sh` 블록은 순서대로 이어 붙이면 하나의 POSIX 셸 스크립트가 된다. `set -eu`가 포함돼 있으므로 대화형 셸에 붙여 넣지 말고 파일로 저장해 `sh lab.sh`처럼 실행한다. 각 블록 아래의 기대 출력은 본문 설명에서 도출한 값이며 환경에 따라 부가 메시지가 다를 수 있다.

실습 환경은 다음 조건으로 격리한다.

- 실행마다 고유한 이름의 네트워크와 컨테이너를 새로 만든다. 같은 이름이 이미 있으면 생성이 실패하므로 기존 자원을 덮어쓰지 않는다.
- 호스트로 포트를 노출하지 않는다. 두 컨테이너는 전용 네트워크 안에서만 통신한다.
- 로컬과 호스트 접속 모두 `scram-sha-256` 인증을 사용한다. 비밀번호는 이 실습 전용의 합성 값이며 다른 곳에 재사용하지 않는다.

### 0단계: 이름과 도우미 함수
{:#ch8-step0}

```sh
set -eu
LAB="pglr-lab-$(date +%Y%m%d%H%M%S)-$$"
LAB_PW='lab-only-synthetic-pw'
IMAGE='postgres:17.6-alpine'
echo "LAB=${LAB}"

# q <pub|sub> <psql 인자...>: 값만 출력하는 조회
q() { c=$1; shift; docker exec -e PGPASSWORD="$LAB_PW" "${LAB}-${c}" \
  psql -X -q -At -v ON_ERROR_STOP=1 -U postgres -d lab "$@"; }
# run_sql <pub|sub> [psql 인자...]: 표준 입력으로 받은 SQL 실행
run_sql() { c=$1; shift; docker exec -i -e PGPASSWORD="$LAB_PW" "${LAB}-${c}" \
  psql -X -v ON_ERROR_STOP=1 -U postgres -d lab "$@"; }
# poll <설명> <명령...>: 명령이 성공할 때까지 1초 간격으로 최대 60회 확인
poll() {
  desc=$1; shift; n=0
  until "$@" 2>/dev/null; do
    n=$((n + 1))
    if [ "$n" -ge 60 ]; then echo "timeout: ${desc}" >&2; return 1; fi
    sleep 1
  done
  echo "ok: ${desc}"
}
# inventory_is <pub|sub> <기대값>: 테이블 내용이 'A=10,B=20' 형식의 기대값과 같은지 검사
inventory_is() {
  [ "$(q "$1" -c "SELECT coalesce(string_agg(sku || '=' || qty, ',' ORDER BY sku), '') FROM public.inventory")" = "$2" ]
}
```

중간에 실패하면 스크립트가 멈추고 컨테이너가 남는다. 이때는 새 셸에서 출력된 `LAB` 변수의 값을 먼저 지정한다. 해당 이름의 자원이 이 실행에서 만든 것인지 확인한 뒤 6단계의 정리 명령을 실행한다.

### 1단계: 네트워크와 두 서버
{:#ch8-step1}

```sh
INITDB_AUTH='--auth-local=scram-sha-256 --auth-host=scram-sha-256'
docker network create --internal "${LAB}-net" >/dev/null
docker run -d --name "${LAB}-pub" --network "${LAB}-net" \
  -e POSTGRES_PASSWORD="$LAB_PW" -e POSTGRES_DB=lab -e POSTGRES_INITDB_ARGS="$INITDB_AUTH" \
  "$IMAGE" -c wal_level=logical >/dev/null
docker run -d --name "${LAB}-sub" --network "${LAB}-net" \
  -e POSTGRES_PASSWORD="$LAB_PW" -e POSTGRES_DB=lab -e POSTGRES_INITDB_ARGS="$INITDB_AUTH" \
  "$IMAGE" >/dev/null

ready() { docker exec "${LAB}-$1" pg_isready -q -h 127.0.0.1 -d lab; }
poll 'publisher ready' ready pub
poll 'subscriber ready' ready sub
q pub -c 'SHOW wal_level'
```

publisher에만 `wal_level=logical`을 준다. 마지막 줄의 기대 출력은 `logical`이다. 준비 여부는 TCP 접속으로 확인한다. 이미지의 초기화 단계에서 잠시 실행되는 임시 서버는 TCP를 열지 않으므로 초기화가 끝난 서버만 통과한다.

### 2단계: 테이블, publication, subscription
{:#ch8-step2}

```sh
run_sql pub -v pw="$LAB_PW" <<'SQL'
CREATE TABLE public.inventory (sku text PRIMARY KEY, qty integer);
INSERT INTO public.inventory (sku, qty) VALUES ('A', 10), ('B', 20);
CREATE ROLE lab_repl LOGIN REPLICATION PASSWORD :'pw';
GRANT SELECT ON public.inventory TO lab_repl;
CREATE PUBLICATION inv_pub FOR TABLE public.inventory;
SQL

run_sql sub -v conn="host=${LAB}-pub dbname=lab user=lab_repl password=${LAB_PW}" <<'SQL'
CREATE TABLE public.inventory (sku text PRIMARY KEY, qty integer);
CREATE SUBSCRIPTION inv_sub CONNECTION :'conn' PUBLICATION inv_pub;
SQL
```

첫 블록은 publisher, 둘째 블록은 subscriber에서 실행된다. DDL은 복제되지 않으므로 같은 테이블을 양쪽에 직접 만든다. `lab_repl`은 3장에서 설명한 복제 접속용 역할이다. `CREATE SUBSCRIPTION`은 publisher에 `inv_sub` slot을 만들고 기본 동작으로 초기 복사를 시작한다.<sup><a href="#source-8.1">[8.1]</a></sup>

### 3단계: 초기 동기화 확인
{:#ch8-step3}

```sh
rel_ready() { [ "$(q sub -c "SELECT bool_and(srsubstate = 'r') FROM pg_subscription_rel")" = t ]; }
poll 'initial rows on subscriber' inventory_is sub 'A=10,B=20'
poll 'table state ready' rel_ready
q pub -c "SELECT slot_name, plugin, active FROM pg_replication_slots"
```

두 행이 보인 뒤 테이블 상태가 `r`이 될 때까지 기다린다. 4장의 table sync가 끝났다는 뜻이다. 마지막 조회의 기대 출력은 `inv_sub|pgoutput|t`이며, table sync용 slot은 이 시점에 이미 삭제돼 있다.

### 4단계: 한 트랜잭션의 UPDATE와 DELETE
{:#ch8-step4}

```sh
run_sql pub <<'SQL'
BEGIN;
UPDATE public.inventory SET qty = 12 WHERE sku = 'A';
DELETE FROM public.inventory WHERE sku = 'B';
COMMIT;
SQL
poll 'update and delete applied' inventory_is sub 'A=12'
```

subscriber는 primary key `sku`로 두 행을 찾아 하나를 고치고 하나를 지운다. 두 변경은 한 트랜잭션으로 적용되므로 subscriber의 상태는 `A=10,B=20`에서 `A=12`로 바로 넘어간다.

### 5단계: 멈춤과 재개
{:#ch8-step5}

```sh
run_sql sub <<'SQL'
ALTER SUBSCRIPTION inv_sub DISABLE;
SQL
slot_inactive() { [ "$(q pub -c "SELECT active FROM pg_replication_slots WHERE slot_name = 'inv_sub'")" = f ]; }
poll 'slot inactive' slot_inactive

run_sql pub <<'SQL'
UPDATE public.inventory SET qty = 15 WHERE sku = 'A';
INSERT INTO public.inventory (sku, qty) VALUES ('C', 7);
SQL
inventory_is pub 'A=15,C=7'
inventory_is sub 'A=12'
echo 'ok: subscriber is stale while disabled'
q pub -c "SELECT pg_wal_lsn_diff(pg_current_wal_lsn(), confirmed_flush_lsn) > 0 FROM pg_replication_slots WHERE slot_name = 'inv_sub'"

run_sql sub <<'SQL'
ALTER SUBSCRIPTION inv_sub ENABLE;
SQL
poll 'resumed from retained WAL' inventory_is sub 'A=15,C=7'
```

`DISABLE` 뒤 slot이 `active = f`가 될 때까지 기다린 다음 publisher만 변경한다. 이 시점에 publisher는 `A=15,C=7`이고 subscriber는 `A=12`에 머문다. 중간 조회의 기대 출력은 `t`다. publisher의 현재 WAL 위치가 소비자가 확인한 위치보다 앞섰다는 뜻이며, 차이에는 복제 대상 외 WAL도 포함될 수 있다. `ENABLE` 뒤에는 apply worker가 origin에 기록된 위치부터 이어 받아 두 변경을 순서대로 적용한다.

5장의 conflict를 직접 보고 싶다면 `ENABLE` 전에 subscriber에 `C=99`를 넣는 변형을 생각할 수 있다. 재개된 apply worker는 `INSERT C=7`에서 primary key 위반으로 멈추고 subscriber 로그에 오류를 반복해서 남긴다. subscriber에서 그 로컬 행을 삭제하면 다음 재시도에서 복제가 이어진다. 이 변형은 위 스크립트에 포함하지 않았다.

### 6단계: 정리
{:#ch8-cleanup}

```sh
docker rm -f -v "${LAB}-pub" "${LAB}-sub" >/dev/null
docker network rm "${LAB}-net" >/dev/null
echo "removed: ${LAB}"
```

정리 대상은 0단계에서 만든 이름의 컨테이너 두 개와 네트워크 하나뿐이다. `-v`는 컨테이너에 딸린 익명 볼륨을 함께 지운다.

## 출처
{:#sources}

모두 PostgreSQL 17 공식 문서다. 본문의 번호를 따라 해당 주장에 사용한 공식 문서를 확인할 수 있다.

* <a id="source-1.1"></a>[1.1] [Chapter 29. Logical Replication](https://www.postgresql.org/docs/17/logical-replication.html): 물리 복제와의 구분, 단일 subscription 범위의 트랜잭션 일관성, 읽기 전용 subscriber와 conflict
* <a id="source-1.2"></a>[1.2] [47.2. Logical Decoding Concepts](https://www.postgresql.org/docs/17/logicaldecoding-explanation.html): logical decoding, slot의 지속성과 checkpoint 시점 저장, slot 동기화, exported snapshot
* <a id="source-2.1"></a>[2.1] [28.3. Write-Ahead Logging (WAL)](https://www.postgresql.org/docs/17/wal-intro.html): WAL의 기록 순서와 복구
* <a id="source-2.2"></a>[2.2] [28.6. WAL Internals](https://www.postgresql.org/docs/17/wal-internals.html): LSN이 WAL의 바이트 오프셋이라는 설명
* <a id="source-2.3"></a>[2.3] [8.20. pg_lsn Type](https://www.postgresql.org/docs/17/datatype-pg-lsn.html): LSN의 표기와 뺄셈
* <a id="source-3.1"></a>[3.1] [29.1. Publication](https://www.postgresql.org/docs/17/logical-replication-publication.html): publication의 범위, replica identity 요건과 `FULL`의 탐색 비용
* <a id="source-3.2"></a>[3.2] [29.2. Subscription](https://www.postgresql.org/docs/17/logical-replication-subscription.html): 테이블·컬럼 대응, slot 관리, 삭제 후 재생성 시 재동기화
* <a id="source-3.3"></a>[3.3] [29.8. Architecture](https://www.postgresql.org/docs/17/logical-replication-architecture.html): walsender, `pgoutput`, apply, trigger 동작, 초기 스냅샷과 table sync
* <a id="source-3.4"></a>[3.4] [29.11. Configuration Settings](https://www.postgresql.org/docs/17/logical-replication-config.html): `wal_level`과 양쪽 서버의 설정
* <a id="source-3.5"></a>[3.5] [29.10. Security](https://www.postgresql.org/docs/17/logical-replication-security.html): 복제 접속 역할의 속성과 권한
* <a id="source-3.6"></a>[3.6] [CREATE SUBSCRIPTION](https://www.postgresql.org/docs/17/sql-createsubscription.html): `synchronous_commit` 설정과 재전송
* <a id="source-4.1"></a>[4.1] [ALTER TABLE](https://www.postgresql.org/docs/17/sql-altertable.html): `REPLICA IDENTITY`의 설정값과 WAL에 기록되는 정보
* <a id="source-4.2"></a>[4.2] [29.7. Restrictions](https://www.postgresql.org/docs/17/logical-replication-restrictions.html): DDL, sequence, `TRUNCATE`, large object, `FULL`의 타입 제약
* <a id="source-4.3"></a>[4.3] [pg_subscription_rel](https://www.postgresql.org/docs/17/catalog-pg-subscription-rel.html): `srsubstate` 상태 코드
* <a id="source-5.1"></a>[5.1] [29.6. Conflicts](https://www.postgresql.org/docs/17/logical-replication-conflicts.html): conflict의 조건, 로그 형식, 해결 방법과 건너뛰기의 위험
* <a id="source-5.2"></a>[5.2] [19.6. Replication](https://www.postgresql.org/docs/17/runtime-config-replication.html): `max_slot_wal_keep_size`, `wal_retrieve_retry_interval`, `synchronized_standby_slots`, `sync_replication_slots`
* <a id="source-6.1"></a>[6.1] [52.19. pg_replication_slots](https://www.postgresql.org/docs/17/view-pg-replication-slots.html): `restart_lsn`, `confirmed_flush_lsn`, `wal_status`, `inactive_since`, `invalidation_reason`, `synced`
* <a id="source-6.2"></a>[6.2] [Chapter 48. Replication Progress Tracking](https://www.postgresql.org/docs/17/replication-origins.html): replication origin과 `pg_replication_origin_status`
* <a id="source-6.3"></a>[6.3] [29.3. Logical Replication Failover](https://www.postgresql.org/docs/17/logical-replication-failover.html): `failover = true`와 승격 전 확인 절차
* <a id="source-6.5"></a>[6.5] [DROP SUBSCRIPTION](https://www.postgresql.org/docs/17/sql-dropsubscription.html): 원격 slot 삭제 실패와 연결 해제
* <a id="source-7.1"></a>[7.1] [29.9. Monitoring](https://www.postgresql.org/docs/17/logical-replication-monitoring.html): `pg_stat_subscription`의 행 구성
* <a id="source-7.2"></a>[7.2] [ALTER SUBSCRIPTION](https://www.postgresql.org/docs/17/sql-altersubscription.html): `ENABLE`, `DISABLE`, `SKIP`, `CONNECTION`
* <a id="source-7.3"></a>[7.3] [9.28. System Administration Functions](https://www.postgresql.org/docs/17/functions-admin.html): `pg_current_wal_lsn`, `pg_wal_lsn_diff`
* <a id="source-8.1"></a>[8.1] [29.12. Quick Setup](https://www.postgresql.org/docs/17/logical-replication-quick-setup.html): 최소 구성 절차
