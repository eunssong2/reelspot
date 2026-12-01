"""DOCX/XLSX/PPTX/SVG/HTML/OpenAPI 생성. Python 3.10+, requirements.txt 참조."""
import json, re, html, hashlib, math, textwrap, shutil
from pathlib import Path
from datetime import datetime
from zoneinfo import ZoneInfo
from xml.sax.saxutils import escape
from docx import Document
from docx.shared import Inches as DInches, Pt as DPt, RGBColor as DColor
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from pptx import Presentation
from pptx.util import Inches, Pt
from pptx.dml.color import RGBColor
from pptx.enum.shapes import MSO_SHAPE
from pptx.enum.text import MSO_ANCHOR, PP_ALIGN
from openpyxl import Workbook
from openpyxl.styles import Font, PatternFill, Alignment
from openpyxl.utils import get_column_letter
from openpyxl.worksheet.hyperlink import Hyperlink
from design_model import ROOT,DATE,SCREENS,APIS,CONFLICTS,QA,V3_DECISIONS,OPEN_QUESTIONS,QA_PENDING_DECISIONS,FOLLOW_UP_OWNERS
from data_model import TABLES,RELATIONS
from document_content import ARCH,DECISIONS,SOURCES,SEQUENCES
from workflow_readable import WORKFLOWS
from api_contract import build_openapi
from revision_content import prepare_baseline,apply_content,SECTIONS,EXTERNAL,REVISION,CONTRACT_CASES,test_method
from review_20261103 import REPOSITORIES,FINDINGS,CHANGE_REQUESTS,NOTES
from vlog_revision import SECTIONS as VLOG_SECTIONS, QA_UI as VLOG_QA_UI, defect_ids_for_test
from qa_20261110 import QA_ITEMS, SCREEN_ITEMS
apply_content(ARCH,DECISIONS,SOURCES,WORKFLOWS)
ARCH.append(('브이로그 제작 UI와 연동 경계 (v0.7)', VLOG_SECTIONS[0][1] + VLOG_SECTIONS[3][1][:2]))
ARCH.insert(0, SECTIONS[0])
WORKFLOWS.insert(0, SECTIONS[0])
WORKFLOWS.append(('브이로그 편집·생성·저장 (F30)', VLOG_SECTIONS[4][1]))

E=html.escape
FONT='Noto Sans CJK KR'
COLORS={'ink':'191F28','body':'4E5968','muted':'5F6B78','coral':'F1706B','accent':'B8433F','soft':'FDEDEB','surface':'F2F4F6','border':'DCE1E6','white':'FFFFFF','navy':'202A35'}
HTML_DIR=ROOT/'부록/열람용HTML';HTML_DIR.mkdir(parents=True,exist_ok=True)
def digest(p):return hashlib.sha256(Path(p).read_bytes()).hexdigest()
def label(f):
    spec=(ROOT/'기준/기능명세서.md').read_text().split('<!-- 문서에 포함된 그림 데이터')[0]
    m=re.search(r'### '+f+r'\. (.+)',spec)
    return m.group(1) if m else f

class Doc:
    def __init__(self,filename,title,sub='1차 개발 구현 설계 v0.7 · 기준 기능명세서 v3.5(2026-11-30, 사용자 결정·구현 대조) 우선'):
        self.name=filename;self.doc=Document();self.parts=[]
        sec=self.doc.sections[0];sec.top_margin=DInches(.65);sec.bottom_margin=DInches(.65);sec.left_margin=DInches(.65);sec.right_margin=DInches(.65)
        normal=self.doc.styles['Normal'];normal.font.name=FONT;normal.font.size=DPt(10)
        normal._element.rPr.rFonts.set(qn('w:eastAsia'),FONT)
        normal.paragraph_format.space_after=DPt(7)
        for style in ['Title','Heading 1','Heading 2','Heading 3']:
            self.doc.styles[style].font.name=FONT;self.doc.styles[style]._element.rPr.rFonts.set(qn('w:eastAsia'),FONT)
        self.doc.add_heading(title,0);self.doc.add_paragraph(sub+'\n기준일 '+DATE)
        self.parts=[f'<h1>{E(title)}</h1><p class="subtitle">{E(sub)} · {DATE}</p>']
        self.p('11월 6일 사용자 결정과 11월 30일 프로토타입 대조를 적용한다. 장소 수정·QA는 12번, 브이로그 편집은 13번, 전체 화면 및 구현 차이는 15번, 실행 결과는 Android 15 검수 기록에서 확인한다.')
        footer=sec.footer.paragraphs[0];footer.text='At that place · 1차 개발 설계 · '+DATE+'  |  '
        fld=OxmlElement('w:fldSimple');fld.set(qn('w:instr'),'PAGE');footer._p.append(fld)
    def h(self,t,level=1):
        self.doc.add_heading(t,level);self.parts.append(f'<h{level+1}>{E(t)}</h{level+1}>')
    def p(self,t):
        self.doc.add_paragraph(t);self.parts.append('<p>'+E(t).replace('\n','<br>')+'</p>')
    def table(self,heads,rows,widths=None):
        t=self.doc.add_table(rows=1,cols=len(heads));t.style='Light Shading Accent 1'
        if widths:
            t.autofit = False
            section = self.doc.sections[-1]
            table_width = section.page_width - section.left_margin - section.right_margin
            column_widths = [int(table_width * width / 100) for width in widths]
            for column, width in zip(t.columns, column_widths):
                column.width = width
        for c,v in zip(t.rows[0].cells,heads):c.text=str(v)
        pr=t.rows[0]._tr.get_or_add_trPr();x=OxmlElement('w:tblHeader');pr.append(x)
        for r in rows:
            for c,v in zip(t.add_row().cells,r):
                c.text=str(v)
                for p in c.paragraphs:
                    for run in p.runs:run.font.size=DPt(8)
        columns = ''
        if widths:
            for row in t.rows:
                for cell, width in zip(row.cells, column_widths):
                    cell.width = width
            columns = '<colgroup>'+''.join(f'<col style="width:{width}%">' for width in widths)+'</colgroup>'
        self.parts.append('<table>'+columns+'<thead><tr>'+''.join('<th>'+E(str(h))+'</th>' for h in heads)+'</tr></thead><tbody>'+''.join('<tr>'+''.join('<td>'+E(str(v)).replace('\n','<br>')+'</td>' for v in r)+'</tr>' for r in rows)+'</tbody></table>')
    def image(self,path,width=6):
        if Path(path).exists():
            self.doc.add_picture(str(path),width=DInches(width));rel=Path(path).relative_to(ROOT)
            self.parts.append(f'<img class="diagram" src="../../{E(str(rel))}">')
    def save(self):
        self.doc.save(ROOT/(self.name+'.docx'))
        template='''<!doctype html><html lang="ko"><meta charset="utf-8"><title>{title}</title><style>
        @page{{size:A4;margin:18mm 16mm}}body{{font:10pt/1.65 'Noto Sans CJK KR',sans-serif;color:#191F28;max-width:900px;margin:auto}}
        h1{{font-size:27pt;line-height:1.3;border-bottom:4px solid #B8433F;padding-bottom:18px}}h2{{font-size:17pt;margin-top:28px;break-after:avoid}}h3{{font-size:12pt;break-after:avoid}}
        p{{overflow-wrap:anywhere}}.subtitle{{color:#5F6B78}}table{{border-collapse:collapse;width:100%;font-size:8pt;margin:12px 0 24px;table-layout:auto}}thead{{display:table-header-group}}th{{background:#202A35;color:white;text-align:left}}td,th{{padding:7px;border:1px solid #DCE1E6;vertical-align:top;overflow-wrap:anywhere}}tr{{break-inside:avoid}}img.diagram{{width:100%;max-height:800px;object-fit:contain}}a{{color:#B8433F}}
        </style><body>{body}</body></html>'''
        (HTML_DIR/(self.name+'.html')).write_text(template.format(title=E(self.name),body=''.join(self.parts)))

