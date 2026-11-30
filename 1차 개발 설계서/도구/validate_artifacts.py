"""생성된 설계 산출물의 연결·파일무결성·편집가능구조 검사. 앱 기능 테스트가 아니다."""
from pathlib import Path
import json,hashlib,re,zipfile,sys
from urllib.parse import unquote,urlsplit
from html.parser import HTMLParser
from xml.etree import ElementTree as ET
from docx import Document
from pptx import Presentation
import openpyxl,pymupdf
from openapi_spec_validator import validate
from design_model import ROOT,SCREENS,APIS,QA,PROTOTYPE_COMMIT
from physical_model import TABLES as PHYSICAL_TABLES

class Links(HTMLParser):
    def __init__(self):super().__init__();self.links=[]
    def handle_starttag(self,tag,attrs):
        for k,v in attrs:
            if k in ['src','href']:self.links.append(v)

def main():
    checks=[];errors=[]
    def check(name,ok,detail):
        checks.append({'check':name,'passed':bool(ok),'detail':detail})
        if not ok:errors.append(name)
    spec=json.loads((ROOT/'부록/openapi.json').read_text());validate(spec)
    ops=[v['operationId'] for path in spec['paths'].values() for v in path.values()]
    check('OpenAPI3.1 스키마와 operation 고유성',len(ops)==len(set(ops))==len(APIS),len(ops))
    required={f'F{i:02}' for i in range(1,31)}
    invitation_ops=[v for path in spec['paths'].values() for v in path.values() if v.get('operationId') in ['invitesList','inviteCreate','inviteRevoke']]
    invitation_ui=next(s for s in SCREENS if s['id']=='UI23')
    check('초대 관리 3개 API는 모든 현재 참여자',len(invitation_ops)==3 and all(v.get('x-required-role')=='member' and '권한: member.' in v['description'] for v in invitation_ops),[v['operationId'] for v in invitation_ops])
    check('초대 UI와 현재 참여 권한 연결','모든 현재 참여자' in invitation_ui['role'],invitation_ui['role'])
    check('30개 기능의 UI 연결',required<=set(f for s in SCREENS for f in s['features']),len(required))
    api_features=set(f for a in APIS for f in a['features'])
    check('서버 기능의 API 연결과 로컬 촬영 경계',(required-{'F12'})<=api_features,{'server_features':len(required-{'F12'}),'F30':'backend@622ee17 기반 서버 렌더 API 5개','F12':'Android 카메라 로컬 처리. 후보 사용 뒤 F14/F15 접수·전송 연결'})
    check('화면 API 참조',all(set(s['api'])<=set(ops) for s in SCREENS),len(SCREENS))
    basis=json.loads((ROOT/'기준/기준선.json').read_text())
    check('패키지 내부 기능명세 SHA256',hashlib.sha256((ROOT/'기준/기능명세서.md').read_bytes()).hexdigest()==basis['sha256'],basis['sha256'])
    op=spec['components']['schemas']['Operation']
    check('업무 결과 키 operationId 통일','operationId' in op['required'] and 'id' not in op['properties'],op['required'])
    wire=spec['paths']['/upload-tasks/{taskId}/content']
    check('HEAD/PATCH 전송 계약', 'requestBody' not in wire['head'] and '204' in wire['head']['responses'] and 'application/offset+octet-stream' in wire['patch']['requestBody']['content'],list(wire))
    contract=json.loads((ROOT/'부록/계약예제/검증결과.json').read_text())
    canonical=hashlib.sha256(json.dumps(spec,sort_keys=True,ensure_ascii=False).encode()).hexdigest()
    check('현재 OpenAPI 예제 검증 결과',contract['passed'] and contract['openapi_canonical_sha256']==canonical,len(contract['checks']))
    db=json.loads((ROOT/'부록/DB/검증결과.json').read_text())
    check('현재 DDL의 실제 DB 검증 결과',db['passed'] and db['ddl_sha256']==hashlib.sha256((ROOT/'부록/DB/001_initial.sql').read_bytes()).hexdigest(),{'checks':len(db['checks']),'database':db['database']})
    actual=json.loads((ROOT/'부록/DB/실제 컬럼 사전.json').read_text())
    actual_set={(c['table_name'],c['column_name']) for c in actual}
    expected_set={(n,c[0]) for n,t in PHYSICAL_TABLES.items() for c in t['columns']}
    check('컬럼 사전과 실제 DB 컬럼 일치',actual_set==expected_set,{'tables':len(PHYSICAL_TABLES),'columns':len(actual_set)})
    isolated=json.loads((ROOT/'부록/독립 패키지 검증.json').read_text())
    check('상위 원본과 DayLog 없는 패키지 재생성',isolated['passed'],isolated)
    qa_count=sum(map(len,QA.values()))
    check(f'{qa_count}개 기능 검수 시나리오',set(QA)==required and all(len(v)>=4 for v in QA.values()),qa_count)
    svg_paths=list((ROOT/'UI/SVG').glob('*.svg'))
    from prototype_ui import load_source, load_overview
    prototype=load_source(); overview=load_overview()
    ov_primary={}
    for img in overview['images']:ov_primary.setdefault(img['ui'],img)
    for shot in prototype['screens']:
        if shot.get('commit',prototype['commit']) != prototype['commit'] and shot['ui']: ov_primary.pop(shot['ui'],None)
    from qa_20261110 import REVISED_UI, COMMIT
    for ui in REVISED_UI:ov_primary.pop(ui,None)
    applied=json.loads((ROOT/'UI/화면 반영.json').read_text())
    replaced=set(applied['replaced_ui'])
    check('프로토타입 출처와 캡처 무결성',len(prototype['screens'])==applied['captures'] and
          prototype['commit']==applied['source_commit'] and
          overview['commit']==applied['overview_commit'] and len(overview['images'])==applied['overview_images'] and
          replaced=={s['ui'] for s in prototype['screens'] if s['ui']}|set(ov_primary),
          {'commit':prototype['commit'],'overview':overview['commit'],'captures':len(prototype['screens']),'overview_images':len(overview['images']),'replaced':sorted(replaced)})
    vlog=json.loads((ROOT/'UI/브이로그/출처.json').read_text())
    check('브이로그 검토 소스 SHA256',all(hashlib.sha256((ROOT/'UI/브이로그/소스'/x['path']).read_bytes()).hexdigest()==x['sha256'] for x in vlog['sources']),vlog['commit'])
    edit_root=ROOT/'UI/브이로그/편집설정'
    edit=json.loads((edit_root/'출처.json').read_text())
    observations=json.loads((edit_root/'실행결과.json').read_text())
    check('편집 설정 변경 소스 SHA256',all(hashlib.sha256((edit_root/'소스'/x['path']).read_bytes()).hexdigest()==x['sha256'] for x in edit['sources']),edit['commit'])
    check('UI45 최신 캡처와 기준 커밋',applied['current_commit']==edit['commit']==observations['commit'] and any(s.get('superseded_by')=='UI45' and s.get('commit')==edit['commit'] for s in prototype['screens']),edit['commit'])
    check('편집 설정 웹 관찰 기록',bool(observations['checks']) and all(c['passed'] for c in observations['checks']),len(observations['checks']))
    from vlog_revision import DEFECTS, QUESTIONS
    check('VB05와 Q22 추적',any(x['id']=='VB05' and 19 in x['tests'] for x in DEFECTS) and any(x[0]=='Q22' for x in QUESTIONS),'VB05→TC-F30-19 / Q22→18,20')
    feedback=json.loads((edit_root/'피드백검토/실행결과.json').read_text())
    check('웹 축소 측정 조건과 최신 VB01 근거',feedback['commit']==edit['commit'] and feedback['VB01']['reproduced'] and [(x['width'],x['viewportHeight'],x['assumedKeyboardHeight']) for x in feedback['sizes']]==[(390,844,0),(360,640,0),(390,544,300),(360,500,300)],'웹 재현 범위만 확인; Android/실기기 합격 아님')
    android=json.loads((edit_root/'Android15/실행결과.json').read_text())
    check('Android15 관찰 근거 무결성과 범위',android['commit']==edit['commit'] and android['keyboard']['reproduced'] and android['talkback']['status']=='미확인' and all(hashlib.sha256((edit_root/'Android15'/e['path']).read_bytes()).hexdigest()==e['sha256'] for e in android['evidence']),'Expo Go 입력 가림 관찰 / TalkBack 미확인 / 실기기 검수 별도')
    check('이전 UI45 캡처 대체 표시',next(x for x in prototype['screens'] if x['id']=='VLOG-EDIT').get('superseded_by')=='UI45','원본 캡처 보존 + 이전 화면 표시')
    check('브이로그 11단계와 확인항목 추적',len([x for x in SCREENS if 'UI39'<=x['id']<='UI49'])==11 and len(QA['F30'])==23,'F30 / UI39~49 / TC-F30-01~23')
    check('최신 요구 커밋과 장소 수정 화면',applied['requirements_commit']==PROTOTYPE_COMMIT and {'UI50','UI51'}<={x['id'] for x in SCREENS},PROTOTYPE_COMMIT)
    svg_ok=True
    for p in svg_paths:
        el=ET.parse(p)
        images=[x for x in el.iter() if x.tag.endswith('image')]
        if p.name.split('_')[0] in replaced:
            import base64
            ui=p.name.split('_')[0]
            # 전체 화면 정리(최우선)가 있으면 그 대표 이미지, 없으면 이전 실행 캡처와 같아야 한다.
            expected=ov_primary[ui]['sha256'] if ui in ov_primary else next(s for s in prototype['screens'] if s['ui']==ui)['sha256']
            if len(images)!=1 or hashlib.sha256(base64.b64decode(images[0].get('href','').split(',')[-1])).hexdigest()!=expected:svg_ok=False
        elif images or not any(x.tag.endswith('text') for x in el.iter()):svg_ok=False
    check(f'{len(SCREENS)}개 SVG의 화면 출처별 구조',len(svg_paths)==len(SCREENS) and svg_ok,
          {'prototype_raster':len(replaced),'editable_vector':len(SCREENS)-len(replaced)})
    issues=json.loads((ROOT/'부록/SVG 레이아웃 검사.json').read_text())
    check('SVG 텍스트 화면경계',len(issues)==0,issues)
    prs=Presentation(ROOT/'UI/05 UI 설계.pptx');layout_issues=[];native=[];capture_slides=[]
    for slide in prs.slides:
        texts='\n'.join(sh.text for sh in slide.shapes if sh.has_text_frame and sh.text.strip())
        for s in SCREENS:
            if texts.startswith(s['id']+'  '):
                if s['id'] in replaced:
                    capture_slides.append((s['id'],any(sh.shape_type==13 for sh in slide.shapes)))
                else:native.append((s['id'],sum(1 for sh in slide.shapes if sh.has_text_frame)))
        for sh in slide.shapes:
            if min(sh.left,sh.top)<-1000 or sh.left+sh.width>prs.slide_width+1000 or sh.top+sh.height>prs.slide_height+1000:
                layout_issues.append({'slide':len(layout_issues),'shape':sh.name})
    check('PPTX 명세 기반 화면의 네이티브 텍스트',len(native)==len(SCREENS)-len(replaced) and all(n>=10 for _,n in native),native)
    check('PPTX 브랜치 대응 화면의 캡처 이미지',len(capture_slides)==len(replaced) and all(ok for _,ok in capture_slides),capture_slides)
    check('PPTX 기본·상세·상태 화면 수',len(prs.slides)==applied['pptx_slides'],len(prs.slides))
    ppt_images={hashlib.sha256(sh.image.blob).hexdigest() for slide in prs.slides for sh in slide.shapes if sh.shape_type==13}
    check('PPTX 캡처 전체의 원본 이미지 포함',all(s['sha256'] in ppt_images for s in prototype['screens']+overview['images']),len(prototype['screens'])+len(overview['images']))
    check('PPTX 도형 슬라이드 경계',not layout_issues,layout_issues)
    documents=list(ROOT.glob('*.docx'))+list((ROOT/'근거').glob('*.docx'))
    for p in documents:
        with zipfile.ZipFile(p) as z:assert z.testzip() is None
        d=Document(p);check('Word 열기 '+p.stem,len(d.paragraphs)>8,{'paragraphs':len(d.paragraphs),'tables':len(d.tables)})
    workbooks=list(ROOT.glob('*.xlsx'))+list((ROOT/'UI').glob('*.xlsx'))+list((ROOT/'부록/DB').glob('*.xlsx'))
    for p in workbooks:
        w=openpyxl.load_workbook(p,data_only=False);check('Excel 열기 '+p.stem,len(w.sheetnames)>2,w.sheetnames)
    w=openpyxl.load_workbook(ROOT/'06 검수 및 추적.xlsx')
    audit_source = [
        tuple(value.strip().replace('`', '') for value in line.strip('|').split('|'))
        for line in (ROOT / '15 프로토타입 전수 대조.md').read_text().splitlines()
        if line.startswith('| 대조-')
    ]
    audit_sheet = list(w['프로토타입 상세대조'].values)[1:]
    check('프로토타입 전수 대조와 검수표 내용 일치',
          bool(audit_source) and audit_source == audit_sheet and
          len({row[0] for row in audit_sheet}) == len(audit_sheet), len(audit_sheet))
    functional={r[0].value:r for r in list(w['기능검수'].rows)[1:]}
    check('staging 미실행과 정책 결정 대기 구분',
          set(r[8].value for r in functional.values())=={'미실행','결정 대기'} and
          functional['TC-F26-01'][8].value=='결정 대기',qa_count)
    evidence={r[0].value:r for name in ('11월27일 Android15', '후속 Android15')
              for r in list(w[name].rows)[1:]}
    check('제품 Android 근거와 기능검수 상호 참조',
          all(tc in functional and row[5].hyperlink and row[5].hyperlink.location and
              evidence_id in (functional[tc][10].value or '') and functional[tc][10].hyperlink and functional[tc][10].hyperlink.location
              for evidence_id,row in evidence.items() for tc in (row[5].value or '').split(', ') if tc)
          and 'A15-01' in functional['TC-F06-03'][10].value
          and 'A15-07' in functional['TC-F30-22'][10].value
          and all(ref in functional[tc][10].value for tc,ref in [('TC-F06-06','A15-18'),('TC-F07-05','A15-19'),('TC-F30-23','A15-20')]),
          {'Android 근거':len(evidence),'기능검수':len(functional)})
    login_followups=[row for row in w['보완개발순서'].values if row[1] and 'D36' in row[1]]
    check('D36 앱 수정과 Google 공급자별 검수 추적',
          len(login_followups)==1 and '격리 검수 확인' in login_followups[0][1]
          and all(text in login_followups[0][3] for text in ['TC-F01-01','Google 공급자','staging은 미실행'])
          and functional['TC-F01-01'][8].value=='미실행'
          and all(text in evidence['A15-12'][4].value for text in ['11월 27일 격리 APK','미확인','A15-13'])
          and 'A15-13' in functional['TC-F01-01'][10].value
          and 'A15-16' in functional['TC-F09-07'][10].value
          and 'D36 앱 수정 대기' not in evidence['A15-12'][4].value,
          'D36·TC-F01-01·A15-12/13, F09·A15-16')
    check('VB03·VB04 제품 검수의 완료 해제와 실행 상태',
          all(t in functional['TC-F30-16'][5].value for t in ['완료 표시를 해제','자동 테스트'])
          and functional['TC-F30-16'][8].value=='미실행'
          and 'A15-17' in functional['TC-F30-16'][10].value, 'TC-F30-16·A15-17')
    requests=list(w['11월3일요청'].values)[1:]
    vlog=next(r for r in w['요구사항추적'].values if r[0]=='F30')
    check('C01~C13 현행 상태 및 F03/F30 추적',
          len(requests)==13 and all('반영 대기' not in r[-1] and '렌더/저장 대기' not in r[-1] for r in requests)
          and '요약 우선순위' not in functional['TC-F03-03'][5].value
          and 'vlog_jobs' in vlog[4] and all(op in vlog[3] for op in ['vlogSources','vlogCreate','vlogGet','vlogCancel','vlogContent']),
          len(requests))
    broken=[]
    for p in ROOT.rglob('*.html'):
        if '.venv' in p.parts or '__pycache__' in p.parts:continue
        parser=Links();parser.feed(p.read_text())
        for link in parser.links:
            u=urlsplit(link)
            if u.scheme or not u.path:continue
            target=(p.parent/unquote(u.path)).resolve()
            if not target.exists():broken.append({'from':str(p.relative_to(ROOT)),'link':link})
    check('로컬 HTML 링크/이미지',not broken,broken)
    captures=list((ROOT/'근거/APK').glob('*.png'));capture_errors=[]
    for p in captures:
        m=json.loads(p.with_suffix('.json').read_text())
        if hashlib.sha256(p.read_bytes()).hexdigest()!=m['sha256']:capture_errors.append(p.name)
        ET.parse(p.with_suffix('.xml'))
    check('APK 캡처/메타/XML 무결성',not capture_errors,{'count':len(captures),'errors':capture_errors})
    pdfs=list(ROOT.glob('*.pdf'))+list((ROOT/'UI').glob('*.pdf'))+list((ROOT/'근거').glob('*.pdf'))
    for p in pdfs:
        pdf=pymupdf.open(p);check('PDF 열기 '+p.stem,len(pdf)>0 and bool(pdf[0].get_text().strip()),len(pdf))
        if p.stem=='05 UI 설계':
            check('UI PDF 기본·상세·상태 화면수',len(pdf)==applied['pdf_pages'],len(pdf))
            pages=list(pdf)[applied['pdf_intro_pages']:]
            check('UI PDF 출처와 적용 기준',prototype['commit'][:7] in pdf[0].get_text() and '화면 적용 기준' in pdf[0].get_text(),prototype['commit'])
            check('UI PDF 화면 순서와 누락',len(pages)==len(applied['gallery_pages']) and all(id+' ·' in page.get_text() for id,page in zip(applied['gallery_pages'],pages)),applied['gallery_pages'])
    from validate_qa_revision import check_review
    check_review(ROOT, check)
    result={'scope':'설계 산출물 검증. 앱 실행 결과는 06 검수표의 Android 15 시트, staging 검수 상태는 기능검수 시트 참조. PPTX·Word·PDF는 구조/텍스트 검사. 수동 시각 검토 범위는 별도 재검토 기록 참조. 알려진 QA 모순의 회귀 검사는 전체 의미 검토를 대체하지 않음.','passed':not errors,'checks':checks,'errors':errors}
    (ROOT/'부록/산출물 검증.json').write_text(json.dumps(result,ensure_ascii=False,indent=2))
    manifest=[]
    for p in sorted(ROOT.rglob('*')):
        if not p.is_file() or '__pycache__' in p.parts or '.venv' in p.parts or p.name=='파일 목록 SHA256.json':continue
        manifest.append({'path':str(p.relative_to(ROOT)),'bytes':p.stat().st_size,'sha256':hashlib.sha256(p.read_bytes()).hexdigest()})
    (ROOT/'부록/파일 목록 SHA256.json').write_text(json.dumps(manifest,ensure_ascii=False,indent=2))
    print(json.dumps({'passed':not errors,'checks':len(checks),'files':len(manifest),'errors':errors},ensure_ascii=False))
    if errors:sys.exit(1)
if __name__=='__main__':main()
