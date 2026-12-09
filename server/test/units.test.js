import test from 'node:test';
import assert from 'node:assert/strict';
import { sign, signatureBase, normalizeUrl, isInstructor } from '../src/lti.js';
import { parseCourseTitle, semesterOf } from '../src/semester.js';

test('OAuth1 서명: RFC 5849 예시와 같은 기준 문자열', () => {
  // 1EdTech LTI 1.1 구현 안내의 계산 방식과 같은 규칙(정렬, 인코딩)
  const base = signatureBase('POST', 'https://Example.com:443/a b?x=1', { b: '2 3', a: '1', oauth_signature: 'zzz' });
  assert.equal(base, 'POST&https%3A%2F%2Fexample.com%2Fa%2520b&a%3D1%26b%3D2%25203%26x%3D1');
  assert.equal(normalizeUrl('http://localhost:5173/api/lti/launch'), 'http://localhost:5173/api/lti/launch');
  const s1 = sign('POST', 'https://x.kr/api/lti/launch', { a: '한글' }, 'secret');
  assert.equal(s1, sign('POST', 'https://x.kr/api/lti/launch', { a: '한글' }, 'secret'));
  assert.notEqual(s1, sign('POST', 'https://x.kr/api/lti/launch', { a: '한글' }, 'other'));
});

test('역할 판별', () => {
  assert.equal(isInstructor('Instructor'), true);
  assert.equal(isInstructor('urn:lti:instrole:ims/lis/Administrator,urn:lti:role:ims/lis/Instructor'), true);
  assert.equal(isInstructor('Learner'), false);
  assert.equal(isInstructor('urn:lti:role:ims/lis/Instructor/TeachingAssistant'), false);
});

test('강좌 이름 해석', () => {
  assert.deepEqual(parseCourseTitle('서비스디자인 (713031-01)'), { title: '서비스디자인', section: '713031-01', semester: null });
  assert.deepEqual(parseCourseTitle('[2026-2] 한림멘토링 멘토 Class'), { title: '한림멘토링 멘토 Class', section: '', semester: '2026-2' });
  assert.equal(parseCourseTitle('').title, '이름 없는 과목');
});

test('학기 계산(한국 시간)', () => {
  assert.equal(semesterOf(new Date('2026-11-30T15:00:00Z')), '2026-2');
  assert.equal(semesterOf(new Date('2027-01-15T00:00:00Z')), '2026-2');
  assert.equal(semesterOf(new Date('2027-03-02T00:00:00Z')), '2027-1');
  assert.equal(semesterOf(new Date('2027-08-20T00:00:00Z')), '2027-2');
});

import { semesterForNewCourse, normTitle } from '../src/semester.js';
test('새 강좌 학기: 1월은 다가올 1학기, 7월은 다가올 2학기', () => {
  assert.equal(semesterForNewCourse(new Date('2027-01-20T03:00:00Z')), '2027-1');
  assert.equal(semesterForNewCourse(new Date('2027-07-20T03:00:00Z')), '2027-2');
  assert.equal(semesterForNewCourse(new Date('2027-03-05T03:00:00Z')), '2027-1');
  assert.equal(semesterForNewCourse(new Date('2027-12-05T03:00:00Z')), '2027-2');
});
test('과목명 비교: 띄어쓰기와 문장부호 차이는 같은 과목', () => {
  assert.equal(normTitle('엔터컬처와 K-콘텐츠'), normTitle('엔터컬처와K콘텐츠'));
  assert.notEqual(normTitle('문화콘텐츠기초'), normTitle('문화원형과 고전콘텐츠'));
});