def sheet(wb,name,headers,rows,widths=None):
    s=wb.create_sheet(name);s.append(headers)
    for r in rows:s.append([str(v) if isinstance(v,(dict,list)) else v for v in r])
    s.freeze_panes='A2';s.auto_filter.ref=s.dimensions;s.sheet_view.zoomScale=85
    for c in s[1]:c.fill=PatternFill('solid',fgColor=COLORS['navy']);c.font=Font(name=FONT,bold=True,color='FFFFFF');c.alignment=Alignment(wrap_text=True,vertical='center')
    s.row_dimensions[1].height=32
    for row in s.iter_rows(min_row=2):
        max_lines=1
        for c in row:
            c.font=Font(name=FONT,size=10,color=COLORS['ink']);c.alignment=Alignment(vertical='top',wrap_text=True)
            if c.row%2==0:c.fill=PatternFill('solid',fgColor='F5F7F9')
            max_lines=max(max_lines,len(str(c.value or '').splitlines())+len(str(c.value or ''))//40)
        s.row_dimensions[row[0].row].height=min(160,max(34,max_lines*17))
    for i in range(1,len(headers)+1):s.column_dimensions[get_column_letter(i)].width=(widths[i-1] if widths and i<=len(widths) else 28)
    s.print_options.horizontalCentered=True;s.sheet_properties.pageSetUpPr.fitToPage=True
    s.page_setup.orientation='landscape';s.page_setup.paperSize=s.PAPERSIZE_A3;s.page_setup.fitToWidth=1;s.page_setup.fitToHeight=0
    s.print_title_rows='1:1';return s

# 공통 도형 데이터를 SVG와 PowerPoint 네이티브 요소로 변환한다.
def rect(x,y,w,h,fill='white',stroke=None,r=12):return dict(k='rect',x=x,y=y,w=w,h=h,fill=fill,stroke=stroke,r=r)
def txt(x,y,w,h,t,size=17,color='ink',bold=False,align='left'):return dict(k='text',x=x,y=y,w=w,h=h,t=t,size=size,color=color,bold=bold,align=align)
def wrap(t,n=22):
    lines=[]
    for raw in t.split('\n'):
        while len(raw)>n:
            cut=raw.rfind(' ',0,n+1)
            if cut<n//2:cut=n
            lines.append(raw[:cut]);raw=raw[cut:].lstrip()
        lines.append(raw)
    return '\n'.join(lines)
def screen_elements(s):
    el=[rect(0,0,390,844,'white',r=26),txt(20,12,200,25,'9:41   ·   Android',12,'muted'),txt(20,48,350,50,('‹  ' if s['id']!='UI01' else '')+s['title'],23,'ink',True)]
    if s.get('header_action'):
        el[-1]['w']=265
        el.append(txt(310,54,60,30,s['header_action'],17,'accent',True))
    y=112
    rows=s['rows'];height={'brand':78,'lead':72,'hint':46,'yellow':56,'button':56,'outline':56,'link':38,'field':64,'row':56,'card':82,'banner':64,'calendar':236,'photo':130,'map':190,'camera':310,'nav':50}
    # 대표 프리뷰에 구성요소를 배치한다. 실제 앱은 세로 스크롤을 허용한다.
    total=sum(height[k]+10 for k,_ in rows)
    factor=min(1,670/total)
    for idx,(k,t) in enumerate(rows):
        h=height[k]*factor;gap=10*factor;w=350;x=20;fs=17
        if k in ['brand','lead']:
            el.append(txt(x,y,w,h,wrap(t,19),29 if k=='brand' else 24,'accent' if k=='brand' else 'ink',True))
        elif k in ['hint','link']:
            el.append(txt(x,y,w,h,wrap(t,26),14,'muted' if k=='hint' else 'accent'))
        elif k=='calendar':
            el.append(rect(x,y,w,h,'surface',r=16))
            for j,day in enumerate(['월','화','수','목','금','토','일']):el.append(txt(x+8+j*48,y+8,46,25,day,12,'body',align='center'))
            for n in range(1,32):
                cx=x+8+((n+2)%7)*48;cy=y+34+((n+2)//7)*32
                if cy+30<y+h:
                    if n in [17,18,19]:el.append(rect(cx,cy,44,29,'soft',r=6))
                    el.append(txt(cx,cy,44,26,str(n),13,'accent' if n in [17,18,19] else 'ink',align='center'))
            el.append(txt(x+12,y+h-30,326,25,'17  우리의 서울 여행  ·  +2',12,'accent'))
        elif k in ['photo','map','camera']:
            fill='surface' if k=='photo' else ('soft' if k=='map' else 'navy')
            el.append(rect(x,y,w,h,fill,r=14))
            if k=='map':
                for j in range(3):el.append(rect(x+28+j*105,y+12,4,max(8,h-24),'white',r=0))
                el.append(rect(x+15,y+h*.55,w-30,6,'white',r=0))
                el.append(rect(x+w/2-10,y+h/2-22,24,28,'accent',r=12))
            if k=='photo':
                el.append(rect(x+18,y+18,50,42,'soft',r=9));el.append(txt(x+23,y+23,40,30,'▶' if '영상' in t else '▧',20,'accent',align='center'))
            el.append(txt(x+15,y+h*.48,w-30,h*.5-8,wrap(t,23),16,'white' if k=='camera' else 'body',True,align='center'))
        else:
            fill={'yellow':'FEE500','button':'accent','outline':'white','card':'surface','banner':'soft','field':'surface','row':'white','nav':'surface'}[k]
            el.append(rect(x,y,w,h,fill,'border' if k in ['outline','row'] else None,r=12))
            color='white' if k=='button' else ('accent' if k in ['outline','banner'] else 'ink')
            wrapped=wrap(t,24 if k not in ['button','outline'] else 22)
            lines=len(wrapped.splitlines());size=16 if lines<3 else 14
            el.append(txt(x+14,y+max(5,(h-lines*(size*1.4))/2),w-28,max(20,h-6),wrapped,size,color,k in ['button','outline','yellow'],align='center' if k in ['button','outline','yellow','nav'] else 'left'))
        y+=h+gap
    el.append(rect(143,826,104,4,'ink',r=2));return el
def color(c):return '#'+COLORS.get(c,c.lstrip('#'))
def svg_for(elements,width=390,height=844):
    out=[f'<svg xmlns="http://www.w3.org/2000/svg" width="{width}" height="{height}" viewBox="0 0 {width} {height}" role="img">',f'<style>text{{font-family:"{FONT}",sans-serif}}</style>']
    for e in elements:
        if e['k']=='rect':out.append(f'<rect x="{e["x"]}" y="{e["y"]}" width="{e["w"]}" height="{e["h"]}" rx="{e["r"]}" fill="{color(e["fill"])}" stroke="{color(e["stroke"])}"/>' if e['stroke'] else f'<rect x="{e["x"]}" y="{e["y"]}" width="{e["w"]}" height="{e["h"]}" rx="{e["r"]}" fill="{color(e["fill"])}"/>')
        else:
            anchor='middle' if e['align']=='center' else 'start';x=e['x']+e['w']/2 if anchor=='middle' else e['x']
            out.append(f'<text x="{x}" y="{e["y"]+e["size"]}" fill="{color(e["color"])}" font-size="{e["size"]}" font-weight="{700 if e["bold"] else 500}" text-anchor="{anchor}">')
            for i,line in enumerate(e['t'].splitlines()):out.append(f'<tspan x="{x}" dy="{0 if i==0 else e["size"]*1.4}">{escape(line)}</tspan>')
            out.append('</text>')
    return ''.join(out)+'</svg>'

def ppt_shape(slide,e,ox=0,oy=0,scale=1):
    x,y,w,h=[Inches(v) for v in (ox+e['x']*scale,oy+e['y']*scale,e['w']*scale,e['h']*scale)]
    if e['k']=='rect':
        sh=slide.shapes.add_shape(MSO_SHAPE.ROUNDED_RECTANGLE if e['r'] else MSO_SHAPE.RECTANGLE,x,y,w,h)
        if e['r']:
            try:sh.adjustments[0]=min(.25,e['r']/max(1,min(e['w'],e['h'])))
            except (IndexError,AttributeError):pass
        sh.fill.solid();sh.fill.fore_color.rgb=RGBColor.from_string(COLORS.get(e['fill'],e['fill'].lstrip('#')))
        if e['stroke']:sh.line.color.rgb=RGBColor.from_string(COLORS.get(e['stroke'],e['stroke']))
        else:sh.line.fill.background()
    else:
        sh=slide.shapes.add_textbox(x,y,w,h);tf=sh.text_frame;tf.word_wrap=True
        tf.margin_left=0;tf.margin_right=0;tf.margin_top=0;tf.margin_bottom=0
        for i,line in enumerate(e['t'].splitlines()):
            p=tf.paragraphs[0] if i==0 else tf.add_paragraph();p.text=line;p.font.name=FONT;p.font.size=Pt(e['size']*scale*72);p.font.bold=e['bold'];p.font.color.rgb=RGBColor.from_string(COLORS.get(e['color'],e['color']));p.space_after=Pt(1)
            if e['align']=='center':p.alignment=PP_ALIGN.CENTER
    return sh
def pt_text(slide,x,y,w,h,t,size=18,color='ink',bold=False):
    return ppt_shape(slide,txt(x,y,w,h,t,size/72,color,bold),scale=1)

def build_ui():
    from prototype_ui import build
    build(screen_elements, svg_for, ppt_shape, sheet)


def build_docs():
    d=Doc('01 시스템 설계','At that place 1차 시스템 설계')
    for title,ps in ARCH:
        d.h(title)
        for p in ps:d.p(p)
        if title.startswith('3 '):d.image(ROOT/'부록/아키텍처.png')
    d.h('9 요구사항과 기술 근거')
    d.table(['ID','자료','반영 범위','우선순위'],SOURCES);d.save()
    d=Doc('02 데이터베이스 설계','At that place 1차 데이터베이스 설계')
    d.p('PostgreSQL16 물리 설계 v0.7(하루 일정 schedule_days·같은 날 일정 하나·방문 15개·사진5/영상2·한 제출 10개·프로필 사진 트리거). 컬럼별 정의의 원천은 도구/physical_model.py이며 부록/DB/001_initial.sql과 이 사전을 함께 생성한다. 초기 스키마와 DB 제약은 임시 DB에서 실행 검증했다. FK는 ON DELETE NO ACTION, 서버 역할은002_service_roles.sql을 따른다. API/worker의 업무 권한·검사·집계·최종 완료는 별도 구현 및 통합 검수가 필요하다.')
    d.h('1 핵심 관계');d.image(ROOT/'부록/ERD.png');d.table(['부모','자식','관계'],RELATIONS)
    d.h('2 공통 데이터 규칙')
    for p in ['식별자는UUID, 순간은timestamptz(UTC저장), 기록일·방문일·일정의날짜는date, 표시는Asia/Seoul이다. 순수날짜를기기UTC Date 변환으로계산하지않는다.','모든수정대상은version을갖고초기1에서증가한다. 보관고정·소유자·완료시각·최초선택순서는수정가능정보와분리한다.','문자길이는SQL char_length가아닌NFC후grapheme단위애플리케이션검증을기준으로한다. DB의text크기/체크는보조장치다.','집계캐시는가속용이다. 사용자가볼수있는파일조건(완료·기한·삭제·운영·차단)과같은predicate로응답집계를구성한다.','representative cover는별도asset이며일반기록바이트/보관정책과혼동하지않는다. 모임종료후불필요한대표사진·계획은정리한다.']:d.p(p)
    d.h('브이로그 로컬 편집본과 DB 경계 (F30)')
    for p in VLOG_SECTIONS[2][1]: d.p(p)
    d.h('3 테이블과 필드')
    for t in TABLES:
        d.h(t['name']+'  '+t['purpose'],2);d.p('관련 기능: '+' '.join(t['features']))
        d.table(['컬럼','타입·NULL·기본값·컬럼제약','정의 원천','설명'],t['fields'])
        d.p('인덱스: '+'; '.join(t['indexes']))
        for r in t['rules']:d.p(r)
    d.h('4 권한과 무결성 강제 위치')
    d.table(['불변식','DB/API 강제','경쟁 검수'],[
      ['활성참여10명·중복없음','group잠금+활성membership 부분UNIQUE','9명에서 동시 2참여'],['초대 관리 현재 권한','현재 member·활성 모임·이용 제한 검증·발급자 ID는 이력','일반 참여자/타인 초대 취소·참여 종료 경합'],['초대 확인 50회','invitations 행 잠금+use_count 증가·소진 트리거','49회 동시 두 확인'],['방문 15개/일','schedule 잠금+visit_limit 트리거','14개 동시 두 추가'],['작성자 사진5/영상2','advisory lock+media_limit 트리거(task+media 합산)','같은 방문 동시 접수·F17 이동'],['방장한명·활성참여','groups.owner_user_id단일원천+membership일치검사','이전/나가기/종료 경합'],['일정별최초기한고정','schedule잠금+null→값트리거·업무권한','첫완료/변경 동시'],['용량5GB','group잠금+완료/예약CHECK','동시접수/실패/취소/정리'],['파일완료1회','media.task_id UNIQUE+task잠금','중복worker/완료취소'],['빈방문/일정삭제','접수/완료와같은잠금+숨김task포함조회','삭제/접수 경합'],['일괄수정원자성','검사후모든대상잠금·버전검증·단일커밋','검사중버전변경'],['오래된퇴장무효','targetMembershipId고정+멱등결과','해제/재가입후재시도']])
    d.h('5 정리와 복원');d.p('논리차단→정리outbox→원본/파생본삭제→purged_at와용량반환을한번확정한다. 객체정리의부분실패는재시도하되접근을복구하지않는다. 백업최대30일, 복원은tombstone먼저반영후API를개방한다. 신고증거는암호화·최소권한·종료후최대90일로별도정리한다.');d.save()
    d=Doc('03 API 연동 설계','At that place 1차 API 연동 설계')
    d.p('부록/openapi.json은OpenAPI3.1구현계약안이다. 서버주소example.invalid는실제배포주소가아니다. 모든operationId는화면/기능/검수추적표와연결한다. 인증과운영권한·공개전검사·도메인검증은스키마만으로완성되지않으며서버에서집행한다.')
    d.h('1 공통 요청과 응답')
    d.table(['구분','계약'],[
      ['기본경로','/v1. 실제 도메인은 배포시 주입. JSON UTF-8, 업로드 PATCH는 바이너리.'],['인증','Authorization: Bearer. auth/exchange·문서·초대미리보기는 공개,refresh는 본문 refreshToken 검증.'],['멱등','업무 쓰기 Idempotency-Key(16~128자),actor+route+key유일. 업로드 PATCH는 세대·offset·청크해시로 중복 판정.'],['버전','expectedVersion과 필요시 previewId. 충돌409는 입력 유지·최신값 확인.'],['정상','확정200 또는 접수202 Operation. 키는 operationId로 통일. HEAD/PATCH 성공은204와 전송 헤더. 전송100%는 완료 아님.'],['오류','{code,message,requestId,retryable,operationId?,currentVersion?,itemErrors?}. HEAD 오류는 본문 없이 X-Error-Code/X-Request-Id.'],['페이지','모임30개·파일60개. opaque cursor에 필터/정렬/actor/snapshotAt와 마지막 정렬키 서명.'],['목록스냅샷','snapshotAt 뒤 완료 파일은 갱신에서 반영. 삭제·차단·만료는 즉시 제외.'],['필드삭제','apply/value 명시. 설명 빈문자열은 비우기,visitId:null은 미지정. 누락 필드는 유지.'],['파일GET','인증된 thumbnail/view/export만. Range 재검증·private/no-store. 위치포함 원본GET 없음.'],['파일전송','ATP-Upload/1: 인증 HEAD/PATCH·offset·generation·SHA256·24h transport.09 문서·예제 참조.']])
    d.h('2 업무별 확정과 실패 단위')
    d.table(['업무','성공 조건','실패·재시도'],[
      ['초대 조회/발급/취소','모든 현재 참여자(member)·같은 모임 전체 초대·발급자 ID는 이력','비참여/참여 종료/이용 제한/모임 종료 거부·멱등 재시도 재검증'],['모임생성','모임+방장참여+첫일정(날짜만)한커밋','응답유실은동일키결과조회'],['초대확인/참여','확인마다 use_count+1·50회 소진. 참여는 서버시각·정원·차단·계정·모임 재검증','만료/소진/취소/종료/정원/차단구분'],['일정추가/변경','날짜 범위·겹침 안내. 변경은 기간 밖 영향 confirm 없으면 409','버전충돌409·입력유지'],['방문추가','일정잠금·중복·15개 검사·예정시각','VISIT_LIMIT·중복요청 방문 불증가'],['파일접수','유효후보별task+예약·작성자×방문 사진5/영상2. 잘못된/초과후보는fileErrors·remaining','수락0개면공동빈묶음없음'],['파일완료','위치/검사·현재권한·기한재검증','기존task재시도·성공파일중복없음'],['일괄정보수정','검사후전체대상원자커밋','하나오류면전체미적용'],['일괄삭제','사전권한전체검증후파일별결과','실패파일만재시도·이미삭제성공'],['휴대폰 저장','purpose=save만. 준비와실제기기쓰기를분리','새파일GET권한재검증·share 400']])
    for a in APIS:
        d.h(a['id']+'  '+a['method']+' '+a['path'],2)
        d.table(['항목','계약'],[['기능·권한',' '.join(a['features'])+' / '+a['auth']],['요청',a['request']],['응답',a['response']],['도메인오류',a['errors']]])
    d.h('브이로그 연결 인터페이스 (F30, 신규 HTTP API 아님)')
    for p in VLOG_SECTIONS[3][1]: d.p(p)
    d.h('3 오류코드와 화면 동작')
    d.table(['오류','HTTP','화면동작'],[['VALIDATION_ERROR / FILE_INVALID','400','대상/필드별이유·입력유지'],['VISIT_LIMIT / MEDIA_LIMIT / INVITE_EXHAUSTED','409·410','남은 개수·사유 표시, 초과 파일만 제외, 소진 초대는 새 발급 안내'],['OUTSIDE_RANGE_CONFIRMATION_REQUIRED','409','기간 밖 방문/기록 수 확인 후 confirm 재요청'],['AUTH_EXPIRED / REAUTH_REQUIRED','401','인증복구후보류경로복귀'],['FORBIDDEN / ACCESS_REVOKED','403','공동화면종료·본인기록경로유지'],['VERSION_CONFLICT / PREVIEW_STALE','409','최신값·내입력비교·재적용'],['CAPACITY_FULL / QUOTA_EXCEEDED','409','정원/예약포함사용량안내'],['EXPIRED / DELETED / GROUP_CLOSED','410','재시도로부활시키지않음'],['PROVIDER_QUOTA_EXCEEDED','429','카카오 검색 중단·자동 재시도 중지·직접 등록'],['PROVIDER_UNAVAILABLE','503','실패종류·재시도·문의ID'],['MODERATION_RESTRICTED','403','운영사유/이의경로·허용된본인삭제유지']]);d.save()
    d=Doc('04 업무 흐름 상태 설계','At that place 1차 업무 흐름과 상태 설계')
    for title,ps in WORKFLOWS:
        d.h(title)
        for p in ps:d.p(p)
    d.h('13 권한 판정표')
    d.table(['동작','현재참여자','현재방장','참여종료작성자','운영자'],[
      ['공동조회/계획','가능','가능','불가','운영케이스최소범위'],['장소추가·예정시각·계획(15개/일)','가능','가능','불가','없음'],['업로드(방문당 사진5·영상2)','유효일정','동일','불가','없음'],['초대 조회·발급·공유·복사·개별 취소','가능(같은 모임 전체)','가능(같은 모임 전체)','불가','일반 초대 관리 권한 없음'],['일정추가/변경/취소/삭제·모임정보/역할','불가','가능','불가','복구만별도절차'],['본인정보수정','본인만','본인만','불가','콘텐츠조치별도'],['본인조회/삭제','가능','가능','본인파일만','위반조치예외'],['휴대폰 저장(길게 눌러 다중 선택)','조회가능본인·타인','동일','본인도불가','일반내보내기권한없음'],['개인차단/신고','가능','가능','본인보존문의','케이스처리'],['모임종료','불가','마지막1인만','불가','종료재개불가']])
    d.h('14 수정 가능한 다이어그램');d.p('부록/다이어그램/*.mmd는유스케이스가아닌실행시퀀스·상태도원본이다. Mermaid를지원하는IDE에서편집/렌더링한다. DB관계와구성도는부록/ERD.svg·아키텍처.svg의도형/텍스트를수정할수있다.');d.save()
    d=Doc('09 구현 계약 보완','At that place 1차 구현 계약 보완','v0.7 · 2026-11-03 UI 프로토타입 기준 개정·기준 명세 v3.5·물리 DB·전송·운영·검수')
    for title,paragraphs in SECTIONS:
        d.h(title)
        for p in paragraphs:d.p(p)
        if title.startswith('8 '):d.table(['구분','필요 조건','개발 방식','완료 조건'],EXTERNAL)
    d.h('11 검증 파일 안내')
    d.table(['자료','범위'],[['기준/기준선.json','정책 원본 SHA256·독립 패키지 기준'],['기준/재사용후보.json','DayLog 경로·파일 hash·선별 조건·선언 버전'],['부록/DB/검증결과.json','초기 DDL/DB 제약/정원 경쟁'],['부록/DB/실제 컬럼 사전.json','실행 DB에서 조회한 타입·NULL·기본값'],['부록/계약예제/examples.json','정상·오류 JSON 예제'],['부록/계약예제/검증결과.json','OpenAPI 예제 유효성'],['06 검수 및 추적.xlsx','staging 기대값·실행 상태 및 격리 Android 15 근거'],['14 계정 호환과 장소 검색 운영 설계.md','오류 응답, F21 알림 날짜, 019 공급자 차단 기록과 검색 재개 설정']]);d.save()

def build_tracking():
    wb=Workbook();wb.remove(wb.active)
    known_cases={f'TC-{f}-{j:02}' for f,items in QA.items() for j in range(1,len(items)+1)}
    assert set(QA_PENDING_DECISIONS)<=known_cases
    assert {q for refs in QA_PENDING_DECISIONS.values() for q in refs}<={q[0] for q in OPEN_QUESTIONS}
    sheet(wb,'추가대조',['ID','발견','근거','보완','기능·화면','검증 경계'],FINDINGS,[12,55,75,85,30,65])
    sheet(wb,'11월3일요청',['ID','원문 항목','현행 기준','설계 영향','검증·남은 항목','상태'],CHANGE_REQUESTS,[12,55,65,65,100,30])
    audit_markdown = (ROOT / '15 프로토타입 전수 대조.md').read_text()
    audit_rows = [
        [value.strip().replace('`', '') for value in line.strip('|').split('|')]
        for line in audit_markdown.splitlines() if line.startswith('| 대조-')
    ]
    assert audit_rows and all(len(row) == 6 for row in audit_rows)
    assert len({row[0] for row in audit_rows}) == len(audit_rows)
    audit_sheet = sheet(wb, '프로토타입 상세대조',
                        ['ID', '관련 명세·UI', '상태', '소스 대조 근거', '구현 범위', '완료 조건'],
                        audit_rows, [16, 33, 21, 63, 68, 68])
    for row_number in range(2, len(audit_rows) + 2):
        cell = audit_sheet.cell(row_number, 1)
        cell.hyperlink = '15%20프로토타입%20전수%20대조.md#제품-구현과-검수-추적'
        cell.style = 'Hyperlink'
    device_reviews = {
        '11월27일 Android15': ROOT / '기준/Android15 검수 현황.json',
        '후속 Android15': ROOT / '기준/후속 Android15 검수 현황.json',
    }
    device_sheets = {
        name: json.loads(path.read_text())['cases']
        for name, path in device_reviews.items() if path.exists()
    }
    evidence_by_tc = {}
    for name, cases in device_sheets.items():
        for row, case in enumerate(cases, 2):
            for tc in case['tc']:
                assert tc in known_cases, tc
                evidence_by_tc.setdefault(tc, []).append((name, row, case['id']))
    feature_rows=[];qa_rows=[]
    for i in range(1,31):
        f=f'F{i:02}';uis=[s['id'] for s in SCREENS if f in s['features']];ops=[a['id'] for a in APIS if f in a['features']];tables=[t['name'] for t in TABLES if f in t['features']]
        if f=='F12':
            ops=['로컬 Android Camera API → F14/F15 접수·전송'];tables=['계정별 촬영 임시 파일(로컬)']
        if f=='F30':
            tables.append('기기 초안(AsyncStorage)')
        audit_refs = [row[0] for row in audit_rows if f in re.findall(r'F\d{2}', row[1])]
        feature_rows.append([f,label(f),', '.join(uis),', '.join(ops),', '.join(tables),', '.join(f'TC-{f}-{j+1:02}' for j in range(len(QA[f]))),'설계 연결 · staging 종합 미실행'+(' · 격리 검수 근거 있음' if any(tc.startswith(f'TC-{f}-') for tc in evidence_by_tc) else '')+('\n프로토타입 상세대조 '+', '.join(audit_refs) if audit_refs else '')])
        for j,(scenario,expected) in enumerate(QA[f],1):
            pending=QA_PENDING_DECISIONS.get(f'TC-{f}-{j:02}',[])
            if pending:
                expected='('+', '.join(('Q21 인계·추가 검증' if q=='Q21' else q+' 결정 대기' if q in FOLLOW_UP_OWNERS else q+' 임시') for q in pending)+') '+expected+'\n확정 시 명세·API·화면과 이 검수 기대결과를 함께 갱신한다. 확인 항목의 확정·승인 완료를 뜻하지 않는다.'
            tc=f'TC-{f}-{j:02}'
            refs=evidence_by_tc.get(tc,[])
            evidence = ' · '.join(f'{name} {key}' for name, _, key in refs)
            qa_rows.append([tc,f,label(f),'P0' if f in ['F01','F05','F15','F17','F18','F20','F21','F22','F23','F24','F26'] else 'P1',scenario,expected,', '.join(VLOG_QA_UI.get(j, ['UI48','UI49']) if f=='F30' else uis),('Android 로컬 UI·예시 데이터; 키보드/TalkBack은 에뮬레이터와 실기기 구분' if f=='F30' and 17<=j<=20 else 'staging 실제연동+실기기/서버경쟁 주입'),'결정 대기' if any(q in FOLLOW_UP_OWNERS for q in pending) else '미실행',('Android 15/API 35 격리 근거' if refs else ''),evidence,defect_ids_for_test(j) if f=='F30' else '',('로컬 화면 조작·키보드/TalkBack 관찰; 서버/API 통합 불필요' if f=='F30' and 17<=j<=20 else test_method(f,scenario))])
    sheet(wb,'요구사항추적',['기능ID','기능명','UI','API','DB','테스트','구현·검수상태'],feature_rows,[12,40,48,90,80,65,40])
    sheet(wb,'공통정책추적',['정책ID','정책','기능','핵심 검수'],[
      ['P01','일정별 보관 고정','F21','최초완료·종료날짜+달력3개월·말일·변경불가·만료접근차단'],
      ['P02','마지막 방장 모임 종료','F23','본인파일삭제·타인유효파일보존·재개불가'],
      ['P03','강제 퇴장과 재참여 차단','F22','참여세대·차단해제·오래된퇴장재시도'],
      ['P04','방장 부재 수동 복구','F27','본인/후임확인·통지·7일·이견보류·수동검증'],
      ['P05','빈 방문·빈 일정 삭제','F11','숨김/보존파일과진행task포함·경쟁전체거부'],
      ['P06','표시명','F02','20자·중복허용·소유권유지'],
      ['P07','촬영 위치 메타데이터 제거','F20','타인제공모든variant·원본불변·제거검증실패비공개'],
      ['P08','신고·차단·콘텐츠 운영','F25 F26','개인/모임차단분리·검사전비공개·운영별도권한'],
      ['P09','가입 동의와 철회','F02','필수/선택·버전/시각·필수철회계정삭제'],
      ['P10','기록일','F14','일정양끝날짜·실촬영시간독립·방문일일치'],
      ['P11','작성자별 방문당 업로드 한도','F13 F14 F17 F18','사진5·영상2·미지정은작성자×일정×기록일·완료+진행합산·실패/취소/삭제반환·동시접수'],
      ['P12','일차별 방문 한도','F09 F10 F11','일정×방문일활성방문15개·16번째거부·동시추가·삭제후복귀']],[15,35,20,95])
    sheet(wb,'기능검수',['TC ID','기능ID','기능명','우선순위','입력·행동·조건','기대결과','화면','검수환경','결과','앱버전·OS·기기','실측·증거','결함번호','예정 실행 방식'],qa_rows,[20,12,34,12,80,90,40,55,18,35,55,25,60])
    sheet(wb,'계약통합검수',['ID','대상','입력·행동','기대결과','실행 방식','서버 검수 결과'],[[*r,'미실행'] for r in CONTRACT_CASES],[16,35,85,100,50,24])
    sheet(wb,'보완개발순서',['순서','범위','필수 선행 조건','완료 문턱'],[
      ['1 계약/기술 검증','기준선·DDL·전송·SDK·혼합파일','파일/스크립트와 실제 환경 준비','스키마·예제·기술 검증 결과 기록'],
      ['2 계정/모임/초대','F01~F05 + 최소 파일 처리 뼈대. D36 앱 진입 제거 구현·11월 28일 격리 검수 확인','Node/Fastify/pg·신규 앱 셸·기존 계정 식별자와 API 호환 유지','TC-F01-01 · Google 공급자 설정에 따른 신규 진입 미노출 확인. 실제 카카오 로그인과 staging은 미실행. 권한·동시 정원·응답 유실 확인'],
      ['3 일정/장소/계획','F06~F11 · F09 카카오 한도 초과 시 외부 검색 중단','날짜 범위 일정·방문 15개·예정 시각·버전·카카오 REST 키·공급자 한도 초과 대응','날짜·방문 한도 경쟁, 검색 중단·초기화 후 재개와 좌표 없는 직접 등록 확인'],
      ['4 업로드/감상','F12~F16 + F20 + F26 공개 조건(Q30)','실제 위치 제거·비공개 review·transport·사진5/영상2 트리거·사진별/사람별 보기','위치 검증·적용되는 공개 조건 충족·한도 경쟁'],
      ['5 공통 선택/수정/삭제/저장','F17~F19','공개 완료 파일·동일 권한 predicate·UI16 선택 모드','원자 수정·파일별 삭제·휴대폰 저장 권한·공유 경로 없음'],
      ['6 생명주기/운영/실연동','F21~F29','운영 계정·실제 공급자/문서/연락처','실기기·SLA·복원·출시 검수']],[30,65,85,100])
    nfr=[
      ['NFR01','성능','Android12 RAM4GB·10Mbps RTT100ms·100모임/일정1000파일','p95 첫표시<=2s/후속<=1s/재생시작<=3s·버튼<=100ms','미실행'],
      ['NFR02','위치태그','사진/영상/대표사진각형식·회전·HDR·GPS유무','타인제공모든variant에서GPS없음·촬영시각/방향/음성보존','미실행'],
      ['NFR03','접근차단','만료/삭제/퇴장/차단전발급exportId·Range·직접URL','새요청즉시거부·기존외부사본회수주장없음','미실행'],
      ['NFR04','파일정리','대상파일/파생본정리실패주입·중복worker','접근즉시차단·24h내정리·실패경보·용량1회반환','미실행'],
      ['NFR05','백업복원','30일이내백업+삭제/만료tombstone복원','파일공개전tombstone반영·삭제자료재공개없음','미실행'],
      ['NFR06','Android기기','API31/32/33/34/35+·사진선택기/권한/백그라운드','지원범위기능일치·시스템권한/프로세스종료복구','미실행'],
      ['NFR07','접근성','200%글자확대·TalkBack·좁은폭·다크시스템','주요작업완료·잘림/겹침없음·역할/라벨·선택상태','미실행'],
      ['NFR08','부하/경쟁','9명2참여·5GB동시예약·완료취소·종료참여·49회초대·14개방문·사진5경계','모든불변식유지·중복생성/집계없음·한도초과없음','미실행'],
      ['NFR09','운영SLA','검사장애/신고/이의/복구통지실패','비공개대기·24h최초/3영업일이의·7일대기수동결정','미실행'],
      ['NFR10','실연동','카카오/국내지도/파일서버/검사/문의','목업과빈문서/연락처로완료처리하지않음','미실행']]
    sheet(wb,'비기능검수',['ID','항목','조건','기대결과','결과'],nfr,[18,25,90,100,20])
    sheet(wb,'검수계획',['단계','목적','환경·준비','완료기준'],[
      ['1 도메인단위','보관/일차/문자/권한','고정KSTclock·경계벡터','명세경계일치'],['2 API통합','트랜잭션/멱등/파일검증','staging DB·스토리지·검사대체/실연동','실패주입과재시도결과일치'],['3 경쟁','정원·역할·보관·원자수정','동시클라이언트·DB장벽','불변식유지'],['4 Android','권한·촬영·선택기·백그라운드','에뮬레이터+API31최저/보급형실기기','120개혼합·강제종료복구'],['5 운영','신고·이의·복구·정리/복원','운영별도계정·연락처·SLAclock','실제큐/감사/문의연결'],['6 수락','F01~F30 전체·성능','버전/기기/파일/네트워크증거','중대미해결0·전항목결과기록']],[25,55,85,70])
    sheet(wb,'검증된데모범위',['구분','이번 확인','확인하지 않은 범위'],[['관찰','근거/APK PNG·XML·JSON·실행검토.docx 참조','실제인증·서버동기화·실지도·미디어검사·보관·실기기성능'],['설계검증','산출물구조·화면/기능/API참조·OpenAPI스키마·SVG시각검토','기능테스트결과를성공으로기입하지않음']],[25,100,100])
    ui_qa=[]
    for line in (ROOT/'UI/2026-10-30_UI_통합_설계.md').read_text().splitlines():
        if line.startswith('| U30-'):
            ui_qa.append([v.strip() for v in line.strip('|').split('|')]+['미실행'])
    sheet(wb,'UI통합검수',['ID','조건','기대 결과','실제 앱 검수'],ui_qa,[18,65,100,22])
    sheet(wb,'11월10일QA',['ID','요청','기능','화면','완료 기준','상태'],QA_ITEMS,[16,35,25,35,100,48])
    sheet(wb,'미설계화면처리',['ID','화면','처리','범위'],SCREEN_ITEMS,[16,35,35,100])
    functional = wb['기능검수']
    tc_rows = {item[0]: row for row, item in enumerate(qa_rows, 2)}
    for device_name, cases in device_sheets.items():
        sheet(wb, device_name, ['근거 ID','시나리오','상태','검증 대상','실측·근거','관련 기능검수 TC'],
            [[case['id'],case['scenario'],case['status'],case['target'],case['evidence'],', '.join(case['tc'])]
             for case in cases], [14,43,24,29,110,42])
        for row, case in enumerate(cases, 2):
            if case['tc']:
                cell = wb[device_name].cell(row, 6)
                cell.hyperlink = Hyperlink(ref=cell.coordinate, location=f"'기능검수'!A{tc_rows[case['tc'][0]]}")
    for tc, refs in evidence_by_tc.items():
        device_name, first_row, _ = refs[0]
        cell = functional.cell(tc_rows[tc], 11)
        cell.hyperlink = Hyperlink(ref=cell.coordinate, location=f"'{device_name}'!A{first_row}")
    wb.save(ROOT/'06 검수 및 추적.xlsx')
    wb=Workbook();wb.remove(wb.active)
    sheet(wb,'읽기안내',['구분','내용','원천·갱신 규칙'],[
      ['현재 용도','현행 결정·확인 대기·과거 자료 차이를 함께 추적하는 파일. 이력 전용 파일이 아니다.','기능명세 v3.5 / 설계 v0.7 / '+DATE],
      ['프로토타입결정','D01~D35는 당시 변경, D36~D43은 현행 보완이다. 개별 Q의 승인 여부를 함께 확인한다.','design_model.V3_DECISIONS → 기능명세 0.2절'],
      ['확인대기','Q1~Q20: 확인 전 적용값과 관련 기능. Q30~Q44: 12월 1일 회의 안건의 정책·출시 준비·검수 일정 연결. Q21: 제품 자동 테스트 근거 확인·대상 환경 검수와 담당 인계 대기. Q22: 복귀/공백 요약 의도 확인. Q23: 장소 수정 계약, Q24: 정보 수정 진입, Q25: 사진 선택 방식/권한, Q26: 설정 구조, Q27: 기록 메뉴 위치, Q28: 촬영 확인 후 흐름, Q29: 장소 수정 라벨. Q15~Q18·Q23~Q29는 의존 검수 ID도 연결한다.','design_model.OPEN_QUESTIONS·QA_PENDING_DECISIONS → 기능명세 0.4절'],
      ['과거자료차이','v1~v2.x 등 이전 자료와 당시 반영값의 이력. 현재 정책으로 재사용하지 않는다.','현행 기능명세·프로토타입결정·확인대기가 우선'],
      ['확정 반영','확인 담당자의 결정·근거를 기능명세에 기록한 뒤 임시값과 검수 기대결과를 함께 갱신한다.','06 기능검수의 통과는 Q 확인·승인을 대신하지 않는다. Office 직접 수정만으로 확정하지 않는다.'],
    ],[25,100,90])
    sheet(wb,'프로토타입결정',['항목','이전근거','이전값','채택한 변경','관련기능','설계반영'],V3_DECISIONS,[24,50,65,75,25,75])
    question_rows=[]
    for qid,topic,temporary,features in OPEN_QUESTIONS:
        linked=', '.join(tc for tc,refs in QA_PENDING_DECISIONS.items() if qid in refs)
        question_rows.append([qid,topic,temporary,features,linked or '06 기능검수의 관련 기능 참조',FOLLOW_UP_OWNERS[qid] if qid in FOLLOW_UP_OWNERS else 'PM·백엔드' if qid=='Q17' else 'PM·앱·서버·QA' if qid=='Q21' else 'UI 담당·PM' if qid in ['Q22','Q29'] else 'PM·관련 담당자','인계·대상 환경 검수 대기' if qid=='Q21' else '확인 대기','정책 승인 대상 아님·11번 설계 VB01~04 및 구현 조건' if qid=='Q21' else '12월 1일 회의 안건' if qid in FOLLOW_UP_OWNERS else '미확정·승인 근거 없음'])
    sheet(wb,'확인대기',['ID','확인할 내용','임시 적용값 또는 구현 조건','관련기능','관련 검수','확인 담당','상태','확정일·근거'],question_rows,[12,70,90,25,55,24,20,40])
    current_decisions={d[0] for d in V3_DECISIONS}
    historical=[row for row in CONFLICTS if row[0] not in current_decisions]
    sheet(wb,'과거자료차이',['항목','이전근거','이전값','당시 반영값(이력)','기능근거','당시 설계반영'],historical,[24,50,65,75,25,75])
    sheet(wb,'기술결정',['ID','영역','선택안','이유·검증할점','상태','담당역할'],DECISIONS,[16,25,80,100,30,32])
    sheet(wb,'출시준비',['항목','담당역할','필요한실값/행동','종료조건'],[
      ['로그인','앱/백엔드','카카오 앱ID·서명·리디렉트·공급자 subject 검증·Q41 실제 검수 계정','카카오 실연동·Google 신규 진입 제외·실패 복구'],
      ['지도','운영/앱/백엔드','F09 카카오 키·공급자 한도 초과와 확인 후 재개','실제 검색·한도 소진 또는 429 시 중단·직접 등록·초기화 후 재개'],
      ['클라우드','인프라','리전·DB/Storage·private정책·키·백업·정리','접근차단/24h정리/복원훈련'],
      ['콘텐츠검사','운영/백엔드','Q30 공개 방식·운영 설정·검토 인력','선택된 방식의 공개 시점·권한·실패 검증'],
      ['문서/문의','제품/운영·개인정보·법률 검토','Q37 운영 주체·공개 연락처 / Q38 정식 약관 4종 본문·검토·게시 승인','공개 문의·동의 저장/철회·새 버전 게시·재동의'],
      ['테스트 종료','PM/운영/백엔드','Q39 참여 범위·종료일·데이터와 백업 정리 범위 및 담당','정리 완료 기록과 보존할 자료 확인'],
      ['계정 삭제 UI','제품/UI/앱/QA','Q40 확인 체크와 버튼 상태 결정','TC-F24-06으로 확인·재인증·접근성 검수'],
      ['기기/성능','앱/QA','Q41 계정 2개·실기기·담당·일정, API31 최저·혼합 파일·네트워크','실제 카카오·초대·참여·파일·퇴장·접근성, 브이로그 실기기 및 성능 근거']],[25,30,100,90])
    sheet(wb,'구현과외부준비구분',['구분','필요 조건','개발 방식','완료 조건'],EXTERNAL,[30,50,95,95])
    sheet(wb,'자료목록',['ID','경로·URL','검토내용','우선순위·용도'],SOURCES,[14,100,100,55]);wb.save(ROOT/'07 결정 및 자료 차이.xlsx')
    wb=Workbook();wb.remove(wb.active)
    from physical_model import TABLES as physical
    sheet(wb,'컬럼',['테이블','컬럼','타입·NULL·기본값·컬럼제약','설명'],[[n,*c] for n,t in physical.items() for c in t['columns']],[30,32,105,80])
    sheet(wb,'제약과인덱스',['테이블','구분','SQL 정의'],[[n,'테이블 제약',v] for n,t in physical.items() for v in t['constraints']]+[[n,'인덱스',v] for n,t in physical.items() for v in t['indexes']],[30,25,150])
    sheet(wb,'서비스강제',['불변식','DB 강제','서비스 추가 책임'],[
      ['초대 관리','issuer_user_id 기록·group/초대 잠금','모든 현재 member 권한·타인 초대 취소·참여 종료와 멱등 재시도 재검증'],['동시 참여','group 잠금·활성 중복유일·정원10명','초대시각·모임별 차단·현재 계정 검증'],
      ['보관 고정','첫 기준 계산·고정 이후 변경 거부','첫 공개 완료 시각·현재 권한·기한 경합'],
      ['파일 공개','위치 미검증 파생 ready 거부·task별media유일','실파일 제거 검증·콘텐츠 검사·완료 트랜잭션'],
      ['일괄 수정','대상별 버전 컬럼·정합 FK','검사 뒤 전 대상 재검증·전체 단일 커밋'],
      ['운영','감사 이력 append-only·서버 역할 분리','OIDC/MFA·역할·사유·당사자 확인']],[35,100,100])
    wb.save(ROOT/'부록/DB/컬럼 및 제약.xlsx')

def build_review():
    name='10 프로토타입 대조 보완'
    d=Doc(name,'At that place 프로토타입 대조 보완','설계 v0.7 · 기능명세 v3.5 · 2026-11-03 정적 대조')
    d.p('당시 870be87 대조와 11월 6일 후속 결정의 현행 반영 위치를 정리했다.')
    md=['# '+name,'','> 이전 870be87 대조 이력. 현행 브이로그 제품 범위는 [11 브이로그 제작 설계](11%20브이로그%20제작%20설계.md)를 우선한다.','','기능명세 v3.5 · 설계 v0.7 · 개정일 2026-11-27(Asia/Seoul) · 최초 대조 2026-11-03','','생성 원천: `도구/review_20261103.py`. 이전 정적 대조와 후속 반영 위치를 함께 기록한다. Android 15 실행 근거는 06 검수표와 검수 기록을 참조한다.','']
    def table(title,heads,rows):
        d.h(title);d.table(heads,rows)
        if heads[0]=='ID':
            d.parts[-1]=d.parts[-1].replace('<tr><td>','<tr><td style="white-space:nowrap;min-width:26px">')
            widths=[.4,1.1,1.35,1.45,.85,1.2] if len(heads)==6 else [.4,1.1,1.3,1.2,2.35]
            for row in d.doc.tables[-1].rows:
                for cell,width in zip(row.cells,widths):cell.width=DInches(width)
        md.extend(['## '+title,'','| '+' | '.join(heads)+' |','| '+' | '.join(['---']*len(heads))+' |'])
        md.extend('| '+' | '.join(str(v).replace('|','／').replace('\n','<br>') for v in row)+' |' for row in rows)
        md.append('')
    table('11월 3일 당시 검토 시작점',['폴더','브랜치','커밋','역할'],REPOSITORIES)
    for title,paragraphs in NOTES:
        d.h(title);md.extend(['## '+title,''])
        for p in paragraphs:d.p(p);md.extend([p,''])
    d.p('최신 프로토타입의 수정 요청과 완료 기준은 UI/프로토타입 현행 결정 반영 요청.md에서 추적한다.')
    md.extend(['최신 프로토타입의 수정 요청과 완료 기준은 [UI 담당 수정 목록](UI/프로토타입%20현행%20결정%20반영%20요청.md)에서 추적한다.',''])
    table('11월 3일 당시 발견 사항과 보완',['ID','발견','근거','보완','기능·화면','검증 경계'],FINDINGS)
    table('11월 3일 요청 추적과 11월 6일 결정 반영',['ID','원문 항목','현행 기준','설계 영향','검증·남은 항목','상태'],CHANGE_REQUESTS)
    d.save();(ROOT/(name+'.md')).write_text('\n'.join(md))

def build_vlog():
    name='11 브이로그 제작 설계'
    doc=Doc(name,'At that place 브이로그 제작 설계')
    intro='기능명세 v3.5 · 설계 v0.7. 사용자가 확정한 서버 렌더 및 음성 정책은 F30을 적용한다. 현재 앱·서버 계약은 이 문서와 부록 OpenAPI를 적용한다. 기록 확대와 편집 차이의 구현·출력 검수는 15번 대조-08~15에서 추적한다.'
    doc.p(intro)
    md=['# '+name,'',intro,'']
    for title, paragraphs in VLOG_SECTIONS:
        doc.h(title); md.extend(['## '+title,''])
        for paragraph in paragraphs:
            doc.p(paragraph); md.extend([paragraph,''])
    doc.h('7 화면·검수 추적')
    rows=[[x['id'],x['title'],' · '.join(x['api']) or '로컬 편집/어댑터'] for x in SCREENS if 'F30' in x['features']]
    doc.table(['UI','화면','연결'],rows)
    md.extend(['## 7 화면·검수 추적','','| UI | 화면 | 연결 |','| --- | --- | --- |'])
    md.extend('| '+' | '.join(row)+' |' for row in rows)
    md.extend(['','검수: `06 검수 및 추적.xlsx` TC-F30-01~23(21은 QA-06 재검수, 22는 기본 음성·보관, 23은 프로토타입 대조 후속). 프로토타입 캡처·실행 관찰은 `UI/브이로그/실행결과.json`, 변경 소스는 `UI/브이로그/출처.json`. 이전 UI45는 `UI/브이로그/편집설정/실행결과.json`, VB01·VB05·Q22 웹 근거는 `UI/브이로그/편집설정/피드백검토/실행결과.json`, Android 관찰은 `UI/브이로그/편집설정/Android15/실행결과.json`을 따른다. 실제 배포 앱·실기기 검수는 미실행.',''])
    doc.save(); (ROOT/(name+'.md')).write_text('\n'.join(md))

def build_latest_qa():
    """유지 관리하는 최신 Markdown을 Word/HTML로도 제공한다."""
    for name in ['12 장소 수정과 QA 반영', '13 브이로그 편집 기능 정리', '15 프로토타입 전수 대조']:
        build_markdown_design(name)

def build_markdown_design(name):
    d=Doc(name, 'At that place '+name[3:])
    lines=(ROOT/(name+'.md')).read_text().splitlines()
    i=0
    while i<len(lines):
        line=lines[i]
        if line.startswith('| '):
            rows=[]
            while i<len(lines) and lines[i].startswith('| '):
                rows.append([x.strip() for x in lines[i].strip('|').split('|')]);i+=1
            widths = [9, 13, 10, 23, 23, 22] if rows[0][:3] == ['ID', '관련 명세·UI', '상태'] else None
            d.table(rows[0],rows[2:],widths);continue
        if line.startswith('## '):d.h(line[3:])
        elif line and not line.startswith('# '):
            d.p(re.sub(r'\[([^\]]+)\]\([^)]+\)', r'\1', line).replace('`',''))
        i+=1
    d.save()

def build_index():
    files=[('15 프로토타입 전수 대조','7abcc4a 전체 경로의 제품 기능·미구현 추적'),('13 브이로그 편집 기능 정리','프로토타입 편집 세부와 음소거·배경 음악 설정'),('12 장소 수정과 QA 반영','장소 수정 API·QA7·N12·Android 15 재검수 기준'),('11 브이로그 제작 설계','제품 서버 렌더·출력 보관·기기 저장·편집과 미리보기'),('10 프로토타입 대조 보완','8개 발견 사항·11월3일 요청13개·후속 결정 반영·앱/서버 인계'),('09 구현 계약 보완','v0.7 변경 요약(UI 프로토타입 기준 D01~D43)·기준선·DayLog 선별 재사용·재개 업로드·개발 순서'),('01 시스템 설계','서비스 구조·확정한 도구·인증·파일접근·운영'),('02 데이터베이스 설계',f'{len(TABLES)}개 테이블의 컬럼별 물리 정의·실행 SQL·DB 제약'),('03 API 연동 설계',f'{len(APIS)}개 operation·typed 업무 결과·HEAD/PATCH 전송'),('04 업무 흐름 상태 설계','업로드·위치 제거·검사·보관·원자 수정·생명주기')]
    rows=''.join(f'<a class="card" href="{n}.docx"><b>{n}</b><span>{desc}</span></a><a class="pdf" href="{n}.pdf">PDF 열기</a>' for n,desc in files)
    index='''<!doctype html><html lang="ko"><meta charset="utf-8"><title>At that place 1차 개발 설계서</title><style>
    body{font-family:'Noto Sans CJK KR',sans-serif;color:#191F28;background:#f3f5f7;margin:0}header{padding:55px max(30px,calc((100vw - 1120px)/2));background:#202A35;color:white}header small{color:#F1706B}h1{font-size:42px;line-height:1.35}main{max-width:1120px;margin:35px auto;padding:0 24px}h2{margin-top:45px}p{line-height:1.9}.grid{display:grid;grid-template-columns:1fr 110px;gap:12px}.card,.pdf{display:block;background:white;padding:22px;border:1px solid #DCE1E6;border-radius:14px;text-decoration:none;color:#191F28}.card b{display:block;font-size:20px}.card span{display:block;color:#5F6B78;margin-top:8px}.pdf{color:#B8433F;display:flex;align-items:center}.primary{background:#B8433F;color:white;padding:22px;border-radius:14px;display:inline-block;text-decoration:none;font-size:22px}.info{background:#FDEDEB;padding:25px;border-radius:16px}a{color:#B8433F}li{margin:14px 0;line-height:1.7}code{background:#e9edf0;padding:2px 6px}footer{padding:35px;color:#5F6B78}
    </style><header><small>AT THAT PLACE · '''+DATE.replace('-','.')+''' · 1차 구현 설계안</small><h1>함께한 순간을 모으는 앱<br>1차 개발 설계서</h1><p>기능명세서 v3.5(2026-11-30, 사용자 결정·구현 대조) F01~F29와 브이로그 F30을 시스템·DB·API·화면·검수 항목으로 연결했습니다.<br>Android 12 이상 · Asia/Seoul 고정 · 반복 일정·외부 공유 없음 · 격리 Android 15에서 브이로그 서버 생성·기기 저장 확인 · 출시 검수 대기</p></header><main>
    <a class="primary" href="UI/05 UI 화면 갤러리.html">UI 화면과 APK 캡처 함께 보기 →</a>
    <h2>개발 설계서</h2><div class="grid">'''+rows+'''</div><h2>편집 가능한 UI 원본</h2><ul>
    <li><a href="UI/05 UI 설계.pptx">UI 설계 PowerPoint</a> — 글자·버튼·필드·배경을 개별 도형으로 수정합니다. 실제 APK 캡처는 별도 근거 이미지입니다.</li>
    <li><a href="UI/05 화면 명세.xlsx">화면 명세 Excel</a> — 화면목록·구성요소·상태·전환·API·디자인토큰</li>
    <li><a href="UI/05 UI 설계.pdf">UI 열람용 PDF</a> · <a href="UI/화면데이터.json">화면 데이터 JSON</a> · SVG 원본은 각 갤러리 화면에서 엽니다.</li>
    <li><a href="UI/프로토타입 현행 결정 반영 요청.md">프로토타입 현행 결정 반영 요청</a> — UI 담당 수정 범위 및 완료 기준</li>
    <li><a href="14 계정 호환과 장소 검색 운영 설계.md">계정 호환과 장소 검색 운영 설계</a> — 11월 29일 결정, 오류 계약, 마이그레이션 019와 운영 설정</li>
    </ul><h2>검수와 구현 결정</h2><ul>
    <li><a href="06 검수 및 추적.xlsx">검수 및 요구사항 추적 Excel</a> — 30개 기능·112개 기능 시나리오·10개 비기능 항목. staging 검수는 미실행이며 격리 Android 15 실행 결과는 별도 시트에 있습니다.</li>
    <li><a href="07 결정 및 자료 차이.xlsx">결정 및 자료 차이 Excel</a> — 이전 자료와 최신 명세의 충돌·기술 선택안·출시준비</li>
    <li><a href="부록/openapi.json">OpenAPI 3.1 JSON</a> — 실제 배포 서버가 아닌 구현 계약안</li>
    <li><a href="근거/08 APK 실행 검토.docx">APK 실행 검토 Word</a> · <a href="근거/08 APK 실행 검토.pdf">실행 검토 PDF</a> · <a href="근거/APK/실행검토.json">실행 근거 JSON</a></li>
    <li><a href="부록/아키텍처.svg">아키텍처 SVG</a> · <a href="부록/ERD.svg">ERD SVG</a> · 업무 시퀀스/상태 원본은 <code>부록/다이어그램/</code></li>
    </ul><div class="info"><b>적용 기준과 수정 방법</b><p>루트 기능명세서가 정책 기준입니다. 소개 PDF·선행 XLSX·APK는 참고 자료이며 충돌은 최신 명세로 정리했습니다. 클라우드·검사 공급자·키·문서·문의 연락처·SDK 버전은 실제 환경에서 확정해야 합니다.</p><p>Word·Excel·PowerPoint 파일은 직접 편집할 수 있습니다. SVG는 벡터 편집기로 열어 수정합니다. 전체를 재생성하려면 <code>도구/사용법.txt</code>를 참고하세요. 직접 편집한 Office 파일은 재생성 전에 별도 보관하세요.</p></div><footer>설계 검토와 구현 검수를 구분합니다. PDF는 같은 내용의 HTML 인쇄 레이아웃이며 Office 원본과 줄바꿈이 다를 수 있습니다.</footer></main></html>'''
    index=index.replace('1차 구현 설계안','1차 구현 설계 v0.7').replace('루트 기능명세서가 정책 기준입니다.','패키지 내부 기준/기능명세서.md(v3.5, 2026-11-30)가 정책 기준입니다. 정책 원본은 ../기능 명세서/기능명세서.md이며 동일한 SHA256 사본을 포함했습니다. v3에서 바뀐 결정(D01~D43)과 확인 필요 항목(Q1~Q41)은 명세 0절과 09 문서 0절을 보세요.').replace('112개 기능 시나리오·10개 비기능 항목.','112개 기능 시나리오·10개 비기능 항목·12개 계약 통합 시나리오와 실행 방식.').replace('클라우드·검사 공급자·키·문서·문의 연락처·SDK 버전은 실제 환경에서 확정해야 합니다.','서버 도구·전송·물리 스키마·재사용 범위는 v0.2에서 구체화했습니다. 운영 공급자·키·문서·문의 연락처·실기기/빌드 검증은 남아 있습니다.')
    extra='''<h2>v0.7 구현 계약과 기준 자료</h2><ul><li><a href="기준/기능명세서.md">기준 기능명세서 사본</a> · <a href="기준/기준선.json">SHA256 기준선</a> · <a href="기준/재사용후보.json">DayLog 재사용 후보와 버전</a></li><li><a href="부록/DB/001_initial.sql">실행 가능한 초기 DB SQL</a> · <a href="부록/DB/검증결과.json">실제 PostgreSQL 검증 결과</a> · <a href="부록/DB/실제 컬럼 사전.json">실행 DB 컬럼 사전</a> · <a href="부록/DB/컬럼 및 제약.xlsx">컬럼·제약 Excel</a></li><li><a href="부록/계약예제/examples.json">정상·오류 JSON 예제</a> · <a href="부록/계약예제/검증결과.json">계약 검증 결과</a> · <a href="부록/계약예제/업로드.http">HEAD/PATCH 요청 예제</a></li></ul>'''
    index=index.replace('<h2>검수와 구현 결정</h2>',extra+'<h2>검수와 구현 결정</h2>')
    if (ROOT/'기준/Android15 검수 현황.json').exists():
        index=index.replace('<h2>검수와 구현 결정</h2>','<h2>검수와 구현 결정</h2><p><a href="기준/Android15 검수 현황.json">11월 27일 Android 15 시나리오 결과</a> · 06 검수표의 Android 15 시트를 참고합니다.</p>')
    index=index.replace('112개',str(sum(map(len,QA.values())))+'개').replace('12개 계약 통합',str(len(CONTRACT_CASES))+'개 계약 통합')
    (ROOT/'00 설계서 안내.html').write_text(index)
    from prototype_ui import update_index
    update_index()

def main():
    prepare_baseline(ROOT)
    from physical_model import write_ddl
    write_ddl(ROOT)
    for s in SCREENS:
        if s['reference']:assert (ROOT/'근거/APK'/f'{s["reference"]}.png').exists(),s['reference']
    api_ids={a['id'] for a in APIS}
    assert len(api_ids)==len(APIS)
    assert all(set(s['api'])<=api_ids for s in SCREENS)
    (ROOT/'부록/openapi.json').write_text(json.dumps(build_openapi(),ensure_ascii=False,indent=2))
    (ROOT/'부록/다이어그램').mkdir(exist_ok=True)
    for name,source in SEQUENCES.items():(ROOT/'부록/다이어그램'/(name+'.mmd')).write_text(source)
    build_ui();build_docs();build_review();build_vlog();build_latest_qa();build_tracking();build_index()
    print(json.dumps({'screens':len(SCREENS),'operations':len(APIS),'tables':len(TABLES),'functional_cases':sum(map(len,QA.values())),'native_ui_pptx':str(ROOT/'UI/05 UI 설계.pptx')},ensure_ascii=False))
if __name__=='__main__':main()
