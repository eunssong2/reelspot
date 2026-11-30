# 세부 구현 Android 15 검수

2026-11-30 · Android 15/API 35 · ADB `emulator-5554`, ADB 포트 5555 · 검수 앱 `kr.atthatplace.app.docsqa`.

최신 검수 APK와 기기 설치 파일의 SHA256은 `2f09c24e0a7c1281d530b0e79e1f5087f5d6f066e8a6bc87a357c83f3e5fa27d`로 일치합니다. 앱은 제품 작업 트리 소스를 사용했고 검수 빌드에는 개발 로그인 조건과 격리 HTTPS·패키지 설정을 적용했습니다. 스티커·글꼴과 첫 분할 교환은 첫 검수 APK `463317bb29bbe70e1bd20faab8833fbcd663b2f1cde8a9b641a703251de0372d`로도 확인했습니다. 초대·재시도는 중간 검수 APK `8d0fa8c2ac4acde0790af03fee769d14df5105b82a334e2b6ec5fc68dd9c885b`로 확인했습니다. 최종 빌드에는 영상이 칸 드래그를 가로채지 않게 하고 첫 재생 프레임 전까지 표지를 보존하는 변경을 적용했습니다. API와 렌더 워커는 backend 작업 트리를 새로 시작해 격리 DB `atp_prototype_device`와 전용 저장소를 사용했습니다. [소스 SHA256](소스%20SHA256.json)

| 시나리오 | 확인 | 근거 |
| --- | --- | --- |
| 분할 칸 교환 | 사선 폴라로이드에서 1번 칸 사진을 2번 칸으로 끌었습니다. 영상 재생 표식이 2번에서 1번으로 옮겨지고 되돌리기가 활성화됐습니다. 최종 APK에서도 동영상 칸에서 시작해 되돌리기가 활성화되는 것을 확인했습니다. | [사진 칸 교환 전](split-before.png) · [사진 칸 교환 후](split-after.png) · [최종 APK 교환 전](final-video-swap-before.png) · [최종 APK 교환 후](final-video-swap-after.png) |
| 스티커 | 1/3개 시트에서 꽃을 추가했습니다. 기존 스티커와 다른 위치에 놓였으며 옮기기 모드가 활성화됐습니다. 작게를 누르니 72px로 바뀌었습니다. | [시트](sticker-grid.png) · [자동 배치](sticker-placed.png) · [크기](sticker-size.png) |
| 글씨체 | 네 묶음 중 명조를 열어 옛 명조를 골랐습니다. 같은 문구의 현재 기본 고딕과 바꾼 뒤 옛 명조를 비교했습니다. | [전후 비교](font-compare.png) |
| 제목과 실제 출력 | 앱에서 4초 액자 제목을 골랐습니다. 최종 APK로 다시 출력한 7.008초 H.264/AAC MP4 프레임의 이중 액자, `DAY 1`, `월요일`을 확인했습니다. 갤러리와 서버 파일의 해시는 같습니다. | [제목 설정](title-design.png) · [갤러리 저장](gallery-saved.png) · [추출 프레임](mp4-title.png) · [길이와 코덱](mp4-ffprobe.json) · [MP4 해시](mp4-sha256.txt) |
| 초대 | 잘못된 코드를 확인한 뒤 지우니 입력·오류가 함께 사라졌습니다. 공유 시트가 열린 동안 격리 DB의 확인 횟수를 1회 변경했고, 시트를 닫자 0회에서 1회로 갱신됐습니다. | [초대 확인 오류](invite-before.png) · [지운 뒤](invite-cleared.png) · [공유 시트 전](invite-share-before.png) · [복귀 뒤](invite-share-after.png) |
| 브이로그 영상 재시도 | 에뮬레이터의 격리 서버 연결을 잠시 끊고 편집 화면을 열었습니다. 영상 칸의 다시 시도를 확인했습니다. 연결을 복구하고 버튼을 누르자 오류가 사라지고 영상 칸이 다시 준비됐습니다. | [연결 실패](clip-retry-error.png) · [복구](clip-retry-recovered.png) |

앱 단위 45건, 화면 흐름 123건, 격리 서버 통합 133건이 모두 통과했습니다. 앱 자동화는 A의 자막 복사 뒤 B에 한 후속 편집을 보존하고 C만 원복하는 경로를 확인했습니다. 서버 통합은 제목 12종 출력과 1초 장면의 장소 라벨이 끝나기 전에 흐려진 실제 MP4를 확인했습니다.

실제 카카오 인증, 별도 실기기의 TalkBack과 staging 수락 검수는 미확인입니다.
