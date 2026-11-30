# 2026-11-28 Android 15 구현 검수

이전 구현 검수 기록입니다. 기준은 `docs@a6940b8`, `frontend@2b3aac2`와 `backend@622ee17`의 변경 작업 트리입니다. Android 15/API 35(`emulator-5554`)에 개발 로그인·별도 패키지·루프백 HTTPS를 사용한 x86_64 release 검수 APK를 설치했습니다. [실행 입력과 SHA-256](run.json)에 파일·APK 해시를 기록했습니다.

| 항목 | 확인 범위 |
| --- | --- |
| F01 | Google 공급자 설정 [켜짐](login-providers-enabled.png)·[꺼짐](login-google-disabled.png) 모두 카카오 버튼만 표시. [기존 Google 연결](identities-existing-google.png)은 계정 정보에서 유지. 실제 OAuth 미확인. |
| F03·F21 | [내 모임](home-retention.png)에 1명과 혼자 이용 안내, 당일·1일 전·7일 전 보관 알림이 표시됩니다. 5일 전 알림은 표시되지 않았습니다. |
| F09 | 대역 카카오 요청은 1회였습니다. 한 글자 `a`는 200, `ab`는 서버에 배정한 일 한도 1회 소진으로 429였습니다. `abc` 입력은 자동 호출하지 않았습니다. [API 요청](장소%20검색%20요청.txt) · [대역 호출](카카오%20대역%20호출.txt) · [중단 화면](place-quota.png) |
| F09 직접 등록 | 한도 중단 중 주소와 좌표가 없는 장소를 저장하고 화면과 DB에서 확인했습니다. [저장 화면](place-direct-saved.png) · [DB 확인](place-direct-db.txt) |

카카오 공급자의 429 차단과 운영 확인 뒤 재개는 당시 서버 통합 테스트로 확인했습니다. 카카오 실제 쿼터와 지도 SDK, 물리 단말, TalkBack 및 staging 수락 검수는 미확인입니다.
