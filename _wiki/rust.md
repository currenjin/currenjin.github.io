---
layout: wiki
title: 'Rust 기본기'
date: 2026-11-26 16:47:00 +0900
updated: 2026-11-26 16:47:00 +0900
tags: [programming, engineering]
toc: true
public: true
parent: [[index]]
latex: false
summary: 숫자 토큰 입력 예제 하나를 따라가며 소유권·빌림·수명에서 Option·Result까지 Rust 기본기를 설명한다.
ai:
  level: generated
  reviewed: false
---

* TOC
{:toc}

## 이 문서의 범위
{:#scope}

이 문서는 다른 언어에서 변수, 함수, 조건문, 반복문을 써 본 독자가 Rust의 기본기를 처음부터 익히도록 쓴 교과서다. 문서 전체가 가상의 작은 프로그램 하나를 따라간다. 이 프로그램은 `"10 20 30"`처럼 공백으로 구분된 숫자 토큰 한 줄을 받아 개수, 합계, 최댓값을 구한다.

이 프로그램을 만들면서 답할 질문은 세 가지다. 입력 문자열과 변환 결과를 누가 소유하는가, 어느 함수가 읽기만 하고 어느 함수가 변경하는가, 실패는 어디에서 만들어지고 어디에서 처리되는가. Rust에서는 이 질문의 답이 함수 시그니처에 적히고 컴파일러가 그 내용을 검사한다. 그래서 소유권 규칙은 문법 지식에 그치지 않고 프로그램 전체의 구조를 정하는 기준이 된다.

코드와 오류 코드는 Rust 1.85.1과 edition 2024를 기준으로 한다. 다른 버전에서는 오류 메시지의 문구가 다를 수 있다. 예제에는 다음 네 가지 표시를 붙인다.

- **실행 가능:** `fn main`을 포함한다. `src/main.rs`에 그대로 넣거나 `rustc --edition 2024 파일명.rs`로 컴파일할 수 있다.
- **부분 예제:** 설명을 위한 조각이며 단독으로는 컴파일되지 않는다.
- **컴파일 실패 예제:** 의도적으로 틀린 코드다. 컴파일러가 내는 오류 코드를 해당 줄의 주석에 적는다.
- **런타임 실패 예제:** 컴파일은 되지만 실행 중 panic으로 종료한다.

unsafe, async, trait 심화, 제네릭 정의, 모듈 분리는 이 문서에서 다루지 않는다.

## 1장. Cargo 프로젝트와 값, 함수
{:#ch1-cargo-values}

### Cargo로 프로젝트 만들기
{:#ch1-cargo}

Cargo는 Rust의 빌드 시스템이자 패키지 관리자다. 코드 빌드, 의존 라이브러리 다운로드, 테스트 실행을 맡으며 공식 설치 프로그램으로 Rust를 설치하면 함께 설치된다.<sup><a href="#source-1">[1]</a></sup> 이 문서의 프로그램은 외부 라이브러리를 쓰지 않으므로 Cargo의 빌드, 실행, 테스트 기능만 사용한다.

rustup으로 Rust를 설치한 환경이라면 다음 명령으로 1.85.1 툴체인을 받고 edition 2024 프로젝트를 만든다. `+1.85.1`은 rustup이 제공하는 툴체인 선택 표기이며, 기본 툴체인이 이미 1.85.1이면 생략해도 된다.

```sh
rustup toolchain install 1.85.1
cargo +1.85.1 new token_sum --edition 2024
cd token_sum
cargo +1.85.1 run
```

마지막 명령은 Cargo가 생성한 기본 프로그램을 빌드하고 실행하여 `Hello, world!`를 출력한다. `cargo new`는 `Cargo.toml` 파일과 `src/main.rs` 파일을 만든다.<sup><a href="#source-1">[1]</a></sup> `Cargo.toml`은 다음과 비슷한 내용이다.

```toml
[package]
name = "token_sum"
version = "0.1.0"
edition = "2024"

[dependencies]
```

`[package]` 아래의 세 줄은 패키지 이름, 버전, 사용할 edition을 정한다. `[dependencies]`는 외부 라이브러리 목록이며 이 문서에서는 비워 둔다.<sup><a href="#source-1">[1]</a></sup> edition은 언어 문법과 일부 동작의 기준 연도이고 Rust 2024는 1.85.0에서 릴리스되었다.<sup><a href="#source-2">[2]</a></sup> 1.85.1 기준 공식 책의 예시 목록에는 `edition = "2021"`이 적혀 있는데, 실제로 적용되는 edition은 각 프로젝트의 `Cargo.toml`에 적힌 값이다.

자주 쓰는 명령은 네 가지다.<sup><a href="#source-1">[1]</a></sup><sup><a href="#source-16">[16]</a></sup>

| 명령 | 하는 일 |
| --- | --- |
| `cargo build` | 컴파일하여 `target/debug/` 아래에 실행 파일을 만든다 |
| `cargo run` | 필요하면 다시 빌드한 뒤 실행 파일을 실행한다 |
| `cargo check` | 실행 파일을 만들지 않고 컴파일 가능 여부만 확인한다 |
| `cargo test` | `#[test]`가 붙은 함수를 모아 실행하고 결과를 보고한다 |

이후의 장에서 다루는 소유권 오류는 모두 컴파일 단계에서 나온다. 코드를 쓰는 도중에는 `cargo check`를 자주 실행해 오류를 일찍 확인한다.

### 변수, 가변성, 타입
{:#ch1-variables}

`let`은 값에 이름을 붙인다. Rust의 변수는 기본적으로 불변이며 값을 바꾸려면 `mut`를 붙여야 한다.<sup><a href="#source-3">[3]</a></sup> 아래 예제는 토큰 하나의 값을 두 배로 만들어 합계에 더한다.

실행 가능:

```rust
fn double(n: i32) -> i32 {
    n * 2
}

fn main() {
    let first = 10;
    let mut total: i64 = 0;
    total += i64::from(double(first));
    println!("total = {total}");
}
```

출력은 `total = 20`이다. `first`에는 타입을 적지 않았지만 컴파일러가 `double`의 매개변수 타입에서 `i32`로 추론한다. `total`은 `i64`로 명시했고 `i64::from`은 `i32` 값을 손실 없이 `i64`로 바꾼다. 합계를 토큰보다 넓은 타입에 담는 이유는 7장의 보장 범위에서 다시 설명한다.

`mut`가 없는 변수에 다시 대입하면 컴파일되지 않는다.

컴파일 실패 예제:

```rust
fn main() {
    let total = 0;
    total = 10; // error[E0384]: cannot assign twice to immutable variable `total`
    println!("{total}");
}
```

불변이 기본값이라 변수 선언만 읽어도 그 값이 이후에 바뀌는지 알 수 있다. `mut`는 이 값이 뒤에서 바뀐다는 사실을 코드를 읽는 사람에게도 알린다.<sup><a href="#source-3">[3]</a></sup> 3장에서 볼 `&mut` 참조도 같은 원칙을 따르며 변경 가능성을 항상 코드에 표기한다.

### 함수와 표현식
{:#ch1-functions}

함수는 `fn`으로 정의한다. 매개변수의 타입은 반드시 적어야 하고 반환 타입은 `->` 뒤에 적는다.<sup><a href="#source-4">[4]</a></sup> 시그니처에 타입을 모두 적게 한 덕분에 함수 본문 안에서는 타입 표기를 대부분 생략할 수 있다.

Rust의 함수 본문은 문장(statement)들과 마지막 표현식(expression)으로 이루어진다. 문장은 동작을 수행하고 값을 내지 않으며 표현식은 값으로 평가된다.<sup><a href="#source-4">[4]</a></sup> 위 예제의 `n * 2`에는 세미콜론이 없다. 함수 본문의 마지막 표현식이 그대로 반환값이 되기 때문이다.

세미콜론을 붙이면 표현식이 문장으로 바뀌어 반환할 값이 사라진다.

컴파일 실패 예제:

```rust
fn double(n: i32) -> i32 {
    n * 2; // error[E0308]: mismatched types
}

fn main() {
    println!("{}", double(10));
}
```

컴파일러는 `i32`를 기대했지만 값이 없음을 뜻하는 단위 타입 `()`을 발견했다고 보고한다.<sup><a href="#source-4">[4]</a></sup> `return 값;`으로 함수 중간에서 일찍 반환할 수도 있으며 6장의 `?` 연산자가 이 조기 반환을 사용한다.

`if`도 표현식이어서 값을 낸다. 아래 예제는 음수를 0으로 바꿔 더하며 `for`로 배열의 값을 차례로 꺼낸다.

실행 가능:

```rust
fn clamp_non_negative(n: i32) -> i32 {
    if n < 0 { 0 } else { n }
}

fn main() {
    let values = [10, -20, 30];
    let mut sum = 0;
    for v in values {
        sum += clamp_non_negative(v);
    }
    println!("sum = {sum}");
}
```

출력은 `sum = 40`이다. 여기까지는 다른 언어와 크게 다르지 않다. 차이는 정수 대신 길이가 변하는 문자열을 다루기 시작할 때 드러난다.

## 2장. 소유권: String, 이동, Copy, Drop
{:#ch2-ownership}

### 입력 문자열이 놓이는 위치
{:#ch2-string-layout}

입력 한 줄은 실행 중에 길이가 정해지는 텍스트다. 컴파일 시점에 크기를 알 수 없는 데이터는 스택에 둘 수 없으므로 힙에 할당한다.<sup><a href="#source-5">[5]</a></sup> Rust에서 이런 텍스트를 담는 타입이 `String`이다.

```rust
let input = String::from("10 20 30");
```

이 한 줄은 두 곳에 데이터를 만든다. 스택의 `input`에는 힙 버퍼를 가리키는 포인터, 길이 8, 용량이 들어간다. 힙 버퍼에는 `10 20 30`의 8바이트가 저장된다.<sup><a href="#source-5">[5]</a></sup>

힙 메모리는 다 쓴 뒤 할당자에게 정확히 한 번 돌려줘야 한다. 돌려주지 않으면 메모리가 낭비되고, 너무 일찍 돌려주면 유효하지 않은 값을 읽게 되며, 두 번 돌려주면 메모리가 손상될 수 있다.<sup><a href="#source-5">[5]</a></sup> 가비지 컬렉터를 쓰는 언어는 런타임이 이 일을 대신하고 C는 프로그래머에게 맡긴다. Rust는 컴파일러가 검사하는 소유권 규칙으로 해제 시점을 정한다.

### 소유권 규칙 세 가지
{:#ch2-rules}

소유권 규칙은 다음과 같다.<sup><a href="#source-5">[5]</a></sup>

1. Rust의 모든 값에는 소유자(owner)가 있다.
2. 한 시점에 소유자는 하나뿐이다.
3. 소유자가 스코프를 벗어나면 값이 해제(drop)된다.

스코프는 변수가 유효한 범위이며 보통 변수를 선언한 중괄호 블록의 끝까지다. `String`을 소유한 변수가 스코프를 벗어나면 Rust는 닫는 중괄호 위치에서 `drop`이라는 함수를 자동으로 호출한다. `String`의 `drop`은 힙 버퍼를 할당자에게 돌려준다.<sup><a href="#source-5">[5]</a></sup>

실행 가능:

```rust
fn main() {
    {
        let input = String::from("10 20 30"); // input이 힙 버퍼의 소유자가 된다
        println!("{input}");
    } // input의 스코프가 끝난다. drop이 호출되어 힙 버퍼가 해제된다
    println!("done");
}
```

해제 코드를 직접 쓰지 않았는데도 해제 위치는 정해져 있다. 이 위치는 실행 중에 추적해서 찾지 않고 컴파일 시점에 소스 코드의 구조에서 결정된다.

변수에 새 값을 대입할 때도 해제가 일어난다. 원래 값은 더 이상 소유자가 없으므로 그 자리에서 즉시 해제된다.<sup><a href="#source-5">[5]</a></sup>

실행 가능:

```rust
fn main() {
    let mut input = String::from("10 20");
    println!("{input}");
    input = String::from("10 20 30"); // "10 20"의 힙 버퍼는 여기서 해제된다
    println!("{input}");
}
```

### 이동
{:#ch2-move}

소유자가 하나뿐이라는 규칙은 대입에서 처음 눈에 띈다. `String`을 다른 변수에 대입하면 스택의 포인터, 길이, 용량만 복사되고 힙의 내용은 복사되지 않는다.<sup><a href="#source-5">[5]</a></sup>

실행 가능:

```rust
fn main() {
    let input = String::from("10 20 30");
    let line = input; // 소유권이 input에서 line으로 이동한다
    println!("{line}");
}
```

두 변수가 같은 힙 버퍼를 가리킨 채로 둘 다 유효하다면 스코프가 끝날 때 같은 버퍼를 두 번 해제하게 된다. Rust는 대입 직후부터 원래 변수를 무효로 취급해 이 문제를 막는다. 이 동작을 이동(move)이라고 한다.<sup><a href="#source-5">[5]</a></sup>

| 시점 | `input` | `line` | 힙 버퍼 `10 20 30` |
| --- | --- | --- | --- |
| `let input = ...` 직후 | 소유자 | 없음 | 할당됨 |
| `let line = input` 직후 | 무효 | 소유자 | 그대로, 복사 없음 |
| `main`의 끝 | 해제 동작 없음 | drop 호출 | 한 번 해제됨 |

이동한 뒤에 원래 변수를 쓰면 컴파일되지 않는다.

컴파일 실패 예제:

```rust
fn main() {
    let input = String::from("10 20 30");
    let line = input;
    println!("{input}"); // error[E0382]: borrow of moved value: `input`
    println!("{line}");
}
```

이동은 실행 시점에 원래 변수를 지우는 동작이 아니다. 스택의 세 값을 복사한 뒤 컴파일러가 원래 이름의 사용을 금지할 뿐이다. 그래서 실행 비용이 작고 Rust가 힙 데이터를 자동으로 깊은 복사하는 경우는 없다.<sup><a href="#source-5">[5]</a></sup>

### clone과 Copy
{:#ch2-clone-copy}

두 변수가 각자 독립된 문자열을 가져야 한다면 `clone`을 호출해 힙 데이터까지 복사한다.

실행 가능:

```rust
fn main() {
    let input = String::from("10 20 30");
    let backup = input.clone(); // 힙 버퍼를 새로 할당하고 8바이트를 복사한다
    println!("{input} / {backup}");
}
```

출력은 `10 20 30 / 10 20 30`이다. 힙 버퍼가 두 개이고 소유자도 두 개이므로 각자 한 번씩 해제된다. `clone` 호출은 비용이 들 수 있는 복사가 이 줄에서 일어난다는 표시이기도 하다.<sup><a href="#source-5">[5]</a></sup>

정수는 `clone` 없이 대입해도 원래 변수를 계속 쓸 수 있다.

실행 가능:

```rust
fn main() {
    let first = 10;
    let copy = first;
    println!("{first} {copy}");
}
```

`i32`는 크기가 고정되어 있고 값 전체가 스택에 있다. 힙 버퍼가 없어 이중 해제 문제가 생기지 않으므로 원래 변수를 무효로 만들 이유가 없다. 이런 타입은 `Copy`라는 표시를 가지며 대입할 때 이동하지 않고 복사된다.<sup><a href="#source-5">[5]</a></sup>

| 구분 | 대입 `let b = a` 뒤의 `a` | 해당 타입의 예 |
| --- | --- | --- |
| `Copy` 타입 | 계속 유효 | 정수, `bool`, 부동소수점, `char`, `Copy` 타입만 담은 튜플 |
| 그 외 타입 | 무효 (이동) | `String`, 5장의 `Vec<T>` |

할당이 필요한 타입이나 스코프를 벗어날 때 특별한 정리가 필요한 타입은 `Copy`가 될 수 없다.<sup><a href="#source-5">[5]</a></sup> 이 구분은 뒤에서 설계에 직접 쓰인다. 토큰을 `i32`로 변환한 결과에는 입력을 가리키는 참조가 없으므로 원래 문자열이 해제된 뒤에도 쓸 수 있다. `Copy` 여부와는 별개다. 가령 뒤에서 다룰 `&str`은 복사해도 같은 버퍼를 가리킨다.

### 함수 호출과 소유권
{:#ch2-functions}

함수에 값을 넘기는 동작은 대입과 같은 규칙을 따른다. `String`을 값으로 넘기면 매개변수로 이동하고 `i32`를 넘기면 복사된다.<sup><a href="#source-5">[5]</a></sup>

실행 가능:

```rust
fn count_bytes(line: String) -> usize {
    line.len()
} // line의 스코프가 끝난다. 힙 버퍼가 여기서 해제된다

fn main() {
    let input = String::from("10 20 30");
    let n = count_bytes(input); // input이 매개변수 line으로 이동한다
    println!("{n}");
}
```

출력은 `8`이다. 호출이 끝난 시점에 입력 문자열은 이미 해제되었다. 조건을 하나 바꿔 호출 뒤에 `input`을 다시 사용하면 이동 예제와 같은 오류가 난다.

컴파일 실패 예제:

```rust
fn count_bytes(line: String) -> usize {
    line.len()
}

fn main() {
    let input = String::from("10 20 30");
    let n = count_bytes(input);
    println!("{input} has {n} bytes"); // error[E0382]: borrow of moved value: `input`
}
```

반환도 소유권을 옮긴다. 함수 안에서 만든 `String`을 반환하면 소유권이 호출자에게 이동하고 함수가 끝나도 해제되지 않는다.<sup><a href="#source-5">[5]</a></sup>

실행 가능:

```rust
fn read_input() -> String {
    let line = String::from("10 20 30");
    line // 소유권이 호출자에게 이동한다. 여기서는 해제되지 않는다
}

fn main() {
    let input = read_input();
    println!("{input}");
}
```

### 시그니처로 드러나는 해제 책임
{:#ch2-design}

매개변수 타입이 `String`이면 그 함수는 문자열의 해제 책임까지 넘겨받는다. 반환 타입이 `String`이면 호출자가 그 책임을 넘겨받는다. 함수 본문을 읽지 않아도 시그니처에서 어느 쪽이 값을 해제하는지 알 수 있다.

`count_bytes`는 길이를 세기만 하므로 해제 책임까지 가져갈 이유가 없었다. 값을 넘겼다가 튜플로 되돌려받는 방법도 있지만 읽기만 하는 함수마다 그렇게 쓰면 번거롭다.<sup><a href="#source-5">[5]</a></sup> 3장의 참조는 소유권을 넘기지 않고 값을 사용하게 해 준다.

소유권 규칙의 보장 범위는 다음과 같다.

- 보장한다: 예제에서 값이 이동하지 않고 스코프 끝에 도달하면 Rust가 값을 정리한다. 이동했다면 새 소유자가 정리를 맡는다. 이동한 값을 다시 쓰는 코드는 컴파일되지 않는다.
- 보장하지 않는다: `clone`을 불필요하게 호출해 생기는 복사 비용은 막지 않는다. 계산 결과가 요구사항에 맞는지도 검사하지 않는다.

확인 질문: `let a = String::from("10"); let b = a; let c = b;`를 차례로 실행한 뒤 유효한 변수는 무엇이고 힙 버퍼는 몇 번 해제되는가?

<details markdown="block">
<summary>해설</summary>

유효한 변수는 `c`뿐이다. 소유권이 `a`에서 `b`로, 다시 `b`에서 `c`로 이동했고 힙 버퍼는 처음부터 하나였다.

스코프가 끝날 때 `c`에 대해서만 `drop`이 호출되므로 해제는 한 번 일어난다. `a`와 `b`는 이미 무효여서 해제 동작이 없다.

</details>

## 3장. 빌림: 공유 읽기, 배타적 변경, 문자열 슬라이스
{:#ch3-borrowing}

### 공유 참조로 읽기
{:#ch3-shared}

참조(reference)는 다른 변수가 소유한 값의 주소다. `&input`은 `input`을 가리키는 참조를 만들며 소유권은 옮기지 않는다. 참조를 만드는 동작을 빌림(borrowing)이라고 한다.<sup><a href="#source-6">[6]</a></sup>

실행 가능:

```rust
fn count_bytes(line: &String) -> usize {
    line.len()
} // line은 참조일 뿐이므로 여기서 아무것도 해제되지 않는다

fn main() {
    let input = String::from("10 20 30");
    let n = count_bytes(&input);
    println!("{input} has {n} bytes");
}
```

출력은 `10 20 30 has 8 bytes`다. 2장에서 실패한 코드와 다른 점은 `&` 두 글자다. `count_bytes`는 문자열을 소유한 적이 없으므로 돌려줄 필요도 없고, `main`의 `input`은 호출 뒤에도 유효하다.<sup><a href="#source-6">[6]</a></sup>

`&`로 만든 참조는 읽기 전용이다. 변수가 기본적으로 불변인 것처럼 참조도 기본적으로 불변이다.<sup><a href="#source-6">[6]</a></sup>

컴파일 실패 예제:

```rust
fn append_thirty(line: &String) {
    line.push_str(" 30"); // error[E0596]: cannot borrow `*line` as mutable, as it is behind a `&` reference
}

fn main() {
    let input = String::from("10 20");
    append_thirty(&input);
    println!("{input}");
}
```

### 가변 참조로 변경하기
{:#ch3-mutable}

빌린 값을 바꾸려면 가변 참조 `&mut`를 사용한다. 소유자 변수도 `mut`로 선언되어 있어야 한다.<sup><a href="#source-6">[6]</a></sup>

실행 가능:

```rust
fn append_thirty(line: &mut String) {
    line.push_str(" 30");
}

fn main() {
    let mut input = String::from("10 20");
    append_thirty(&mut input);
    println!("{input}");
}
```

출력은 `10 20 30`이다. 변경 가능성은 `let mut`, 호출부의 `&mut input`, 시그니처의 `&mut String` 세 곳에 모두 적힌다. 호출부만 읽어도 이 함수가 입력을 바꿀 수 있다는 사실이 보인다.

### 빌림 규칙과 마지막 사용 지점
{:#ch3-rules}

참조에는 두 가지 규칙이 있다.<sup><a href="#source-6">[6]</a></sup>

1. 한 시점에 한 값에는 가변 참조 하나 또는 불변 참조 여러 개 중 한쪽만 존재할 수 있다.
2. 참조는 항상 유효한 값을 가리켜야 한다.

불변 참조는 값을 읽기만 하므로 여러 개가 함께 있어도 서로의 읽기에 영향을 주지 않는다. 그래서 `&`를 공유 참조라고도 부른다. 가변 참조는 값을 바꿀 수 있으므로 같은 시점에 다른 참조가 하나도 없어야 하며 이런 의미에서 `&mut`는 배타적 참조다.

참조가 존재하는 구간은 참조를 만든 지점부터 그 참조를 마지막으로 사용한 지점까지다. 중괄호 블록의 끝까지 이어지지 않는다.<sup><a href="#source-6">[6]</a></sup>

실행 가능:

```rust
fn main() {
    let mut input = String::from("10 20");

    let r1 = &input;
    let r2 = &input;
    println!("{r1} / {r2}"); // r1과 r2의 마지막 사용

    let w = &mut input; // 살아 있는 공유 참조가 없으므로 허용된다
    w.push_str(" 30");
    println!("{w}");
}
```

출력은 `10 20 / 10 20`과 `10 20 30` 두 줄이다. 줄 단위로 참조의 상태를 따라가면 다음과 같다.

| 줄 | 살아 있는 공유 참조 | 살아 있는 가변 참조 | 판정 |
| --- | --- | --- | --- |
| `let r1 = &input;` | `r1` | 없음 | 허용 |
| `let r2 = &input;` | `r1`, `r2` | 없음 | 허용, 읽기는 여러 개 가능 |
| 첫 번째 `println!` | `r1`, `r2` (마지막 사용) | 없음 | 허용 |
| `let w = &mut input;` | 없음 | `w` | 허용, 겹치는 참조 없음 |
| `w.push_str(" 30");` | 없음 | `w` | 허용 |

조건을 하나 바꿔 공유 참조의 마지막 사용을 가변 참조 생성 뒤로 옮기면 두 구간이 겹친다.

컴파일 실패 예제:

```rust
fn main() {
    let mut input = String::from("10 20");
    let r1 = &input;
    let w = &mut input; // error[E0502]: cannot borrow `input` as mutable because it is also borrowed as immutable
    w.push_str(" 30");
    println!("{r1}");
}
```

`r1`을 가진 코드는 자신이 읽는 동안 값이 바뀌지 않는다고 가정한다. `push_str`은 버퍼가 모자라면 새 버퍼를 할당하고 내용을 옮길 수 있으므로, 이 코드가 허용되면 `r1`은 해제된 메모리를 가리킬 수 있다. 가변 참조 두 개가 겹치는 경우도 같은 이유로 거부된다.

컴파일 실패 예제:

```rust
fn main() {
    let mut input = String::from("10 20");
    let w1 = &mut input;
    let w2 = &mut input; // error[E0499]: cannot borrow `input` as mutable more than once at a time
    w1.push_str(" 30");
    w2.push_str(" 40");
}
```

이 규칙은 데이터 경쟁(data race)의 조건을 컴파일 시점에 제거한다. 데이터 경쟁은 둘 이상의 포인터가 같은 데이터에 동시에 접근하고, 그중 하나 이상이 쓰기이며, 접근을 동기화하는 장치가 없을 때 생긴다.<sup><a href="#source-6">[6]</a></sup> 쓰기 가능한 참조가 있는 동안 다른 참조가 존재할 수 없으면 첫 두 조건이 함께 성립하지 않는다.

### 문자열 슬라이스와 바이트 인덱스
{:#ch3-slices}

토큰을 다루려면 문자열의 일부를 가리킬 방법이 필요하다. 첫 토큰이 끝나는 위치를 숫자로 반환하면 그 숫자는 문자열과 연결되어 있지 않다. 문자열이 바뀐 뒤에도 숫자는 그대로 남아 틀린 위치를 가리키게 된다.<sup><a href="#source-7">[7]</a></sup>

문자열 슬라이스 `&str`은 문자열의 연속된 일부를 가리키는 참조다. 시작 바이트를 가리키는 포인터와 길이 두 값으로 이루어지며 소유권은 없다.<sup><a href="#source-7">[7]</a></sup><sup><a href="#source-8">[8]</a></sup> `&input[0..2]`는 0번 바이트부터 2번 바이트 직전까지를 가리킨다.

`"10 20 30"`의 바이트 배치는 다음과 같다.

| 바이트 인덱스 | 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 문자 | `1` | `0` | 공백 | `2` | `0` | 공백 | `3` | `0` |

`&input[0..2]`는 `10`, `&input[3..5]`는 `20`, `&input[6..8]`은 `30`이다. 시작이 0이면 `&input[..2]`처럼, 끝이 문자열의 끝이면 `&input[6..]`처럼 생략해서 쓸 수 있다.<sup><a href="#source-7">[7]</a></sup>

아래 함수는 첫 공백 앞까지를 슬라이스로 반환한다.

실행 가능:

```rust
fn first_token(line: &str) -> &str {
    let bytes = line.as_bytes();
    let mut end = 0;
    while end < bytes.len() && bytes[end] != b' ' {
        end += 1;
    }
    &line[..end]
}

fn main() {
    let input = String::from("10 20 30");
    let first = first_token(&input);
    println!("{first}");
}
```

출력은 `10`이다. `as_bytes`는 문자열을 바이트 슬라이스로 보여 주고 `b' '`는 공백 문자의 바이트 값이다.<sup><a href="#source-8">[8]</a></sup> 반환된 `first`는 새 문자열이 아니며 `input`의 힙 버퍼 앞쪽 2바이트를 가리킨다.

매개변수 타입이 `&String`이 아닌 `&str`이라는 점도 눈여겨볼 부분이다. `&str`을 받는 함수에는 `&String`도, 문자열 리터럴도, 다른 슬라이스의 일부도 넘길 수 있다. 문자열 리터럴은 처음부터 `&str`이다. `&String`을 넘기면 컴파일러가 문자열 전체를 가리키는 `&str`로 변환한다. 이를 역참조 강제 변환(deref coercion)이라 하며, 5장의 `&Vec<i32>`와 `&[i32]` 사이에서도 적용된다.<sup><a href="#source-18">[18]</a></sup>

읽기만 하는 함수는 `&str`을 받도록 쓰면 호출할 수 있는 범위가 넓어진다.

슬라이스는 참조이므로 빌림 규칙이 그대로 적용된다. 슬라이스가 살아 있는 동안 원본을 바꾸는 코드는 컴파일되지 않는다.

컴파일 실패 예제:

```rust
fn first_token(line: &str) -> &str {
    let bytes = line.as_bytes();
    let mut end = 0;
    while end < bytes.len() && bytes[end] != b' ' {
        end += 1;
    }
    &line[..end]
}

fn main() {
    let mut input = String::from("10 20 30");
    let first = first_token(&input);
    input.clear(); // error[E0502]: cannot borrow `input` as mutable because it is also borrowed as immutable
    println!("{first}");
}
```

`clear`는 문자열을 비우기 위해 가변 참조가 필요하고 `first`는 그 뒤에 사용되므로 공유 참조가 아직 살아 있다.<sup><a href="#source-7">[7]</a></sup> 숫자 인덱스를 반환했다면 실행 중에야 드러났을 버그가 여기서는 컴파일 오류가 된다.

### UTF-8 경계
{:#ch3-utf8}

`str`의 내용은 항상 유효한 UTF-8이며 `len`이 반환하는 길이는 문자 수가 아닌 바이트 수다.<sup><a href="#source-8">[8]</a></sup> 숫자와 공백은 1바이트지만 한글 한 글자는 3바이트를 차지한다.

실행 가능:

```rust
fn main() {
    let input = "십 20";
    println!("{}", input.len());               // 6
    println!("{}", input.chars().count());     // 4
    println!("{}", input.is_char_boundary(1)); // false
    println!("{}", input.is_char_boundary(3)); // true
    println!("{}", &input[0..3]);              // 십
}
```

`십`이 0번부터 2번 바이트까지 차지하므로 전체는 6바이트이고 문자는 4개다. 슬라이스의 범위는 문자 경계에 놓여야 하며 문자 중간을 자르면 프로그램이 panic으로 종료한다.<sup><a href="#source-7">[7]</a></sup>

런타임 실패 예제:

```rust
fn main() {
    let input = String::from("십 20");
    let part = &input[0..1]; // panic: byte index 1 is not a char boundary
    println!("{part}");
}
```

이 코드는 컴파일된다. 범위가 문자 경계인지는 실행 중의 값에 달려 있어 컴파일러가 판단하지 못한다. panic을 피하려면 `input.get(0..1)`을 쓴다. `get`은 인덱싱이 panic할 상황에서 `None`을 반환하며 `None`을 다루는 방법은 6장에서 설명한다.<sup><a href="#source-8">[8]</a></sup>

`first_token`은 공백 바이트의 위치에서만 자른다. UTF-8에서 1바이트 문자의 값은 여러 바이트 문자의 중간에 나타나지 않으므로 이 위치는 항상 문자 경계다. 인덱스를 직접 계산하지 않고 표준 라이브러리에 맡기는 방법도 있다. `split_whitespace`는 공백으로 구분된 부분 슬라이스를 차례로 내주며 연속된 공백과 탭도 구분자로 처리한다.<sup><a href="#source-8">[8]</a></sup>

실행 가능:

```rust
fn main() {
    let input = String::from("10  20\t30");
    for token in input.split_whitespace() {
        println!("{token}");
    }
}
```

출력은 `10`, `20`, `30` 세 줄이다. 각 `token`은 `input`의 버퍼를 가리키는 `&str`이며 복사된 문자열이 아니다. 완성 프로그램은 이 메서드로 토큰을 나눈다.

빌림 규칙의 보장 범위는 다음과 같다.

- 보장한다: 참조가 살아 있는 동안 가리키는 값은 해제되지 않는다. 이 문서에서 사용하는 `String`과 `Vec<i32>`는 공유 참조로 빌린 동안 변경할 수 없다. 내부 가변성(interior mutability)을 제공하는 타입은 이 문서의 범위 밖이다.<sup><a href="#source-20">[20]</a></sup>
- 보장하지 않는다: 슬라이스 범위가 문자 경계 안에 있는지, 인덱스가 길이 안에 있는지는 컴파일 시점에 검사하지 않는다. 이런 오류는 실행 중 panic으로 나타난다.

확인 질문: 아래 코드에서 `first`를 만든 뒤 `input`을 변경한다. 이 코드는 컴파일되는가? `first_token`은 위에서 정의한 함수다.

```rust
let mut input = String::from("10 20");
let first = first_token(&input);
input.push_str(" 30");
println!("{input}");
```

<details markdown="block">
<summary>해설</summary>

컴파일된다. `first`는 만들어진 뒤 한 번도 사용되지 않으므로 공유 참조의 구간이 `push_str` 호출 전에 끝난다. 컴파일러는 사용하지 않는 변수라는 경고만 낸다.

마지막 줄을 `println!("{first}")`로 바꾸면 공유 참조가 `push_str` 뒤까지 살아 있게 되어 E0502로 거부된다. 판정 기준은 참조를 선언한 위치가 아닌 마지막으로 사용한 위치다.

</details>

## 4장. 수명: 반환되는 참조
{:#ch4-lifetimes}

### 참조가 유효한 구간
{:#ch4-lifetime}

모든 참조에는 수명(lifetime)이 있다. 수명은 그 참조가 유효한 구간이다.<sup><a href="#source-9">[9]</a></sup> 컴파일러의 빌림 검사기(borrow checker)는 참조의 수명과 참조가 가리키는 값의 스코프를 비교한다. 값이 참조보다 먼저 사라지는 코드는 거부한다.

함수 안에서 참조를 만들고 쓰는 동안에는 컴파일러가 두 구간을 직접 볼 수 있어 수명을 적을 일이 없다. 함수가 참조를 반환하면 사정이 달라진다. 호출부를 검사하는 컴파일러는 함수 본문을 들여다보지 않고 시그니처만 보기 때문에, 반환된 참조가 어느 인자에서 빌린 값인지를 시그니처가 알려 줘야 한다.

### 수명 생략 규칙
{:#ch4-elision}

3장의 `first_token`은 참조를 받아 참조를 반환하는데도 수명을 적지 않았다. 컴파일러가 정해진 규칙으로 수명을 채웠기 때문이다. 이 규칙을 수명 생략 규칙(lifetime elision rules)이라고 한다.<sup><a href="#source-9">[9]</a></sup>

1. 참조인 매개변수마다 서로 다른 수명 매개변수를 하나씩 부여한다.
2. 입력 수명이 정확히 하나면 그 수명을 모든 반환 참조에 부여한다.
3. 메서드에서 매개변수 중 하나가 `&self`나 `&mut self`이면 `self`의 수명을 모든 반환 참조에 부여한다.

`first_token`은 참조 매개변수가 하나이므로 2번 규칙이 적용된다. 컴파일러는 아래 두 시그니처를 같은 것으로 취급한다.

부분 예제:

```rust
fn first_token(line: &str) -> &str
fn first_token<'a>(line: &'a str) -> &'a str
```

`'a`는 수명 매개변수다. 이름은 작은따옴표로 시작하며 함수 이름 뒤의 꺾쇠괄호 안에 선언한다.<sup><a href="#source-9">[9]</a></sup> 두 번째 시그니처는 반환된 슬라이스가 `line`이 가리키는 데이터에서 빌린 것이며 그 데이터가 유효한 동안만 쓸 수 있다고 읽는다.

### 수명을 직접 적어야 하는 시그니처
{:#ch4-annotation}

두 토큰 중 긴 쪽을 반환하는 함수는 참조 매개변수가 둘이다. 1번 규칙으로 입력 수명이 두 개가 되고 2번과 3번 규칙은 적용되지 않아 반환 참조의 수명이 정해지지 않는다.<sup><a href="#source-9">[9]</a></sup>

컴파일 실패 예제:

```rust
fn longer_token(a: &str, b: &str) -> &str { // error[E0106]: missing lifetime specifier
    if a.len() >= b.len() { a } else { b }
}

fn main() {
    println!("{}", longer_token("10", "2000"));
}
```

반환값이 `a`에서 왔는지 `b`에서 왔는지는 실행 중의 값에 따라 달라진다. 컴파일러는 추측하지 않고 오류를 낸다. 관계를 직접 적으면 해결된다.

실행 가능:

```rust
fn longer_token<'a>(a: &'a str, b: &'a str) -> &'a str {
    if a.len() >= b.len() { a } else { b }
}

fn main() {
    let input = String::from("10 2000 30");
    let mut longest = "";
    for token in input.split_whitespace() {
        longest = longer_token(longest, token);
    }
    println!("{longest}");
}
```

출력은 `2000`이다. 이 시그니처는 두 인자가 모두 유효한 구간 안에서만 반환된 참조를 쓸 수 있다는 제약을 표현한다. 실제 호출에서는 두 인자의 수명 중 짧은 쪽이 `'a`가 된다.<sup><a href="#source-9">[9]</a></sup>

수명 표기는 값이 살아 있는 기간을 바꾸지 않는다. 여러 참조의 수명이 서로 어떤 관계인지를 빌림 검사기에 알려 줄 뿐이며 검사기는 이 제약을 지키지 않는 호출을 거부한다.<sup><a href="#source-9">[9]</a></sup>

정상 호출의 조건을 하나 바꿔 본다. 두 번째 인자의 원본이 안쪽 블록에서 먼저 사라지고 결과는 블록 밖에서 사용된다.

컴파일 실패 예제:

```rust
fn longer_token<'a>(a: &'a str, b: &'a str) -> &'a str {
    if a.len() >= b.len() { a } else { b }
}

fn main() {
    let first = String::from("10");
    let result;
    {
        let second = String::from("2000");
        result = longer_token(&first, &second); // error[E0597]: `second` does not live long enough
    }
    println!("{result}");
}
```

이 실행에서는 `second`가 더 길어서 `result`가 실제로 해제된 버퍼를 가리키게 된다. 그런데 `first`가 더 긴 값이었더라도 컴파일러는 똑같이 거부한다. 검사기는 값의 내용을 보지 않고 시그니처에 적힌 계약만 따르기 때문이다.<sup><a href="#source-9">[9]</a></sup>

### 지역 값의 참조는 반환할 수 없다
{:#ch4-local}

입력의 쉼표를 공백으로 바꿔 정리하는 함수를 생각해 본다. `replace`는 바꾼 결과를 새 `String`으로 만든다. 이 새 문자열의 슬라이스를 반환하려고 하면 실패한다.

컴파일 실패 예제:

```rust
fn normalize(line: &str) -> &str {
    let cleaned = line.replace(',', " ");
    cleaned.as_str() // error[E0515]: cannot return value referencing local variable `cleaned`
}

fn main() {
    println!("{}", normalize("10,20,30"));
}
```

`cleaned`의 소유자는 `normalize`의 지역 변수다. 함수가 끝나면 스코프를 벗어나 힙 버퍼가 해제되므로 반환된 참조는 해제된 메모리를 가리키게 된다. 수명 표기를 어떻게 바꿔도 이 코드는 통과하지 못한다. 수명 표기에는 값을 더 오래 살리는 효과가 없기 때문이다.<sup><a href="#source-9">[9]</a></sup>

해결 방법은 소유권을 반환하는 것이다.

실행 가능:

```rust
fn normalize(line: &str) -> String {
    line.replace(',', " ")
}

fn main() {
    let raw = String::from("10,20,30");
    let line = normalize(&raw);
    println!("{line}");
}
```

출력은 `10 20 30`이다. 새 문자열의 소유권이 호출자의 `line`으로 이동하므로 해제 책임도 호출자에게 넘어간다.

두 사례에서 반환 타입을 고르는 기준이 나온다.

| 함수가 돌려주는 것 | 반환 타입 | 예 |
| --- | --- | --- |
| 입력의 일부를 그대로 가리키는 결과 | 참조 (`&str`) | `first_token`, `longer_token` |
| 함수 안에서 새로 만든 데이터 | 소유한 값 (`String`) | `normalize` |

문자열 리터럴은 예외처럼 보이지만 같은 규칙을 따른다. 리터럴의 내용은 실행 파일 안에 저장되어 프로그램이 실행되는 내내 유효하며 그 수명을 `'static`이라고 쓴다.<sup><a href="#source-9">[9]</a></sup> 앞의 예제에서 `longest`의 초깃값으로 `""`를 쓸 수 있었던 이유다. 오류 메시지가 `'static`을 제안하더라도 대부분의 원인은 댕글링 참조를 만들려는 코드 구조에 있으므로 구조를 고친다.<sup><a href="#source-9">[9]</a></sup>

확인 질문: `normalize`의 실패 예제에서 반환 타입을 `&'static str`로 바꾸면 컴파일되는가?

<details markdown="block">
<summary>해설</summary>

컴파일되지 않는다. `cleaned`는 여전히 함수가 끝날 때 해제되는 지역 변수이고 반환값은 그 버퍼를 가리킨다.

`'static` 표기는 반환된 참조가 프로그램 전체 기간 동안 유효해야 한다는 요구를 추가할 뿐이다. 지역 변수는 그 요구를 만족하지 못하므로 같은 E0515 오류가 난다.

</details>

## 5장. Vec과 구조체: 결과를 소유하는 값
{:#ch5-vec-struct}

### Vec에 숫자 모으기
{:#ch5-vec}

토큰을 숫자로 바꾼 결과는 개수가 실행 중에 정해진다. `Vec<T>`는 같은 타입의 값 여러 개를 힙에 연속으로 저장하는 벡터다.<sup><a href="#source-10">[10]</a></sup> `T` 자리에 원소 타입을 적으며 `Vec<i32>`는 `i32`의 벡터다.

실행 가능:

```rust
fn main() {
    let mut numbers: Vec<i32> = Vec::new();
    numbers.push(10);
    numbers.push(20);
    numbers.push(30);

    let mut sum: i64 = 0;
    for n in &numbers {
        sum += i64::from(*n);
    }
    println!("count={}, sum={}", numbers.len(), sum);
}
```

출력은 `count=3, sum=60`이다. `push`는 벡터를 바꾸므로 `numbers`는 `mut`여야 한다. `for n in &numbers`는 벡터를 빌려서 순회하고 `n`은 각 원소를 가리키는 `&i32`다. `*n`은 참조가 가리키는 값을 꺼내는 역참조 연산이다.<sup><a href="#source-10">[10]</a></sup>

`&` 없이 `for n in numbers`라고 쓰면 벡터가 반복문으로 이동하여 그 뒤의 `numbers.len()`이 E0382로 거부된다. 2장의 이동 규칙이 반복문에도 그대로 적용된 결과다.

`Vec`은 `String`과 같은 방식으로 소유권을 따른다. 벡터가 스코프를 벗어나면 벡터가 해제되고 담긴 원소도 함께 해제된다.<sup><a href="#source-10">[10]</a></sup> 초깃값이 있을 때는 `vec![10, 20, 30]` 매크로로 한 번에 만들 수 있다.

### 원소 참조와 push
{:#ch5-vec-borrow}

벡터의 원소를 가리키는 참조에도 빌림 규칙이 적용된다.

컴파일 실패 예제:

```rust
fn main() {
    let mut numbers = vec![10, 20];
    let first = &numbers[0];
    numbers.push(30); // error[E0502]: cannot borrow `numbers` as mutable because it is also borrowed as immutable
    println!("{first}");
}
```

첫 원소를 읽는 참조와 끝에 원소를 추가하는 동작은 서로 무관해 보인다. 그러나 벡터는 원소를 연속된 메모리에 두므로, 자리가 모자라면 `push`가 새 메모리를 할당하고 기존 원소를 옮긴다. 그러면 `first`는 해제된 메모리를 가리키게 된다.<sup><a href="#source-10">[10]</a></sup>

`i32`는 `Copy` 타입이므로 참조 대신 값을 복사해 두면 문제가 사라진다.

실행 가능:

```rust
fn main() {
    let mut numbers = vec![10, 20];
    let first = numbers[0]; // i32 값이 복사된다. 벡터를 빌린 상태가 남지 않는다
    numbers.push(30);
    println!("{first} / {}", numbers.len());
}
```

출력은 `10 / 3`이다. `numbers[5]`처럼 범위를 벗어난 인덱스는 실행 중 panic을 일으킨다. `numbers.get(5)`는 panic 없이 `None`을 반환한다.<sup><a href="#source-10">[10]</a></sup> 이 차이는 3장의 문자열 슬라이스에서 본 것과 같다.

### 빌린 토큰과 소유한 숫자
{:#ch5-borrowed-owned}

토큰 슬라이스를 벡터에 모을 수도 있다. `Vec<&str>`은 문자열을 소유하지 않고 입력 버퍼를 가리키는 참조만 담는다. 아래 예제는 블록 안에서 토큰을 모아 각 토큰의 길이를 계산하고 길이만 블록 밖으로 내보낸다.

실행 가능:

```rust
fn main() {
    let lengths: Vec<usize>;
    {
        let input = String::from("10 2000 30");
        let mut tokens: Vec<&str> = Vec::new();
        for token in input.split_whitespace() {
            tokens.push(token);
        }

        let mut measured = Vec::new();
        for token in &tokens {
            measured.push(token.len());
        }
        lengths = measured;
    } // tokens와 input이 여기서 해제된다
    println!("{lengths:?}");
}
```

출력은 `[2, 4, 2]`다. `{lengths:?}`의 `:?`는 디버그 형식으로 출력하라는 뜻이다. `usize`는 참조를 담지 않은 숫자이므로 `measured`의 원소는 입력 버퍼와 무관하다. 따라서 벡터 전체를 블록 밖으로 이동시킬 수 있다.

조건을 바꿔 토큰 벡터 자체를 블록 밖으로 내보내면 실패한다.

컴파일 실패 예제:

```rust
fn main() {
    let tokens: Vec<&str>;
    {
        let input = String::from("10 2000 30");
        let mut found = Vec::new();
        for token in input.split_whitespace() { // error[E0597]: `input` does not live long enough
            found.push(token);
        }
        tokens = found;
    }
    println!("{tokens:?}");
}
```

벡터는 이동할 수 있지만 그 안의 `&str`들은 `input`의 버퍼를 가리킨다. `input`이 블록 끝에서 해제되므로 벡터가 더 오래 살아남을 수 없다. 참조를 담은 컬렉션은 원본보다 오래 유지되지 못한다.

이 차이가 완성 프로그램의 데이터 흐름을 정한다.

| 단계 | 값 | 타입 | 입력 버퍼와의 관계 |
| --- | --- | --- | --- |
| 입력 | `"10 20 30"` | `String` | 버퍼의 소유자 |
| 토큰 | `10`, `20`, `30` | `&str` | 버퍼를 빌림, 입력보다 오래 살 수 없음 |
| 숫자 | 10, 20, 30 | `Vec<i32>` | 독립된 값, 입력이 사라져도 유효 |

토큰은 변환이 끝나면 필요 없으므로 빌린 채로 잠깐 쓴다. 숫자는 결과로 남아야 하므로 소유한 값으로 만든다. 변환 단계가 빌린 데이터와 소유한 데이터의 경계가 된다.

### 슬라이스를 받는 함수
{:#ch5-slice-param}

합계를 구하는 함수는 벡터를 읽기만 한다. `&String` 대신 `&str`을 받았던 것처럼 `&Vec<i32>` 대신 슬라이스 `&[i32]`를 받는다. `&[i32]`는 연속된 `i32` 값들의 첫 원소를 가리키는 참조와 길이로 이루어진다.<sup><a href="#source-7">[7]</a></sup>

실행 가능:

```rust
fn total(numbers: &[i32]) -> i64 {
    let mut sum: i64 = 0;
    for n in numbers {
        sum += i64::from(*n);
    }
    sum
}

fn main() {
    let numbers = vec![10, 20, 30];
    println!("{}", total(&numbers));
    println!("{}", total(&numbers[1..]));
}
```

출력은 `60`과 `50`이다. `&numbers`는 벡터 전체를, `&numbers[1..]`은 두 번째 원소부터 끝까지를 빌려준다. 두 호출 뒤에도 `numbers`의 소유자는 `main`이다.

### 구조체로 결과 묶기
{:#ch5-struct}

개수, 합계, 최댓값은 함께 다니는 값이다. 구조체(struct)는 관련된 값들에 이름을 붙여 하나의 타입으로 묶는다. 각 값을 필드(field)라고 부른다.<sup><a href="#source-11">[11]</a></sup>

실행 가능:

```rust
struct Summary {
    count: usize,
    sum: i64,
    max: i32,
}

fn summarize(numbers: &[i32]) -> Summary {
    let mut sum: i64 = 0;
    let mut max = numbers[0];
    for n in numbers {
        sum += i64::from(*n);
        if *n > max {
            max = *n;
        }
    }
    Summary {
        count: numbers.len(),
        sum,
        max,
    }
}

fn main() {
    let numbers = vec![10, 20, 30];
    let summary = summarize(&numbers);
    println!(
        "count={}, sum={}, max={}",
        summary.count, summary.sum, summary.max
    );
}
```

출력은 `count=3, sum=60, max=30`이다. 구조체의 값은 `타입 이름 { 필드: 값 }` 형태로 만들고 필드는 `summary.count`처럼 점으로 읽는다. 변수 이름과 필드 이름이 같으면 `sum: sum` 대신 `sum`만 써도 된다.<sup><a href="#source-11">[11]</a></sup>

`Summary`의 세 필드는 모두 숫자다. `summarize`는 숫자 슬라이스를 빌려서 읽고 새로 계산한 값을 소유한 구조체로 반환한다. 4장의 기준대로 새로 만든 데이터는 소유한 값으로 돌려준다. `Summary`는 `numbers`와 수명이 얽히지 않으므로 벡터가 해제된 뒤에도 쓸 수 있다.

구조체가 문자열을 가져야 한다면 필드 타입을 `String`으로 하여 구조체가 데이터를 소유하게 한다. 필드에 `&str`을 넣으면 구조체에 수명 매개변수를 선언해야 하고 그 구조체는 참조하는 데이터보다 오래 살 수 없다.<sup><a href="#source-11">[11]</a></sup><sup><a href="#source-9">[9]</a></sup> 6장의 오류 타입이 이 선택을 다시 다룬다.

이 `summarize`에는 결함이 하나 있다. 빈 슬라이스를 넘기면 `numbers[0]`에서 panic이 일어난다. 최댓값은 원소가 하나도 없을 때 정의되지 않는다. 이처럼 값이 없을 수 있다는 사실을 타입으로 표현하는 방법이 6장의 주제다.

## 6장. 열거형과 match: 값이 없는 경우와 실패
{:#ch6-enum-result}

### 열거형
{:#ch6-enum}

열거형(enum)은 값이 정해진 몇 가지 경우 중 하나임을 표현하는 타입이다. 각 경우를 배리언트(variant)라고 부르며 배리언트마다 서로 다른 데이터를 담을 수 있다.<sup><a href="#source-12">[12]</a></sup>

입력 한 줄을 처리하다 실패하는 경우는 두 가지다. 토큰이 하나도 없는 경우와 숫자로 바꿀 수 없는 토큰이 있는 경우다. 이를 열거형으로 정의하고 `match`로 경우마다 다른 메시지를 만든다.

실행 가능:

```rust
enum InputError {
    Empty,
    BadToken { index: usize, token: String },
}

fn describe(error: &InputError) -> String {
    match error {
        InputError::Empty => String::from("no tokens"),
        InputError::BadToken { index, token } => {
            format!("index {index} token {token:?} is not an i32")
        }
    }
}

fn main() {
    let empty = InputError::Empty;
    let bad = InputError::BadToken {
        index: 1,
        token: String::from("x"),
    };
    println!("{}", describe(&empty));
    println!("{}", describe(&bad));
}
```

출력은 `no tokens`와 `index 1 token "x" is not an i32` 두 줄이다. `Empty`는 데이터가 없고 `BadToken`은 구조체처럼 이름 있는 필드를 가진다. 배리언트는 `InputError::Empty`처럼 열거형 이름 뒤에 `::`를 붙여 쓴다.<sup><a href="#source-12">[12]</a></sup> `format!`은 `println!`과 같은 형식으로 `String`을 만들어 반환한다.

### match
{:#ch6-match}

`match`는 값을 여러 패턴과 차례로 비교하고 처음 맞는 갈래(arm)의 코드를 실행한다. 갈래는 `패턴 => 코드` 형태이며 `match` 전체가 표현식이어서 선택된 갈래의 값이 결과가 된다.<sup><a href="#source-13">[13]</a></sup>

패턴은 값의 내부 데이터를 변수에 묶을 수 있다. `InputError::BadToken { index, token }` 패턴은 배리언트가 `BadToken`일 때 두 필드를 `index`와 `token`이라는 이름으로 꺼낸다.<sup><a href="#source-13">[13]</a></sup> `describe`는 `&InputError`를 받아 `match`하므로 꺼낸 변수들도 필드를 가리키는 참조가 된다. 오류 값의 소유권은 호출자에게 그대로 남는다.

`match`는 가능한 모든 경우를 다뤄야 한다. 갈래 하나를 빠뜨리면 컴파일되지 않으며 컴파일러가 빠진 패턴을 알려 준다.<sup><a href="#source-13">[13]</a></sup> 나중에 `InputError`에 배리언트를 추가하면 이 열거형을 `match`하는 모든 곳에서 오류가 나므로 처리를 빠뜨린 곳을 찾을 수 있다. 나머지 경우를 한꺼번에 받으려면 마지막 갈래에 `_` 패턴을 쓴다.<sup><a href="#source-13">[13]</a></sup>

### Option: 값이 없을 수 있음
{:#ch6-option}

Rust에는 null이 없다. 값이 있거나 없는 상황은 표준 라이브러리의 열거형 `Option<T>`로 표현한다.<sup><a href="#source-12">[12]</a></sup>

부분 예제:

```rust
enum Option<T> {
    None,
    Some(T),
}
```

`Some(값)`은 값이 있는 경우이고 `None`은 없는 경우다. `Option`과 두 배리언트는 별도 선언 없이 바로 쓸 수 있다.<sup><a href="#source-12">[12]</a></sup> 5장에서 언급한 벡터의 `get`이 `Option`을 반환한다.

실행 가능:

```rust
fn main() {
    let numbers = vec![10, 20, 30];

    match numbers.get(0) {
        Some(n) => println!("first = {n}"),
        None => println!("no first"),
    }

    match numbers.get(3) {
        Some(n) => println!("fourth = {n}"),
        None => println!("no fourth"),
    }
}
```

출력은 `first = 10`과 `no fourth`다. `get`의 반환 타입은 `Option<&i32>`다. 원소가 있으면 숫자를 복사하지 않고 `Some`에 참조를 담는다. 호출자는 `match`에서 `Some`과 `None`을 구분해 참조를 쓸 수 있다.<sup><a href="#source-12">[12]</a></sup> 타입이 `Option`이 아닌 값은 항상 존재한다고 믿고 쓸 수 있다.

`None` 갈래를 빠뜨리면 `match`의 완전성 검사에 걸린다.

컴파일 실패 예제:

```rust
fn main() {
    let numbers = vec![10, 20, 30];
    match numbers.get(3) { // error[E0004]: non-exhaustive patterns: `None` not covered
        Some(n) => println!("fourth = {n}"),
    }
}
```

5장의 `summarize`가 가진 결함도 같은 방법으로 고친다. 반환 타입을 `Option<Summary>`로 바꾸고 빈 슬라이스에는 `None`을 반환하면, 호출자는 요약이 없는 경우를 처리하지 않고는 `Summary`를 꺼낼 수 없다. 고친 코드는 7장의 완성 프로그램에 있다.

### Result: 실패에 이유 담기
{:#ch6-result}

`Option`의 `None`은 값이 없다는 사실만 전한다. 실패한 이유까지 전달하려면 `Result<T, E>`를 쓴다.<sup><a href="#source-14">[14]</a></sup>

부분 예제:

```rust
enum Result<T, E> {
    Ok(T),
    Err(E),
}
```

`Ok(값)`은 성공과 결괏값을, `Err(오류)`는 실패와 오류 값을 담는다. 문자열을 정수로 바꾸는 `parse`가 `Result`를 반환하는 대표적인 메서드다. `token.parse::<i32>()`는 `Result<i32, ParseIntError>`를 반환하며 `::<i32>`는 변환할 대상 타입을 지정한다.<sup><a href="#source-8">[8]</a></sup><sup><a href="#source-15">[15]</a></sup>

실행 가능:

```rust
fn main() {
    println!("{:?}", "20".parse::<i32>());
    println!("{:?}", "x".parse::<i32>());
    println!("{:?}", " 20".parse::<i32>());
    println!("{:?}", "3000000000".parse::<i32>());
}
```

출력은 다음과 같다.

```text
Ok(20)
Err(ParseIntError { kind: InvalidDigit })
Err(ParseIntError { kind: InvalidDigit })
Err(ParseIntError { kind: PosOverflow })
```

`"x"`는 숫자가 아니어서 실패한다. `" 20"`은 앞의 공백 때문에 실패하므로 파싱 전에 공백을 제거해야 한다.<sup><a href="#source-15">[15]</a></sup> 이 문서의 프로그램은 `split_whitespace`로 토큰을 나누므로 토큰에 공백이 남지 않는다. `"3000000000"`은 `i32`의 범위를 넘어 실패하며 이때도 panic은 일어나지 않고 `Err`이 반환된다.

`Result`도 열거형이므로 `match`로 처리한다.

실행 가능:

```rust
fn main() {
    let token = "x";
    match token.parse::<i32>() {
        Ok(number) => println!("number = {number}"),
        Err(error) => println!("cannot parse {token:?}: {error}"),
    }
}
```

출력은 `cannot parse "x": invalid digit found in string`이다. 성공과 실패가 하나의 반환 타입 안에 있으므로 호출자는 실패한 경우를 처리하지 않고는 숫자를 꺼낼 수 없다.

### 오류 전파와 ? 연산자
{:#ch6-propagation}

여러 토큰을 변환하는 함수는 실패를 직접 처리할 정보가 없다. 메시지를 출력할지, 기본값을 쓸지, 프로그램을 끝낼지는 호출자가 결정할 일이다. 이럴 때 함수는 오류를 그대로 반환하며 이를 오류 전파(propagating)라고 한다.<sup><a href="#source-14">[14]</a></sup>

`match`로 쓰면 반복문 안의 변환은 다음과 같은 모양이 된다.

부분 예제:

```rust
let number = match token.parse::<i32>() {
    Ok(number) => number,
    Err(error) => return Err(error),
};
```

성공하면 안의 값을 꺼내 계속 진행하고 실패하면 오류를 반환하며 함수를 끝낸다. `?` 연산자는 이 패턴을 한 글자로 줄인 것이다. `Result` 값 뒤에 `?`를 붙이면 `Ok`일 때는 안의 값이 표현식의 결과가 되고, `Err`일 때는 그 오류가 함수 전체의 반환값이 된다.<sup><a href="#source-14">[14]</a></sup>

실행 가능:

```rust
use std::num::ParseIntError;

fn parse_line(line: &str) -> Result<Vec<i32>, ParseIntError> {
    let mut numbers = Vec::new();
    for token in line.split_whitespace() {
        let number = token.parse::<i32>()?;
        numbers.push(number);
    }
    Ok(numbers)
}

fn main() {
    println!("{:?}", parse_line("10 20 30"));
    println!("{:?}", parse_line("10 x 30"));
}
```

출력은 `Ok([10, 20, 30])`과 `Err(ParseIntError { kind: InvalidDigit })`다. `use std::num::ParseIntError;`는 표준 라이브러리의 오류 타입을 짧은 이름으로 쓰기 위한 선언이다.

정상 입력 `"10 20 30"`에서는 세 번의 `parse`가 모두 `Ok`를 반환하고, `?`가 값을 꺼내 벡터에 차례로 넣는다. 마지막 줄의 `Ok(numbers)`가 벡터의 소유권을 호출자에게 넘긴다.

입력을 `"10 x 30"`으로 바꾸면 실행 순서는 다음과 같다.

| 순서 | 토큰 | `parse` 결과 | `numbers`의 상태 | 다음 동작 |
| --- | --- | --- | --- | --- |
| 1 | `10` | `Ok(10)` | `[10]` | 계속 |
| 2 | `x` | `Err(InvalidDigit)` | `[10]` | `?`가 `Err`을 반환하며 함수 종료 |
| 3 | `30` | 실행되지 않음 | 해제됨 | 없음 |

두 번째 토큰에서 함수가 끝나므로 `30`은 검사되지 않는다. 그때까지 모은 `numbers`는 지역 변수이고 반환되지 않았으므로 함수가 끝나면서 해제된다. 조기 반환 경로마다 정리 코드를 쓰지 않아도 되는 까닭은 2장의 세 번째 소유권 규칙에 있다.

`?`는 반환 타입이 맞는 함수 안에서만 쓸 수 있다. `Result`에 붙인 `?`는 `Result`를 반환하는 함수에서, `Option`에 붙인 `?`는 `Option`을 반환하는 함수에서 쓴다. 둘을 섞어 쓸 수는 없다.<sup><a href="#source-14">[14]</a></sup>

컴파일 실패 예제:

```rust
fn main() {
    let number = "x".parse::<i32>()?; // error[E0277]: the `?` operator can only be used in a function that returns `Result` or `Option`
    println!("{number}");
}
```

### 오류 값이 토큰을 소유하는 이유
{:#ch6-error-design}

위 `parse_line`이 반환하는 `ParseIntError`는 실패한 이유만 알려 주고 어느 토큰이 문제였는지는 알려 주지 않는다. 앞에서 정의한 `InputError::BadToken`은 토큰의 위치와 내용을 함께 담는다. `ParseIntError`를 `InputError`로 바꾸는 함수는 다음과 같다.

부분 예제:

```rust
fn parse_token(index: usize, token: &str) -> Result<i32, InputError> {
    match token.parse::<i32>() {
        Ok(number) => Ok(number),
        Err(_) => Err(InputError::BadToken {
            index,
            token: String::from(token),
        }),
    }
}
```

`Err(_)`의 `_`는 원래 오류 값을 쓰지 않는다는 뜻이다. `?`는 오류를 함수의 반환 타입으로 바꾸는 변환이 정의되어 있으면 그 변환을 자동으로 적용한다.<sup><a href="#source-14">[14]</a></sup> `ParseIntError`에서 `InputError`로 가는 변환은 정의하지 않았으므로 이 함수는 `match`로 직접 바꾼다. 변환을 정의하는 방법은 trait을 다루는 후속 범위에 속한다.

`BadToken`의 `token` 필드는 `&str`이 아닌 `String`이다. `String::from(token)`은 토큰의 바이트를 새 힙 버퍼에 복사한다. 두 선택의 차이는 다음과 같다.

| 필드 타입 | 실패 시 비용 | 오류 값을 쓸 수 있는 기간 |
| --- | --- | --- |
| `token: String` | 토큰 길이만큼의 할당과 복사 | 제한 없음, 입력이 해제된 뒤에도 유효 |
| `token: &str` | 없음 | 입력 문자열이 살아 있고 변경되지 않는 동안만 |

`&str`을 고르면 `InputError`에 수명 매개변수가 붙고 오류 값이 입력 줄을 빌린 상태로 남는다. 오류를 받은 호출자는 그 오류를 쓰는 동안 입력을 변경하거나 버릴 수 없다. 오류 값은 호출 단계를 거슬러 올라가며 전달되는 일이 많다. 그래서 이 프로그램에서는 실패한 경우에만 드는 복사 비용을 치르고 오류가 토큰을 소유하게 했다.

확인 질문: `parse_line`이 토큰과 0부터 센 순번으로 `parse_token`을 부르고 그 결과에 `?`를 적용할 때 입력 `"10 x y"`에 대한 결과는 무엇인가? `y`는 결과에 어떤 영향을 주는가?

<details markdown="block">
<summary>해설</summary>

결과는 `Err(InputError::BadToken { index: 1, token: "x" })`다. 인덱스 1의 `x`에서 `?`가 오류를 반환하며 함수를 끝낸다.

`y`는 검사되지 않으므로 결과에 영향이 없다. 이 프로그램은 첫 번째 잘못된 토큰만 보고한다. 잘못된 토큰을 모두 모으려면 `?` 대신 `match`로 오류를 벡터에 쌓도록 구조를 바꿔야 한다.

</details>

## 7장. 완성 프로그램과 테스트
{:#ch7-program}

### 전체 코드
{:#ch7-code}

1장에서 만든 `token_sum` 프로젝트의 `src/main.rs`를 아래 내용으로 바꾼다. 외부 의존성은 없다.

실행 가능:

```rust
#[derive(Debug, PartialEq)]
struct Summary {
    count: usize,
    sum: i64,
    max: i32,
}

#[derive(Debug, PartialEq)]
enum InputError {
    Empty,
    BadToken { index: usize, token: String },
}

fn parse_token(index: usize, token: &str) -> Result<i32, InputError> {
    match token.parse::<i32>() {
        Ok(number) => Ok(number),
        Err(_) => Err(InputError::BadToken {
            index,
            token: String::from(token),
        }),
    }
}

fn parse_line(line: &str) -> Result<Vec<i32>, InputError> {
    let mut numbers = Vec::new();
    for (index, token) in line.split_whitespace().enumerate() {
        let number = parse_token(index, token)?;
        numbers.push(number);
    }
    Ok(numbers)
}

fn summarize(numbers: &[i32]) -> Option<Summary> {
    if numbers.is_empty() {
        return None;
    }

    let mut sum: i64 = 0;
    let mut max = numbers[0];
    for n in numbers {
        sum += i64::from(*n);
        if *n > max {
            max = *n;
        }
    }

    Some(Summary {
        count: numbers.len(),
        sum,
        max,
    })
}

fn run(line: &str) -> Result<Summary, InputError> {
    let numbers = parse_line(line)?;
    match summarize(&numbers) {
        Some(summary) => Ok(summary),
        None => Err(InputError::Empty),
    }
}

fn describe(error: &InputError) -> String {
    match error {
        InputError::Empty => String::from("no tokens"),
        InputError::BadToken { index, token } => {
            format!("index {index} token {token:?} is not an i32")
        }
    }
}

fn main() {
    let inputs = vec![
        String::from("10 20 30"),
        String::from("10 x 30"),
        String::from("   "),
    ];

    for line in &inputs {
        match run(line) {
            Ok(summary) => println!(
                "{line:?} -> count={}, sum={}, max={}",
                summary.count, summary.sum, summary.max
            ),
            Err(error) => println!("{line:?} -> error: {}", describe(&error)),
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn sums_valid_tokens() {
        assert_eq!(
            run("10 20 30"),
            Ok(Summary {
                count: 3,
                sum: 60,
                max: 30,
            })
        );
    }

    #[test]
    fn reports_first_bad_token() {
        assert_eq!(
            run("10 x 30"),
            Err(InputError::BadToken {
                index: 1,
                token: String::from("x"),
            })
        );
    }

    #[test]
    fn rejects_blank_input() {
        assert_eq!(run("   "), Err(InputError::Empty));
    }

    #[test]
    fn rejects_out_of_range_token() {
        assert_eq!(
            run("3000000000"),
            Err(InputError::BadToken {
                index: 0,
                token: String::from("3000000000"),
            })
        );
    }

    #[test]
    fn summarize_empty_slice_is_none() {
        assert_eq!(summarize(&[]), None);
    }
}
```

앞 장에서 설명하지 않은 표기는 두 가지다. `enumerate()`는 순회하는 값마다 0부터 시작하는 순번을 붙여 `(순번, 값)` 쌍을 내주고 `for (index, token) in ...`은 그 쌍을 두 변수로 나눠 받는다.<sup><a href="#source-21">[21]</a></sup> `#[derive(Debug, PartialEq)]`는 `{:?}` 출력과 `==` 비교에 필요한 코드를 컴파일러가 자동으로 만들게 하는 속성이며 테스트의 `assert_eq!`가 이 두 기능을 요구한다.<sup><a href="#source-16">[16]</a></sup>

### 실행과 기대 출력
{:#ch7-run}

프로젝트 디렉터리에서 다음 명령을 실행한다.

```sh
cargo +1.85.1 run
```

Cargo의 빌드 진행 메시지 뒤에 프로그램이 다음 세 줄을 출력한다.

```text
"10 20 30" -> count=3, sum=60, max=30
"10 x 30" -> error: index 1 token "x" is not an i32
"   " -> error: no tokens
```

### 정상 입력의 흐름
{:#ch7-normal-trace}

첫 번째 입력 `"10 20 30"`이 각 함수를 통과하는 과정을 소유권 중심으로 따라간다.

| 단계 | 일어나는 일 | 새로 생긴 값의 소유자 | 빌린 것 |
| --- | --- | --- | --- |
| 1 | `main`이 `inputs` 벡터를 만든다 | `main` (세 `String` 포함) | 없음 |
| 2 | `for line in &inputs`가 벡터를 빌려 순회한다 | 없음 | `line`이 첫 `String`을 가리킴 |
| 3 | `run(line)`이 `line`을 `&str`로 받는다 | 없음 | 입력 버퍼 |
| 4 | `parse_line`이 토큰 `10`, `20`, `30`을 차례로 얻는다 | 없음 | 각 토큰이 입력 버퍼의 일부를 가리킴 |
| 5 | `parse_token`이 토큰마다 `Ok(i32)`를 반환한다 | `parse_line`의 `numbers` | 없음, `i32`는 독립된 값 |
| 6 | `parse_line`이 `Ok(numbers)`를 반환한다 | `run`의 `numbers`로 이동 | 없음 |
| 7 | `summarize(&numbers)`가 `Some(Summary)`를 반환한다 | `run`의 `summary` | 호출 동안만 `numbers` |
| 8 | `run`이 `Ok(summary)`를 반환하고 끝난다 | `main`으로 이동 | 없음, `numbers`는 여기서 해제 |
| 9 | `main`이 필드를 출력하고 갈래가 끝난다 | 없음 | `summary`는 여기서 해제 |

정상 입력을 처리하는 `run` 안에서 새로 할당되는 버퍼는 숫자 벡터의 버퍼다. 입력 버퍼는 `main`에서 이미 만들었다. 토큰은 입력 버퍼를 가리키는 슬라이스로만 존재하고 복사되지 않는다. `run`이 끝나는 8단계에서 입력을 빌린 참조는 하나도 남지 않으므로 반환된 `Summary`는 입력과 무관하게 쓸 수 있다.

함수 시그니처만 모아 보면 이 구조가 드러난다.

| 함수 | 받는 것 | 돌려주는 것 | 뜻 |
| --- | --- | --- | --- |
| `parse_token` | `&str` | `Result<i32, InputError>` | 토큰을 읽기만 하고 독립된 값을 만든다 |
| `parse_line` | `&str` | `Result<Vec<i32>, InputError>` | 줄을 읽기만 하고 숫자 벡터의 소유권을 넘긴다 |
| `summarize` | `&[i32]` | `Option<Summary>` | 숫자를 읽기만 하고 요약이 없을 수 있다 |
| `run` | `&str` | `Result<Summary, InputError>` | 입력의 소유권은 호출자에게 남는다 |
| `describe` | `&InputError` | `String` | 오류를 읽기만 하고 새 메시지를 만든다 |

모든 함수가 입력을 빌려서 읽고 새로 만든 값은 소유권째로 반환한다. `&mut`를 받는 함수가 하나도 없으므로 어떤 함수도 호출자의 데이터를 바꾸지 않는다. 변경은 각 함수의 지역 변수 `numbers`, `sum`, `max` 안에서만 일어난다.

### 조건을 바꾼 흐름
{:#ch7-failure-trace}

두 번째 입력 `"10 x 30"`은 4단계까지 같고 그 뒤가 달라진다.

1. `parse_token(0, "10")`이 `Ok(10)`을 반환하고 `numbers`는 `[10]`이 된다.
2. `parse_token(1, "x")`에서 `parse`가 실패한다. `x`의 1바이트를 새 `String`에 복사해 `Err(BadToken { index: 1, token: "x" })`을 반환한다.
3. `parse_line`의 `?`가 이 `Err`을 반환하며 함수를 끝낸다. `numbers`의 `[10]`은 해제되고 토큰 `30`은 검사되지 않는다.
4. `run`의 `?`가 같은 `Err`을 다시 반환한다. `summarize`는 호출되지 않는다.
5. `main`의 `Err(error)` 갈래가 오류 값을 소유한다. `describe(&error)`가 메시지를 만들고 갈래가 끝나면 `error`와 그 안의 `String`이 해제된다.

오류는 `parse_token`에서 만들어져 두 번의 `?`를 거쳐 `main`에서 처리된다. 중간 함수들은 오류를 해석하지 않고 전달만 한다. 출력 형식을 정하는 코드는 `main`과 `describe`에만 있다.

세 번째 입력 `"   "`은 실패하는 위치가 다르다. `split_whitespace`는 공백뿐인 문자열에서 아무 토큰도 내주지 않는다.<sup><a href="#source-8">[8]</a></sup> 반복문이 한 번도 돌지 않아 `parse_line`은 `Ok`에 빈 벡터를 담아 반환한다. 이어서 `summarize`가 `None`을 반환하고 `run`의 `match`가 이를 `Err(InputError::Empty)`로 바꾼다.

### 테스트
{:#ch7-tests}

다음 명령으로 테스트를 실행한다.

```sh
cargo +1.85.1 test
```

`cargo test`는 `#[test]`가 붙은 함수들을 실행하는 별도의 실행 파일을 빌드하고 함수별 통과 여부를 보고한다.<sup><a href="#source-16">[16]</a></sup> 출력에는 `running 5 tests`와 테스트별 `ok` 줄이 나타난다. 요약 줄은 `test result: ok. 5 passed; 0 failed`로 시작한다.

`#[cfg(test)]`가 붙은 `tests` 모듈은 일반적인 `cargo build`에는 포함되지 않고 `cargo test`로 테스트용 빌드를 할 때 포함된다.<sup><a href="#source-19">[19]</a></sup> `use super::*;`는 바깥 모듈의 함수와 타입을 테스트 모듈 안으로 가져온다.<sup><a href="#source-16">[16]</a></sup> `assert_eq!`는 두 값이 같지 않으면 panic을 일으키고, 테스트 함수가 panic하면 그 테스트는 실패로 기록된다. 실패하면 두 값이 디버그 형식으로 출력된다.<sup><a href="#source-16">[16]</a></sup>

테스트에서는 `run("10 20 30")`처럼 문자열 리터럴을 바로 넘긴다. `run`이 `&str`을 받도록 설계했기 때문에 `main`의 `&String`과 테스트의 리터럴이 같은 함수를 호출할 수 있다. 다섯 테스트는 정상 입력, 잘못된 토큰, 공백뿐인 입력, 범위를 넘는 숫자, 빈 슬라이스를 각각 확인한다.

### 보장하는 것과 보장하지 않는 것
{:#ch7-guarantees}

이 프로그램이 컴파일된다는 사실로부터 다음을 알 수 있다.

- 입력 문자열, 숫자 벡터, 오류 안의 문자열은 각각 정확히 한 번 해제된다. 정상 경로와 조기 반환 경로 모두 같다.
- 해제된 입력 버퍼를 가리키는 토큰 슬라이스는 존재하지 않는다. 토큰은 `parse_line` 밖으로 나가지 않는다.
- 호출자는 `Result`와 `Option`의 실패 경우를 다루지 않고는 `Summary`를 꺼낼 수 없다. `InputError`의 배리언트를 빠뜨린 `match`는 컴파일되지 않는다.

컴파일러가 확인하지 않는 것도 있다.

- 계산의 정확성: `max`를 구하는 비교의 방향이 틀려도 컴파일된다. 이 부분은 테스트가 확인한다.
- 인덱싱과 슬라이싱의 범위: `numbers[0]`은 빈 슬라이스에서 panic을 일으킨다. `summarize`는 바로 앞의 `is_empty` 검사로 이를 피하며 이 검사를 지워도 컴파일은 된다.
- 산술 연산의 범위: 소유권 규칙은 산술 결과가 타입의 범위에 들어가는지 검사하지 않는다. 합계까지 `i32`로 계산하면 `2000000000 2000000000` 두 토큰만으로 범위를 넘는다. Cargo 기본 설정에서 이런 덧셈은 개발 빌드에서 panic을 일으키고, 릴리스 빌드에서는 검사를 하지 않아 값이 반대쪽 범위로 돌아간다. 합계를 `i64`에 담으면 범위는 크게 넓어지지만 오버플로 자체가 불가능해지는 것은 아니다.<sup><a href="#source-17">[17]</a></sup>
- 요구사항과의 일치: `+5`를 숫자로 받을지, 잘못된 토큰을 전부 보고할지 같은 결정은 타입 검사의 대상이 아니다.

컴파일러는 메모리의 유효성과 경우 처리의 누락을 검사하고, 값이 맞는지는 테스트로 확인한다. 이 문서의 프로그램은 실패를 타입으로 표현하여 컴파일러가 확인해 주는 범위를 넓혔다.

### 다음에 다룰 범위
{:#ch7-next}

이 문서는 하나의 파일과 표준 라이브러리만으로 만들 수 있는 범위를 다뤘다. `?`의 자동 오류 변환을 쓰려면 trait 구현이 필요하고 `Summary<'a>`처럼 참조를 담는 구조체는 수명 매개변수 선언이 필요하다. 제네릭 함수, 모듈 분리, 표준 입력 읽기, 반복자 메서드 체인도 같은 소유권 규칙 위에 놓이며 후속 문서의 범위다.

## 출처
{:#sources}

Rust 1.85.1에 고정된 공식 문서다. 각 항목에 근거로 사용한 절을 적었다.

1. <a id="source-1"></a>The Rust Programming Language, [Hello, Cargo!](https://doc.rust-lang.org/1.85.1/book/ch01-03-hello-cargo.html). Creating a Project with Cargo, Building and Running a Cargo Project 절.
2. <a id="source-2"></a>The Rust Edition Guide, [Rust 2024](https://doc.rust-lang.org/1.85.1/edition-guide/rust-2024/index.html). 릴리스 버전 정보.
3. <a id="source-3"></a>The Rust Programming Language, [Variables and Mutability](https://doc.rust-lang.org/1.85.1/book/ch03-01-variables-and-mutability.html). 불변 기본값과 `mut`, E0384 예시.
4. <a id="source-4"></a>The Rust Programming Language, [Functions](https://doc.rust-lang.org/1.85.1/book/ch03-03-how-functions-work.html). Parameters, Statements and Expressions, Functions with Return Values 절.
5. <a id="source-5"></a>The Rust Programming Language, [What Is Ownership?](https://doc.rust-lang.org/1.85.1/book/ch04-01-what-is-ownership.html). Ownership Rules, Memory and Allocation, Variables and Data Interacting with Move, Scope and Assignment, Stack-Only Data: Copy, Ownership and Functions, Return Values and Scope 절.
6. <a id="source-6"></a>The Rust Programming Language, [References and Borrowing](https://doc.rust-lang.org/1.85.1/book/ch04-02-references-and-borrowing.html). Mutable References, Dangling References, The Rules of References 절.
7. <a id="source-7"></a>The Rust Programming Language, [The Slice Type](https://doc.rust-lang.org/1.85.1/book/ch04-03-slices.html). String Slices, String Literals as Slices, String Slices as Parameters, Other Slices 절.
8. <a id="source-8"></a>The Rust Standard Library, [Primitive Type str](https://doc.rust-lang.org/1.85.1/std/primitive.str.html). Representation, Invariant 절과 `len`, `is_char_boundary`, `as_bytes`, `get`, `chars`, `split_whitespace`, `parse` 메서드.
9. <a id="source-9"></a>The Rust Programming Language, [Validating References with Lifetimes](https://doc.rust-lang.org/1.85.1/book/ch10-03-lifetime-syntax.html). The Borrow Checker, Lifetime Annotations in Function Signatures, Thinking in Terms of Lifetimes, Lifetime Annotations in Struct Definitions, Lifetime Elision, The Static Lifetime 절.
10. <a id="source-10"></a>The Rust Programming Language, [Storing Lists of Values with Vectors](https://doc.rust-lang.org/1.85.1/book/ch08-01-vectors.html). Updating a Vector, Reading Elements of Vectors, Iterating Over the Values in a Vector, Dropping a Vector Drops Its Elements 절.
11. <a id="source-11"></a>The Rust Programming Language, [Defining and Instantiating Structs](https://doc.rust-lang.org/1.85.1/book/ch05-01-defining-structs.html). 구조체 정의와 인스턴스 생성, Using the Field Init Shorthand, Ownership of Struct Data 절.
12. <a id="source-12"></a>The Rust Programming Language, [Defining an Enum](https://doc.rust-lang.org/1.85.1/book/ch06-01-defining-an-enum.html). Enum Values, The Option Enum and Its Advantages Over Null Values 절.
13. <a id="source-13"></a>The Rust Programming Language, [The match Control Flow Construct](https://doc.rust-lang.org/1.85.1/book/ch06-02-match.html). Patterns That Bind to Values, Matching with Option, Matches Are Exhaustive, Catch-all Patterns and the _ Placeholder 절.
14. <a id="source-14"></a>The Rust Programming Language, [Recoverable Errors with Result](https://doc.rust-lang.org/1.85.1/book/ch09-02-recoverable-errors-with-result.html). Propagating Errors, A Shortcut for Propagating Errors: the ? Operator, Where The ? Operator Can Be Used 절.
15. <a id="source-15"></a>The Rust Standard Library, [Struct ParseIntError](https://doc.rust-lang.org/1.85.1/std/num/struct.ParseIntError.html). Potential causes 절과 `kind` 메서드.
16. <a id="source-16"></a>The Rust Programming Language, [How to Write Tests](https://doc.rust-lang.org/1.85.1/book/ch11-01-writing-tests.html). The Anatomy of a Test Function, Testing Equality with the assert_eq! and assert_ne! Macros 절.
17. <a id="source-17"></a>The Rust Programming Language, [Data Types: Integer Overflow](https://doc.rust-lang.org/1.85.1/book/ch03-02-data-types.html#integer-overflow).
18. <a id="source-18"></a>The Rust Standard Library, [Deref: Deref coercion](https://doc.rust-lang.org/1.85.1/std/ops/trait.Deref.html#deref-coercion).
19. <a id="source-19"></a>The Rust Programming Language, [Test Organization: The Tests Module and `#[cfg(test)]`](https://doc.rust-lang.org/1.85.1/book/ch11-03-test-organization.html#the-tests-module-and-cfgtest).
20. <a id="source-20"></a>The Rust Programming Language, [Interior Mutability](https://doc.rust-lang.org/1.85.1/book/ch15-05-interior-mutability.html).
21. <a id="source-21"></a>The Rust Standard Library, [`Iterator::enumerate`](https://doc.rust-lang.org/1.85.1/std/iter/trait.Iterator.html#method.enumerate).
