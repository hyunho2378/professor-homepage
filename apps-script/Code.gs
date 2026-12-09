/**
 * 교수님 홈페이지 드라이브 연결
 * 교수님 구글 계정에서 한 번만 설정한다.
 * 1) 함수 목록에서 setup 을 골라 실행하고 권한을 허용한다.
 * 2) 실행 기록에 나온 "연결 암호"를 사이트 설정 APPS_SCRIPT_SECRET 에 넣는다.
 * 3) 배포 > 새 배포 > 웹 앱, 실행 사용자: 나, 액세스: 모든 사용자 로 배포하고 주소를 APPS_SCRIPT_URL 에 넣는다.
 */
var ROOT_NAME = '교수님 홈페이지 자료';

function setup() {
  var props = PropertiesService.getScriptProperties();
  var root = getRoot_();
  if (!props.getProperty('SECRET')) props.setProperty('SECRET', Utilities.getUuid().replace(/-/g, '') + Utilities.getUuid().replace(/-/g, ''));
  Logger.log('자료 폴더: ' + root.getUrl());
  Logger.log('연결 암호: ' + props.getProperty('SECRET'));
}

function getRoot_() {
  var props = PropertiesService.getScriptProperties();
  var id = props.getProperty('ROOT_FOLDER_ID');
  if (id) { try { var f = DriveApp.getFolderById(id); if (!f.isTrashed()) return f; } catch (e) {} }
  var found = DriveApp.getRootFolder().getFoldersByName(ROOT_NAME);
  var folder = found.hasNext() ? found.next() : DriveApp.getRootFolder().createFolder(ROOT_NAME);
  props.setProperty('ROOT_FOLDER_ID', folder.getId());
  return folder;
}

function folderFor_(path) {
  var folder = getRoot_();
  (path || []).forEach(function (raw) {
    var name = String(raw || '').replace(/[\\/]/g, '_').trim().slice(0, 120);
    if (!name) return;
    var it = folder.getFoldersByName(name);
    folder = it.hasNext() ? it.next() : folder.createFolder(name);
  });
  return folder;
}

function out_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

function doGet() { return out_({ ok: true, service: 'homepage-drive' }); }

function doPost(e) {
  var lock = LockService.getScriptLock();
  try {
    var body = JSON.parse(e.postData.contents || '{}');
    var secret = PropertiesService.getScriptProperties().getProperty('SECRET');
    if (!secret || body.secret !== secret) return out_({ ok: false, error: '연결 암호가 맞지 않습니다.' });
    if (body.action === 'ping') {
      var root = getRoot_();
      return out_({ ok: true, folderUrl: root.getUrl() });
    }
    if (body.action === 'upload') {
      lock.waitLock(30000); // 같은 이름 폴더가 두 번 생기지 않게
      var folder = folderFor_(body.folderPath);
      lock.releaseLock();
      var bytes = Utilities.base64Decode(body.data || '');
      var blob = Utilities.newBlob(bytes, body.mimeType || 'application/octet-stream', body.name || 'file');
      var file = folder.createFile(blob);
      if (!body.keepPrivate) {
        try { file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW); } catch (err) {}
      }
      return out_({ ok: true, id: file.getId(), url: file.getUrl() });
    }
    if (body.action === 'resumable') {
      // 큰 파일: 드라이브 이어올리기 주소를 만들어 돌려줌. 파일 조각은 사이트 서버가 이 주소로 보낸다
      lock.waitLock(30000);
      var dest = folderFor_(body.folderPath);
      lock.releaseLock();
      var meta = { name: String(body.name || 'file'), mimeType: body.mimeType || 'application/octet-stream', parents: [dest.getId()] };
      var resp = UrlFetchApp.fetch('https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&supportsAllDrives=true', {
        method: 'post', contentType: 'application/json; charset=UTF-8', muteHttpExceptions: true, payload: JSON.stringify(meta),
        headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken(), 'X-Upload-Content-Type': meta.mimeType, 'X-Upload-Content-Length': String(body.size || 0) }
      });
      var hs = resp.getAllHeaders(); var loc = hs['Location'] || hs['location'];
      if (resp.getResponseCode() >= 300 || !loc) return out_({ ok: false, error: '드라이브 올리기 주소를 만들지 못했습니다.' });
      return out_({ ok: true, sessionUrl: loc });
    }
    if (body.action === 'share') {
      var f = DriveApp.getFileById(String(body.id || ''));
      try { f.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW); } catch (err) {}
      return out_({ ok: true, id: f.getId(), url: f.getUrl(), size: f.getSize() });
    }
    if (body.action === 'folder') {
      // 관리 화면의 "드라이브 폴더 열기" 단추용. 폴더가 없으면 만들고 주소를 돌려줌
      lock.waitLock(30000);
      var target = folderFor_(body.folderPath);
      lock.releaseLock();
      return out_({ ok: true, folderUrl: target.getUrl() });
    }
    return out_({ ok: false, error: '알 수 없는 요청입니다.' });
  } catch (err) {
    return out_({ ok: false, error: String(err && err.message || err) });
  } finally {
    try { lock.releaseLock(); } catch (e2) {}
  }
}
