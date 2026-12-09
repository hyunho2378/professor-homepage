import test from 'node:test';
import assert from 'node:assert/strict';
import {parseHTML} from 'linkedom';
import '../parser.js';
const P=globalThis.SmartleadParse, origin=P.ORIGIN;
const doc=html=>parseHTML(`<html><body>${html}</body></html>`).document;
test('조회는 허용된 경로의 읽기 요청만 허용',()=>{
  assert.equal(P.readable(origin+'/course/view.php?id=12'),true);
  assert.equal(P.readable(origin+'/course/view.php?id=12&edit=on'),false);
  assert.equal(P.readable(origin+'/mod/assign/view.php?id=4&action=grading'),true);
  assert.equal(P.readable(origin+'/mod/assign/view.php?id=4&action=submit'),false);
  assert.equal(P.readable(origin+'/mod/lti/view.php?id=4'),false);
  assert.equal(P.readable('https://evil.example/course/view.php?id=12'),false);
});
test('다운로드는 학교 파일과 실제 과제 압축 주소만 허용',()=>{
  assert.equal(P.downloadable(origin+'/pluginfile.php/12/mod_resource/content/1/a.pdf'),true);
  assert.equal(P.downloadable(origin+'/mod/assign/view.php?id=14&action=downloadall'),true);
  assert.equal(P.downloadable(origin+'/mod/assign/view.php?id=14&action=delete'),false);
  assert.equal(P.downloadable('https://evil.example/pluginfile.php/a'),false);
});
test('강좌를 번호로 중복 제거하고 외부 링크 제외',()=>{
  const d=doc(`<a href="/course/view.php?id=12">강좌</a><a href="/course/view.php?id=12">입장</a><a href="https://evil.example/course/view.php?id=1">외부</a>`);
  assert.deepEqual(P.courses(d,origin).map(x=>x.id),['12']);
});
test('교수의 백업 메뉴가 있는 강좌만 담당 강좌로 인식',()=>{
  const d=doc(`<h2>시험 강좌</h2><a href="/backup/backup.php?id=12">백업</a><main><a href="/mod/ubfile/view.php?id=1">파일</a><a href="/mod/assign/view.php?id=2">과제</a></main>`);
  const c=P.course(d,origin+'/course/view.php?id=12');assert.equal(c.teacher,true);assert.equal(c.title,'시험 강좌');assert.equal(c.activities.length,2);
  assert.equal(P.course(doc('<h2>학생 강좌</h2><main></main>'),origin).teacher,false);
});
test('과제 메뉴에서 실제 전체 다운로드 주소 추출',()=>{
  const d=doc(`<main><p>과제 안내</p><select><option value="${origin}/mod/assign/view.php?id=2&amp;action=downloadall">모든 제출물 다운로드</option></select><a href="/mod/assign/view.php?id=2&amp;action=grading">모든 제출물 보기</a></main>`);
  const a=P.activity(d,origin+'/mod/assign/view.php?id=2','assign');assert.match(a.bulk.url,/action=downloadall/);assert.match(a.grading,/action=grading/);
});
test('파일과 GET 폴더 다운로드, 외부 문서와 영상 구분',()=>{
  const d=doc('<main><a href="/pluginfile.php/1/mod_resource/content/1/a.pdf">파일</a><a href="https://drive.google.com/file/d/test/view">작품</a><iframe src="https://video.example/watch/1"></iframe><form action="/mod/folder/download_folder.php"><input name="id" value="3"><button>받기</button></form></main>');
  const a=P.activity(d,origin+'/mod/folder/view.php?id=3','folder');assert.equal(a.files.length,2);assert.equal(a.external.length,2);
});
test('로그인과 학교 일일인증, 권한 오류 감지',()=>{
  assert.equal(P.gate(doc('<input type="password">'),origin+'/dashboard.php'),'login');
  assert.equal(P.gate(doc('인증'),origin+'/local/ruauth/'),'auth');
  assert.equal(P.gate(doc('<div class="errorbox">이 작업을 할 권한이 없습니다.</div>'),origin+'/course/view.php?id=3'),'denied');
});
test('경로 탈출과 윈도 예약 이름, 빈 이름 방지',()=>{
  assert.equal(P.safe('../../작품:test?.pdf'),'____작품_test_.pdf');
  assert.equal(P.safe('CON'), '_CON');assert.equal(P.safe(''), '이름 없음');assert.ok(!P.safe('a/b\\c').includes('/'));
});
test('목록의 다음 페이지 주소만 수집',()=>{
  const d=doc('<a href="/local/ubion/user/index.php?year=all&semester=all&page=2">다음</a><a href="/login/logout.php">로그아웃</a>');assert.equal(P.pages(d,origin+'/local/ubion/user/index.php').length,1);
});
test('긴 한글 이름도 파일시스템 한도 안에서 저장',()=>{assert.ok(new TextEncoder().encode(P.safe('가'.repeat(200),140)).length<=180);});
