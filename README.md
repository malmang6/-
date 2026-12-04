# 두근두근 사다리타기 게임 (Flask)

참여자 인원수(2~12명)와 이름, 결과 항목을 입력해 사다리타기를 진행하고, 최종 결정 시 팝업창과 함께 팡파레 일러스트·콘페티·음향 효과를 보여주는 Flask 웹 애플리케이션입니다.

## 주요 기능
- 참여자 인원수 조절 (2~12명) 및 참여자/결과 항목 자유 입력
- 빠른 결과 채우기 프리셋(1명 당첨, 커피 내기, 순위 정하기) 및 결과 섞기
- 일대일 매칭을 보장하는 Python 사다리 생성 및 경로 추적 API (`/api/generate`)
- 개별 출발 및 전체 동시 출발 캔버스 애니메이션
- 최종 결정 시 결과 팝업 + 팡파레 이미지 + 콘페티 폭죽 + 팡파레 음향 효과

## 로컬(VS Code) 실행 방법
```powershell
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
python app.py
```
브라우저에서 `http://127.0.0.1:5000`으로 접속합니다. (VS Code에서는 `F5`로 바로 디버그/실행할 수 있습니다.)

## GitHub & Vercel 배포 방법
Vercel은 루트 `app.py`의 Flask 인스턴스(`app`)와 `requirements.txt`, `templates/`, `static/` 구조를 별도 설정 없이(Zero Configuration) 자동 인식해 배포합니다.

1. GitHub 새 저장소를 생성한 뒤 코드를 푸시합니다.
2. [Vercel](https://vercel.com)에 로그인하고 **Add New... > Project**에서 해당 GitHub 저장소를 선택합니다.
3. **Framework Preset**이 Flask/Python으로 감지되면 그대로 **Deploy**를 클릭합니다.
